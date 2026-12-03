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
  const back = 64;
  const x = start.x - Math.cos(angle) * back;
  const y = start.y - Math.sin(angle) * back;
  const near = nearestSample(track, x, y, startIndex);
  const startDist = sampleDistance(track, near.index);
  return {
    x,
    y,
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
    totalProgress: startDist,
    prevDist: startDist,
    progressBase: 0,
    skids: [],
    puffs: [],
    puffClock: 0,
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

  // Handbrake (Space): scrubs some speed and kicks the tail out for a sharp drift.
  // The kick works at any real speed; the scrub is gentler than the foot brake, so
  // the slide has time to build before the speed is gone.
  if (drive.brake && Math.abs(car.speed) > 60) {
    car.speed -= Math.sign(car.speed) * 380 * dt;
    if (steer !== 0) car.lateralSpeed += steer * 240 * dt;
  }

  // Velocity splits into forward motion and a sideways slide; grip pulls the slide back.
  // Hard steering at speed keeps the slide alive: that is the drift, and it leaves marks.
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const fwdSpeed = car.speed;
  const latDirX = -forwardY;
  const latDirY = forwardX;
  const hardTurn = steer !== 0 && Math.abs(car.speed) > 185;
  const grip = hardTurn ? PLAYER.driftGrip : PLAYER.grip;
  car.drifting = hardTurn && Math.abs(car.lateralSpeed) > 30;
  car.lateralSpeed *= Math.exp(-grip * dt);
  if (hardTurn) car.lateralSpeed += steer * 90 * dt * Math.abs(car.speed) / 280;
  // A handbrake slide counts too: tail out under braking, even below drift speed.
  const sliding = car.drifting
    || (drive.brake && Math.abs(car.lateralSpeed) > 25 && Math.abs(car.speed) > 90);

  const vx = forwardX * fwdSpeed + latDirX * car.lateralSpeed;
  const vy = forwardY * fwdSpeed + latDirY * car.lateralSpeed;
  car.x += vx * dt;
  car.y += vy * dt;

  if (sliding) {
    car.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
    if (car.skids.length > 220) car.skids.shift();
    // Smoke off the rear tyres while the tail is out: a puff every few steps, growing
    // and thinning as it hangs in the air. Purely from the sim, so a staged screenshot
    // scene shows the same cloud every run.
    car.puffClock += dt;
    if (car.puffClock > 0.03) {
      car.puffClock = 0;
      car.puffs.push({
        x: car.x - forwardX * 13 + latDirX * car.lateralSpeed * 0.04,
        y: car.y - forwardY * 13 + latDirY * car.lateralSpeed * 0.04,
        r: 5,
        life: 1,
      });
      if (car.puffs.length > 70) car.puffs.shift();
    }
  }
  for (const skid of car.skids) skid.life -= dt * 0.12;
  car.skids = car.skids.filter((s) => s.life > 0);
  for (const puff of car.puffs) {
    puff.life -= dt * 1.15;
    puff.r += 17 * dt;
    puff.y -= 7 * dt;
  }
  car.puffs = car.puffs.filter((p) => p.life > 0);

  // Lap and race timing, from distance along the loop. Progress is kept monotonic
  // with a wrap-aware base: the raw distance jumps from the loop's end back to its
  // start at the line, and the base absorbs that jump in either direction, so
  // positions and gaps never glitch at the line — not even on the final crossing.
  const dist = sampleDistance(track, car.sample);
  const lapFraction = dist / track.length;
  if (lapFraction > RACE.checkpoints[0] && lapFraction < RACE.checkpoints[0] + 0.2) car.checkpoints[0] = true;
  if (lapFraction > RACE.checkpoints[1] && lapFraction < RACE.checkpoints[1] + 0.2) car.checkpoints[1] = true;
  if (dist < car.prevDist - track.length * 0.5) car.progressBase += track.length;
  else if (dist > car.prevDist + track.length * 0.5) car.progressBase -= track.length;
  car.prevDist = dist;
  car.totalProgress = car.progressBase + dist;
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
