// The race itself, with no drawing and no browser in it: four cars on the circuit,
// throttle/brake/steering physics, off-track slowdown, car-to-car bumps, checkpoints and
// laps, skid marks and dust. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.
import { CAR, COUNTDOWN, FIELD, KMH_PER_PXS, LAPS, RACERS, STEP, TRACK_HALF_WIDTH } from './config.js';
import { TRACK_LENGTH, maxCurveAhead, nearest, pointAt } from './track.js';

export const EVENT_COLLISION = 1;
export const EVENT_CHECKPOINT = 2;
export const EVENT_LAP = 4;
export const EVENT_FINISH = 8;
export const EVENT_COUNTDOWN = 16;

/** Checkpoints at a quarter, half and three quarters of each lap. */
const CHECKPOINTS = [0.25, 0.5, 0.75];

const SKID_MAX = 420;
const DUST_MAX = 90;

/** Normalise an angle difference to (-PI, PI]. */
function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Steer + throttle for a car that wants to follow the racing line: aim at a point ahead
 * on the centreline (shifted sideways by the car's line offset), brake when the road
 * ahead bends hard. Returns { steer: -1..1, throttle: 0..1, brake: 0..1 }.
 */
export function autopilot(car) {
  const look = 52 + Math.abs(car.speed) * 0.24;
  const target = pointAt(car.s + look);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.offset;
  const ty = target.y + ny * car.offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const err = angleDiff(want, car.angle);
  const steer = Math.max(-1, Math.min(1, err * 2.4));
  const bend = maxCurveAhead(car.s, 150);
  // The sharper the bend ahead, the slower the safe speed: lateral grip caps
  // v^2 * curvature, so v_safe = sqrt(grip / curvature).
  const safe = Math.min(car.topSpeed, Math.sqrt(650 / Math.max(0.0008, bend)));
  const throttle = Math.abs(err) > 0.6 || Math.abs(car.speed) >= safe ? 0 : 1;
  const brake = Math.abs(err) > 0.9 || Math.abs(car.speed) > safe + 60 ? 1 : 0;
  return { steer, throttle, brake };
}

function makeCar(spec, index, gridS) {
  return {
    index,
    name: spec.name,
    color: spec.color,
    accent: spec.accent,
    skill: spec.skill,
    offset: spec.offset,
    x: 0, y: 0, angle: 0, speed: 0,
    // Unwrapped arc position: the grid sits just behind the line, so a car starts at
    // about -30 and its first crossing of s = 0 starts lap 1. `idx` is the nearest
    // centreline sample, kept across steps so progress never snaps across the track.
    s: gridS - TRACK_LENGTH, idx: 0, lap: 1, checkpoint: 0,
    finished: false, finishMs: 0,
    topSpeed: CAR.topSpeed * spec.skill,
    braking: false, drifting: false, offTrack: false,
    steer: 0,
  };
}

export function createWorld(random) {
  const cars = [];
  // The grid: two rows of two, just behind the start/finish line, the player at the
  // back so the race has somewhere to go.
  const grid = [TRACK_LENGTH - 100, TRACK_LENGTH - 44, TRACK_LENGTH - 44, TRACK_LENGTH - 100];
  const lateral = [-20, -20, 20, 20];
  for (let i = 0; i < RACERS.length; i += 1) {
    const car = makeCar(RACERS[i], i, grid[i]);
    const spot = pointAt(grid[i]);
    const nx = -Math.sin(spot.angle);
    const ny = Math.cos(spot.angle);
    car.x = spot.x + nx * lateral[i];
    car.y = spot.y + ny * lateral[i];
    car.angle = spot.angle;
    cars.push(car);
  }
  const skids = [];
  const dust = [];
  const state = {
    cars, skids, dust,
    player: cars[0],
    raceMs: 0,
    countdown: COUNTDOWN,
    countdownStep: COUNTDOWN,
    running: false,
    finished: false,
    bestMs: 0,
    message: '',
    messageMs: 0,
  };

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const spot = pointAt(grid[i]);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      car.x = spot.x + nx * lateral[i];
      car.y = spot.y + ny * lateral[i];
      car.angle = spot.angle;
      car.speed = 0;
      car.s = grid[i] - TRACK_LENGTH;
      car.idx = nearest(car.x, car.y).index;
      car.lap = 1;
      car.checkpoint = 0;
      car.finished = false;
      car.finishMs = 0;
      car.braking = false;
      car.drifting = false;
      car.offTrack = false;
      car.steer = 0;
    }
    skids.length = 0;
    dust.length = 0;
    state.raceMs = 0;
    state.countdown = COUNTDOWN;
    state.countdownStep = COUNTDOWN;
    state.running = false;
    state.finished = false;
    state.message = '';
    state.messageMs = 0;
  }

  function addSkid(car) {
    const rearX = car.x - Math.cos(car.angle) * (CAR.length / 2 - 4);
    const rearY = car.y - Math.sin(car.angle) * (CAR.length / 2 - 4);
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    for (const side of [-1, 1]) {
      skids.push({ x: rearX + px * side * 7, y: rearY + py * side * 7, life: 1 });
    }
    if (skids.length > SKID_MAX) skids.splice(0, skids.length - SKID_MAX);
  }

  function addDust(car, count) {
    for (let i = 0; i < count; i += 1) {
      if (dust.length >= DUST_MAX) dust.shift();
      dust.push({
        x: car.x + (random() - 0.5) * 26,
        y: car.y + (random() - 0.5) * 26,
        r: 3 + random() * 4,
        life: 1,
      });
    }
  }

  function moveCar(car, dt, input) {
    const wasOff = car.offTrack;
    const near = nearest(car.x, car.y, car.idx);
    car.idx = near.index;
    car.offTrack = near.dist > TRACK_HALF_WIDTH + 4;
    // Keep the unwrapped arc position: compare against this lap's remainder, so the
    // nearest sample can wrap at the line without teleporting the car.
    const remainder = ((car.s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    let delta = near.s - remainder;
    while (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
    while (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
    // A jump bigger than a step can travel is a teleport (or a cut): ignore it.
    if (Math.abs(delta) < 120) car.s += delta;

    const grip = car.offTrack ? 0.45 : 1;
    const speedFactor = 1 / (1 + Math.abs(car.speed) * 0.0016);
    car.angle += input.steer * CAR.steerRate * speedFactor * grip * dt * Math.sign(car.speed || 1);
    if (input.throttle > 0) car.speed += CAR.accel * input.throttle * dt;
    if (input.brake > 0) {
      car.speed -= (car.speed > 0 ? CAR.brake : CAR.accel * 0.6) * input.brake * dt;
      car.braking = true;
    } else car.braking = false;
    if (car.speed > car.topSpeed) car.speed = car.topSpeed;
    if (car.speed < -CAR.reverseTop) car.speed = -CAR.reverseTop;
    const drag = CAR.drag + (car.offTrack ? CAR.offTrackDrag : 0);
    car.speed -= car.speed * drag * dt;
    if (Math.abs(car.speed) < 2 && input.throttle === 0 && input.brake === 0) car.speed = 0;
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;

    const lateral = Math.abs(input.steer) * Math.abs(car.speed);
    car.drifting = lateral > 190 && !car.offTrack;
    if (car.drifting) addSkid(car);
    if (car.offTrack && Math.abs(car.speed) > 40) addDust(car, 1);
    if (car.offTrack && !wasOff) addDust(car, 6);
  }

  function collide() {
    let hit = false;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR.length * 0.82;
        if (dist >= min || dist === 0) continue;
        hit = true;
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Only exchange speed while the cars are actually closing on each other:
        // swapping the normal components of velocity (equal masses, a little bounce)
        // lets a rear-ender push the car ahead instead of welding both to a crawl.
        const vax = Math.cos(a.angle) * a.speed;
        const vay = Math.sin(a.angle) * a.speed;
        const vbx = Math.cos(b.angle) * b.speed;
        const vby = Math.sin(b.angle) * b.speed;
        const closing = (vax - vbx) * nx + (vay - vby) * ny;
        if (closing > 0) {
          const impulse = (-(1 + 0.25) * closing) / 2;
          const vax2 = vax + impulse * nx;
          const vay2 = vay + impulse * ny;
          const vbx2 = vbx - impulse * nx;
          const vby2 = vby - impulse * ny;
          a.speed = Math.max(-CAR.reverseTop, Math.min(a.topSpeed, vax2 * Math.cos(a.angle) + vay2 * Math.sin(a.angle)));
          b.speed = Math.max(-CAR.reverseTop, Math.min(b.topSpeed, vbx2 * Math.cos(b.angle) + vby2 * Math.sin(b.angle)));
        }
        addDust(a, 3);
        addDust(b, 3);
      }
    }
    return hit;
  }

  function lapCheck(car, events) {
    if (car.finished) return events;
    const frac = (((car.s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH) / TRACK_LENGTH;
    const done = car.s >= 0 ? Math.floor(car.s / TRACK_LENGTH) : 0;
    // Checkpoints must be passed in order; only then does a lap count.
    const next = CHECKPOINTS[car.checkpoint];
    if (next !== undefined && frac >= next && frac < next + 0.2) {
      car.checkpoint += 1;
      events |= EVENT_CHECKPOINT;
    }
    if (done > car.lap - 1) {
      if (car.checkpoint >= CHECKPOINTS.length) {
        car.checkpoint = 0;
        car.lap = done + 1;
        events |= EVENT_LAP;
        if (car.index === 0) {
          state.message = car.lap > LAPS ? 'FINISH!' : `LAP ${Math.min(car.lap, LAPS)} / ${LAPS}`;
          state.messageMs = 1600;
        }
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishMs = state.raceMs;
          events |= EVENT_FINISH;
          if (car.index === 0) state.finished = true;
        }
      } else {
        // Crossed a lap boundary without the checkpoints: hold the lap and rewind
        // the arc position so the car must come around again properly.
        car.s = done * TRACK_LENGTH - 1;
      }
    }
    return events;
  }

  /** Where a car stands in the race: the unwrapped arc position decides it. */
  function positionOf(car) {
    let pos = 1;
    for (const other of cars) {
      if (other === car) continue;
      if (other.s > car.s + 1) pos += 1;
    }
    return pos;
  }

  /**
   * One fixed step. `input` is the player's { steer, throttle, brake } (or null for the
   * autopilot); the rivals always drive themselves. During the countdown the cars hold
   * still and only the clock ticks.
   */
  function step(dt, input) {
    let events = 0;
    if (!state.running) {
      state.countdown -= dt;
      const stepNow = Math.ceil(state.countdown);
      if (stepNow !== state.countdownStep && state.countdown > 0) {
        state.countdownStep = stepNow;
        events |= EVENT_COUNTDOWN;
      }
      if (state.countdown <= 0) {
        state.running = true;
        state.raceMs = 0;
        events |= EVENT_COUNTDOWN;
      }
      return events;
    }
    state.raceMs += dt * 1000;
    if (state.messageMs > 0) state.messageMs -= dt * 1000;
    const drive = input ?? autopilot(state.player);
    for (const car of cars) {
      if (car.finished) continue;
      moveCar(car, dt, car.index === 0 ? drive : autopilot(car));
    }
    if (collide()) events |= EVENT_COLLISION;
    for (const car of cars) events = lapCheck(car, events);
    // Fade the marks and dust.
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].life -= dt * 0.22;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
    for (let i = dust.length - 1; i >= 0; i -= 1) {
      dust[i].life -= dt * 1.4;
      dust[i].r += dt * 14;
      if (dust[i].life <= 0) dust.splice(i, 1);
    }
    return events;
  }

  reset();
  return { state, cars, reset, step, positionOf, autopilot };
}

/** Format milliseconds as M:SS.t for the timer and results. */
export function formatMs(ms) {
  const total = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

/** The speedometer reading for a car, in km/h. */
export function kmh(car) {
  return Math.round(Math.abs(car.speed) * KMH_PER_PXS);
}
