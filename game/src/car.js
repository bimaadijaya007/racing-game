// The player's car: arcade physics with a real feel — accelerate, brake, reverse, steer
// harder at low speed, drift when you turn hard at speed, and lose pace on the grass.
// Lap counting needs the checkpoints: a lap only counts after the car passed both
// markers, so cutting the start line backwards never banks a lap.
import { PLAYER, RACE } from './config.js';
import { ROAD_HALF, nearestSample, pointAhead, sampleDistance } from './track.js';

export function createPlayerCar(track, startIndex) {
  const start = track.samples[startIndex];
  const angle = start.angle;
  // The grid sits just behind the line, the player in the middle of the road.
  const back = 46;
  return {
    x: start.x - Math.cos(angle) * back,
    y: start.y - Math.sin(angle) * back,
    angle,
    speed: 0,
    lateralSpeed: 0,
    sample: startIndex,
    offTrack: false,
    drifting: false,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    raceTime: 0,
    finished: false,
    finishTime: null,
    checkpoints: [false, false],
    totalProgress: 0,
    skids: [],
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * One fixed step. `drive` is { up, down, left, right } (booleans); `elapsed` counts only
 * after the lights go out. Returns nothing; the car's fields are the state.
 */
export function stepPlayerCar(car, drive, dt, track, elapsed) {
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.distance > ROAD_HALF;
  const onRoad = !car.offTrack;
  const maxSpeed = onRoad ? PLAYER.maxSpeed : PLAYER.offTrackMax;
  const accel = onRoad ? PLAYER.accel : PLAYER.offTrackAccel;

  if (drive.up) car.speed += accel * dt;
  else if (drive.down) {
    if (car.speed > 20) car.speed -= PLAYER.brake * dt;
    else car.speed -= accel * 0.5 * dt;
  } else {
    // Coast: drag and rolling resistance bleed speed off.
    car.speed -= car.speed * 0.35 * dt + Math.sign(car.speed) * 22 * dt;
    if (Math.abs(car.speed) < 6) car.speed = 0;
  }
  if (car.speed > maxSpeed) car.speed = maxSpeed;
  if (car.speed < -PLAYER.reverseMax) car.speed = -PLAYER.reverseMax;

  // Steering bites less the faster you go, and not at all standing still.
  const steerAuthority = Math.min(1, Math.abs(car.speed) / 140);
  const steer = (drive.left ? -1 : 0) + (drive.right ? 1 : 0);
  const direction = car.speed >= 0 ? 1 : -1;
  car.angle += steer * PLAYER.steerRate * steerAuthority * direction * dt;

  // Handbrake (Space): scrubs speed and kicks the tail out for a sharp drift.
  if (drive.brake && Math.abs(car.speed) > 150) {
    car.speed -= Math.sign(car.speed) * 520 * dt;
    if (steer !== 0) car.lateralSpeed += steer * 220 * dt;
  }

  // Velocity splits into forward motion and a sideways slide; grip pulls the slide back.
  // Hard steering at speed keeps the slide alive: that is the drift, and it leaves marks.
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const fwdSpeed = car.speed;
  const latDirX = -forwardY;
  const latDirY = forwardX;
  const hardTurn = steer !== 0 && Math.abs(car.speed) > 300;
  const grip = hardTurn ? PLAYER.driftGrip : PLAYER.grip;
  car.drifting = hardTurn && Math.abs(car.lateralSpeed) > 40;
  car.lateralSpeed *= Math.exp(-grip * dt);
  if (hardTurn) car.lateralSpeed += steer * 90 * dt * Math.abs(car.speed) / 300;

  const vx = forwardX * fwdSpeed + latDirX * car.lateralSpeed;
  const vy = forwardY * fwdSpeed + latDirY * car.lateralSpeed;
  car.x += vx * dt;
  car.y += vy * dt;

  if (car.drifting) {
    car.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
    if (car.skids.length > 220) car.skids.shift();
  }
  for (const skid of car.skids) skid.life -= dt * 0.12;
  car.skids = car.skids.filter((s) => s.life > 0);

  // Lap and race timing, from distance along the loop.
  const dist = sampleDistance(track, car.sample);
  const lapFraction = dist / track.length;
  if (lapFraction > RACE.checkpoints[0] && lapFraction < RACE.checkpoints[0] + 0.2) car.checkpoints[0] = true;
  if (lapFraction > RACE.checkpoints[1] && lapFraction < RACE.checkpoints[1] + 0.2) car.checkpoints[1] = true;
  car.totalProgress = (car.lap - 1) * track.length + dist;
  if (elapsed) car.raceTime += dt;
}

/** Called when the car crosses the start/finish line; returns 'lap' or 'finish' or null. */
export function checkFinishLine(car, prevDist, track) {
  const dist = sampleDistance(track, car.sample);
  const crossed = prevDist > track.length * 0.92 && dist < track.length * 0.08;
  if (!crossed) return null;
  if (!car.checkpoints[0] || !car.checkpoints[1]) return null;
  car.checkpoints = [false, false];
  const lapTime = car.raceTime - car.lapStart;
  car.lapTimes.push(lapTime);
  if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lapStart = car.raceTime;
  if (car.lap >= RACE.laps) {
    car.finished = true;
    car.finishTime = car.raceTime;
    return 'finish';
  }
  car.lap += 1;
  return 'lap';
}

/** Where the car is on the loop, for the autopilot and the rivals: a point ahead of it. */
export function lookAheadPoint(track, car, ahead) {
  return pointAhead(track, car.sample, ahead);
}

export { wrapAngle };
