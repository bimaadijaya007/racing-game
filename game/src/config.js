// Every tuning number and colour in one place. The camera shows a fixed 1280x800
// viewport of a larger 2400x1500 world; the renderer scales the viewport to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 800 };
export const WORLD = { width: 2400, height: 1500 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full race: laps to complete, and the two checkpoints a lap must pass before it counts. */
export const RACE = { laps: 3, checkpoints: [0.33, 0.66] };

/** The player's car: pixels per second at full speed, and how it accelerates and brakes. */
export const PLAYER = {
  length: 36,
  width: 20,
  maxSpeed: 218,
  reverseMax: 140,
  accel: 290,
  brake: 760,
  offTrackAccel: 150,
  offTrackMax: 165,
  steerRate: 3.0,
  grip: 7.5,
  driftGrip: 3.1,
};

/** Rival cars: same shape as the player, each with its own colour, name and pace. */
export const RIVALS = [
  { name: 'Vex', color: '#e5484d', number: 12, pace: 0.97, lateral: -22 },
  { name: 'Mira', color: '#2f9e44', number: 27, pace: 0.94, lateral: 18 },
  { name: 'Juno', color: '#f08c00', number: 44, pace: 0.90, lateral: 0 },
];

export const COLORS = {
  grassA: '#3f9e4d',
  grassB: '#379147',
  asphalt: '#3a3f46',
  asphaltEdge: '#f5f2e8',
  curbRed: '#d43d2f',
  curbWhite: '#f5f2e8',
  startLine: '#111111',
  hudBg: 'rgba(12, 16, 24, 0.82)',
  hudText: '#ffffff',
  hudAccent: '#ffd43b',
  playerColor: '#1971c2',
};

export const BEST_KEY = 'kestrel-ring-best-ms';
