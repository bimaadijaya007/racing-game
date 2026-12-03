// The screenshot scenes behind ?shot=start|race|finish. Each one plays the real rules
// forward from a fresh grid for a fixed amount of race, steered by a simple autopilot
// (aim at a point ahead on the centreline, brake for sharp corners), so the frame is what
// a real race looks like and the same seed always gives the same frame.
import { RACE } from './config.js';
import { createPlayerCar, stepPlayerCar, checkFinishLine } from './car.js';
import { createRivals, stepRivals, racePosition } from './rivals.js';
import { pointAhead, sampleDistance } from './track.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PLAY } from './render.js';

const SAMPLE = 1 / 60;

/** Steer at the racing line ahead; brake when the road ahead turns sharply. */
export function autopilotDrive(track, car) {
  const look = pointAhead(track, car.sample, 90 + Math.abs(car.speed) * 0.18);
  const want = Math.atan2(look.y - car.y, look.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const ahead = pointAhead(track, car.sample, 170);
  const sharp = Math.abs(ahead.curvature) > 0.02 && Math.abs(car.speed) > 240;
  return {
    up: !sharp,
    down: sharp,
    left: diff < -0.08,
    right: diff > 0.08,
    brake: false,
  };
}

/** Fresh grid: player and rivals at the start line, race clock at zero. */
export function createGrid(track, startIndex, random) {
  const player = createPlayerCar(track, startIndex);
  const rivals = createRivals(track, startIndex, random);
  return { player, rivals, raceTime: 0 };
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
    screen,
    countdown: 3,
    flash: null,
    flashUntil: 0,
    newBest: false,
    bestMs: 0,
    ...extra,
  };
}

/**
 * Set the race to the named scene (start, race or finish; any other name is start) and
 * return the view the renderer draws over it.
 */
export function stageShot(name, track, startIndex, random) {
  if (name !== 'race' && name !== 'finish') {
    const grid = createGrid(track, startIndex, random);
    return viewOf(grid, track, startIndex, SCREEN_COUNTDOWN, { countdown: 3 });
  }
  const grid = createGrid(track, startIndex, random);
  const finishAt = name === 'finish';
  const maxSteps = finishAt ? 24000 : 60 * 52;
  let result = null;
  for (let i = 0; i < maxSteps; i += 1) {
    result = stepRace(grid, autopilotDrive(track, grid.player), track);
    if (finishAt && grid.player.finished) break;
    if (!finishAt && grid.player.lap >= 2 && grid.player.totalProgress > track.length * 1.35) break;
  }
  if (finishAt) {
    return viewOf(grid, track, startIndex, SCREEN_FINISH, {
      newBest: true,
      position: racePosition(grid.player.totalProgress, grid.rivals),
    });
  }
  return viewOf(grid, track, startIndex, SCREEN_PLAY, {
    flash: grid.player.lap >= 2 ? 'LAP 2/3' : null,
    flashUntil: performance.now() + 60000,
  });
}
