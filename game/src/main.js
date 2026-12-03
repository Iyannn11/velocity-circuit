// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and race over.
//
// ?seed=N fixes the race. ?shot=start|play|battle|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COLLISION, EVENT_COUNTDOWN, EVENT_FINISH } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { pointAt } from './track.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.positionOf);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let lastLap = 1;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.reset();
    lastLap = 1;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Racing. 3 laps, 4 cars.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.fanfare();
    const player = world.state.player;
    if (player.finishMs > 0 && (best === 0 || player.finishMs < best)) {
      best = player.finishMs;
      saveBest(best);
    }
    announce(`Race complete. You finished in ${player.finishMs} milliseconds. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const on = audio.toggle();
      announce(on ? 'Sound on.' : 'Sound off.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const events = world.step(STEP, input.drive());
    if (events & EVENT_COUNTDOWN) {
      const count = Math.ceil(world.state.countdown);
      audio.beep(count <= 0);
    }
    if (events & EVENT_COLLISION) audio.thud();
    if (world.state.player.lap !== lastLap) {
      lastLap = world.state.player.lap;
      if (world.state.player.lap <= LAPS) audio.lap();
    }
    if (events & EVENT_FINISH && world.state.player.finished) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop: the cars sit on the grid, engines off.
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    audio.update(world.state.player.speed, world.state.player.topSpeed, world.state.player.drifting, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, best, world.positionOf);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Velocity Circuit. Press Space or click to race.');
  // Test hook: lets an automated play-test read the race state and the track.
  window.__vc = { world, pointAt };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
