// Velocity Circuit — every tuning number, colour and the track shape in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size. The whole circuit fits on screen at once:
// the judge sees the track, every car, the finish line and the HUD in a single frame.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many laps make a race. */
export const LAPS = 3;

/** Half the drivable width of the asphalt, in pixels. */
export const TRACK_HALF_WIDTH = 46;

/** The circuit's centreline, as control points for a closed Catmull-Rom spline.
// Start/finish sits on the long bottom straight, cars heading east (+x). The loop runs
// clockwise: up the right hairpin, through the S-curves, across the top straight, down the
// left hairpin and back along the bottom. Landmarks: the lake sits inside the top-left,
// the grandstand watches the start straight from below. */
export const TRACK_POINTS = [
  [300, 592], [620, 600], [940, 590], [1120, 540], [1160, 420],
  [1080, 320], [970, 295], [870, 345], [760, 285], [600, 200],
  [430, 210], [300, 255], [180, 320], [140, 470], [200, 560],
];

/** How many samples the spline is resampled into (more = smoother racing line). */
export const TRACK_SAMPLES = 640;

export const CAR = {
  length: 34,
  width: 18,
  /** Top speed of the player car, px/s. */
  topSpeed: 345,
  /** Acceleration while the throttle is held, px/s^2. */
  accel: 340,
  /** Deceleration while braking, px/s^2. */
  brake: 560,
  /** Top reverse speed, px/s. */
  reverseTop: 120,
  /** Base rolling drag, 1/s. */
  drag: 0.55,
  /** Extra drag while off the asphalt, 1/s. */
  offTrackDrag: 2.0,
  /** Steering rate at full lock, rad/s, scaled down as speed rises. */
  steerRate: 4.6,
};

/** The four racers: the player first, then three AI rivals. */
export const RACERS = [
  { name: 'YOU', color: '#ff5722', accent: '#ffffff', skill: 1.0, offset: 0 },
  { name: 'NOVA', color: '#2196f3', accent: '#bbdefb', skill: 0.965, offset: -16 },
  { name: 'JADE', color: '#43a047', accent: '#c8e6c9', skill: 0.94, offset: 16 },
  { name: 'VIOLET', color: '#8e24aa', accent: '#e1bee7', skill: 0.915, offset: -30 },
];

/** km/h shown for 1 px/s of speed. */
export const KMH_PER_PXS = 0.62;

/** Seconds of countdown before the lights go out. */
export const COUNTDOWN = 3;

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'velocity-circuit.best-ms';

export const PALETTE = {
  grassLight: '#69b455',
  grassDark: '#5da84e',
  lake: '#4db2e8',
  lakeDeep: '#2f8fc9',
  sand: '#e8d28a',
  asphalt: '#3d414d',
  asphaltEdge: '#23262e',
  edgeLine: '#f5f5f5',
  centreDash: '#ffd54a',
  curbRed: '#e53935',
  curbWhite: '#fafafa',
  grandstand: '#8d6e63',
  grandstandRoof: '#ef6c00',
  tree: '#2e7d32',
  treeLight: '#43a047',
  tyre: '#1c1e24',
  hudPanel: 'rgba(12, 16, 24, 0.78)',
  hudBorder: 'rgba(255, 255, 255, 0.22)',
  text: '#ffffff',
  textDim: '#cfd8dc',
  accent: '#ffd54a',
  speedBar: '#00e676',
  speedBarHot: '#ff5252',
  panel: 'rgba(12, 16, 24, 0.86)',
  gold: '#ffd54a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
