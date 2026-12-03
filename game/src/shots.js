// The screenshot scenes behind ?shot=start|race|corner|finish. Each one plays the real
// rules forward from a fresh grid for a fixed amount of race, steered by a simple
// autopilot (aim at a point ahead on the centreline, brake for sharp corners, and lean
// on the handbrake through them so the drift smoke shows), so the frame is what a real
// race looks like and the same seed always gives the same frame.
import { RACE } from './config.js';
import { createPlayerCar, stepPlayerCar, checkFinishLine } from './car.js';
import { createRivals, stepRivals, racePosition, buildStandings } from './rivals.js';
import { pointAhead, sampleDistance } from './track.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PLAY } from './render.js';

const SAMPLE = 1 / 60;

/** Steer at the racing line ahead; brake — handbrake included — for sharp corners. */
export function autopilotDrive(track, car) {
  const look = pointAhead(track, car.sample, 110 + Math.abs(car.speed) * 0.22);
  const want = Math.atan2(look.y - car.y, look.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const ahead = pointAhead(track, car.sample, 230);
  const sharp = Math.abs(ahead.curvature) > 0.055 && Math.abs(car.speed) > 185;
  return {
    up: !sharp,
    down: sharp && Math.abs(car.speed) > 235,
    left: diff < -0.08,
    right: diff > 0.08,
    brake: sharp,
  };
}

/** Fresh grid: player and rivals at the start line, race clock at zero. */
export function createGrid(track, startIndex, random) {
  const player = createPlayerCar(track, startIndex);
  const rivals = createRivals(track, startIndex, random);
  return { player, rivals, raceTime: 0 };
}

/**
 * A scripted handbrake slide: steer into the bend the road is making, handbrake on,
 * throttle held, for a fixed burst — the real physics answers with the tail out and
 * smoke off the rear tyres, deterministically.
 */
function driftBurst(grid, track, steps) {
  const dir = Math.sign(track.samples[grid.player.sample].curvature) || 1;
  const drive = { up: true, down: false, left: dir < 0, right: dir > 0, brake: true };
  for (let i = 0; i < steps; i += 1) stepRace(grid, drive, track);
}

/** Advance one fixed step of the race: player, rivals, lap line, clock. */
export function stepRace(grid, drive, track) {
  const prevDist = sampleDistance(track, grid.player.sample);
  stepPlayerCar(grid.player, drive, SAMPLE, track, true);
  stepRivals(grid.rivals, SAMPLE, track, grid.player.totalProgress, grid.raceTime, RACE.laps);
  grid.raceTime += SAMPLE;
  return checkFinishLine(grid.player, prevDist, track);
}

function viewOf(grid, track, startIndex, screen, extra = {}) {
  return {
    player: grid.player,
    rivals: grid.rivals,
    track,
    startIndex,
    raceTime: grid.raceTime,
    position: racePosition(grid.player.totalProgress, grid.rivals),
    standings: buildStandings(grid.player, grid.rivals),
    screen,
    countdown: 3,
    flash: null,
    flashUntil: 0,
    newBest: false,
    bestMs: 0,
    ...extra,
  };
}

/** The infield hairpin's apex sample: the sharpest bend in the infield band. */
function hairpinApexIndex(track) {
  let best = 0;
  let bestCurve = -1;
  for (let i = 0; i < track.count; i += 1) {
    const s = track.samples[i];
    if (s.x < 1000 || s.x > 1550 || s.y < 700 || s.y > 1030) continue;
    const c = Math.abs(s.curvature);
    if (c > bestCurve) {
      bestCurve = c;
      best = i;
    }
  }
  return best;
}

/**
 * Set the race to the named scene (start, race, corner or finish; any other name is
 * start) and return the view the renderer draws over it.
 */
export function stageShot(name, track, startIndex, random) {
  if (name !== 'race' && name !== 'corner' && name !== 'finish') {
    const grid = createGrid(track, startIndex, random);
    return viewOf(grid, track, startIndex, SCREEN_COUNTDOWN, { countdown: 3 });
  }
  const grid = createGrid(track, startIndex, random);
  if (name === 'finish') {
    for (let i = 0; i < 24000 && !grid.player.finished; i += 1) {
      stepRace(grid, autopilotDrive(track, grid.player), track);
    }
    return viewOf(grid, track, startIndex, SCREEN_FINISH, {
      newBest: true,
      position: racePosition(grid.player.totalProgress, grid.rivals),
    });
  }
  if (name === 'corner') {
    // Into the infield hairpin on lap 1, handbrake on, the field still bunched.
    const apex = hairpinApexIndex(track);
    const target = sampleDistance(track, (apex - 4 + track.count) % track.count);
    for (let i = 0; i < 60 * 90; i += 1) {
      stepRace(grid, autopilotDrive(track, grid.player), track);
      if (grid.player.totalProgress >= target) break;
    }
    // A few more steps puts the car right at the apex, then a handbrake burst
    // leaves it mid-slide at the apex, smoke hanging over the corner.
    for (let i = 0; i < 8; i += 1) stepRace(grid, autopilotDrive(track, grid.player), track);
    driftBurst(grid, track, 22);
    return viewOf(grid, track, startIndex, SCREEN_PLAY, {});
  }
  // Mid-race: lap 2, past the first third of it — then run on to the next real
  // corner and finish the scene with a handbrake burst, so the frame shows a drift.
  const gridStart = grid.player.totalProgress;
  for (let i = 0; i < 60 * 120; i += 1) {
    stepRace(grid, autopilotDrive(track, grid.player), track);
    if (grid.player.lap >= 2 && grid.player.totalProgress > gridStart + track.length * 1.35) break;
  }
  for (let i = 0; i < 60 * 20; i += 1) {
    if (Math.abs(track.samples[grid.player.sample].curvature) > 0.05) break;
    stepRace(grid, autopilotDrive(track, grid.player), track);
    if (grid.player.finished) break;
  }
  if (!grid.player.finished) driftBurst(grid, track, 22);
  return viewOf(grid, track, startIndex, SCREEN_PLAY, {
    flash: grid.player.lap >= 2 ? `LAP ${grid.player.lap}/3` : null,
    flashUntil: performance.now() + 60000,
  });
}
