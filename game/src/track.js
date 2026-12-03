// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, resampled into evenly
// spaced points with arc length, tangent and curvature at each one. Everything the race
// needs — where the asphalt is, which way it bends, how far along a car is — comes from
// this one table, so laps, checkpoints and the racing line all agree with each other.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = TRACK_POINTS;
  const count = points.length;
  const dense = [];
  const perSegment = 48;
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let k = 0; k < perSegment; k += 1) dense.push(catmullRom(p0, p1, p2, p3, k / perSegment));
  }
  // Walk the dense polyline and keep points evenly spaced by arc length.
  let total = 0;
  const cum = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const spacing = total / TRACK_SAMPLES;
  const samples = [];
  let j = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const target = i * spacing;
    while (j < cum.length - 2 && cum[j + 1] < target) j += 1;
    const a = dense[j % dense.length];
    const b = dense[(j + 1) % dense.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / seg;
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: target, angle: 0, curve: 0 });
  }
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const prev = samples[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 1) % TRACK_SAMPLES];
    samples[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const prev = samples[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 1) % TRACK_SAMPLES];
    let turn = next.angle - prev.angle;
    // Normalise the turn to (-PI, PI] before dividing by the step length.
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn <= -Math.PI) turn += Math.PI * 2;
    samples[i].curve = turn / (2 * spacing);
  }
  return { samples, length: total };
}

const track = buildSamples();

/** The circuit's total length, in pixels. */
export const TRACK_LENGTH = track.length;

/** The resampled centreline: [{x, y, s, angle, curve}]. */
export const SAMPLES = track.samples;

/** The point on the centreline `distance` px past the start/finish line. */
export function pointAt(distance) {
  const d = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const index = Math.floor(d / TRACK_LENGTH * TRACK_SAMPLES) % TRACK_SAMPLES;
  return SAMPLES[index];
}

/**
 * The nearest centreline sample to (x, y): its index, arc distance and how far off the
 * line the point is. With a `hint` (the index found last step) only the samples around
 * it are searched, so a car can never snap across to a parallel stretch of track —
 * the circuit folds close to itself in two places, and a whole-track search there
 * invents lap progress the car never drove. Without a hint the whole track is searched.
 */
export function nearest(x, y, hint) {
  let best = 0;
  let bestDist = Infinity;
  const lo = hint === undefined ? 0 : hint - 40;
  const hi = hint === undefined ? TRACK_SAMPLES : hint + 40;
  for (let k = lo; k <= hi; k += 1) {
    const i = ((k % TRACK_SAMPLES) + TRACK_SAMPLES) % TRACK_SAMPLES;
    const dx = SAMPLES[i].x - x;
    const dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, s: SAMPLES[best].s, dist: Math.sqrt(bestDist), angle: SAMPLES[best].angle, curve: SAMPLES[best].curve };
}

/** True when (x, y) is on the asphalt (a little past the edge still counts). */
export function onTrack(x, y) {
  return nearest(x, y).dist <= TRACK_HALF_WIDTH + 4;
}

/**
 * How sharp the road ahead is: the largest |curvature| over the next `ahead` px from
 * arc distance `s`. The autopilot and the racing line both brake for this.
 */
export function maxCurveAhead(s, ahead) {
  const step = TRACK_LENGTH / TRACK_SAMPLES;
  let worst = 0;
  for (let d = 0; d < ahead; d += step) {
    const index = Math.floor((((s + d) % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH / TRACK_LENGTH * TRACK_SAMPLES) % TRACK_SAMPLES;
    const c = Math.abs(SAMPLES[index].curve);
    if (c > worst) worst = c;
  }
  return worst;
}
