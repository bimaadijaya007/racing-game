// The rival field: three cars that drive the racing line. Each one brakes for corners
// (its target speed falls with the curvature ahead), holds its own lateral offset, and
// rubber-bands a little — faster when it falls behind the player, slower when it pulls
// away — so the field stays close for the whole race instead of spreading out.
import { RIVALS } from './config.js';
import { pointAhead, sampleDistance } from './track.js';

/** Rival i starts a few car-lengths ahead of the grid, staggered across the road. */
export function createRivals(track, startIndex, random) {
  return RIVALS.map((spec, i) => {
    const ahead = 90 + i * 52;
    const at = pointAhead(track, startIndex, ahead);
    const atIndex = track.samples.indexOf(at);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    const jitter = (random() - 0.5) * 14;
    return {
      ...spec,
      x: at.x + nx * (spec.lateral + jitter),
      y: at.y + ny * (spec.lateral + jitter),
      angle: at.angle,
      speed: 0,
      sample: atIndex,
      dist: sampleDistance(track, startIndex) + ahead,
      lap: 1,
      totalProgress: ahead,
      finished: false,
      finishTime: null,
    };
  });
}

/** One fixed step for every rival. `playerProgress` drives the rubber-band. */
export function stepRivals(rivals, dt, track, playerProgress, raceTime, raceLaps) {
  for (const rival of rivals) {
    if (rival.finished) continue;
    // How sharp is the road 140 px ahead? That sets the corner speed.
    const aheadPoint = pointAhead(track, rival.sample, 150);
    const corner = Math.min(1, Math.abs(aheadPoint.curvature) * 90);
    let target = 375 * rival.pace * (1 - corner * 0.62);
    // Rubber-band: stay within reach of the player either way.
    const gap = playerProgress - rival.totalProgress;
    if (gap > 250) target *= 1.07;
    else if (gap < -350) target *= 0.94;
    const accel = rival.speed < target ? 400 : 620;
    rival.speed += Math.sign(target - rival.speed) * Math.min(Math.abs(target - rival.speed), accel * dt);
    // Steer toward a point a little ahead on its own line (centreline + its offset).
    const look = pointAhead(track, rival.sample, 110);
    const nx = -Math.sin(look.angle);
    const ny = Math.cos(look.angle);
    const tx = look.x + nx * rival.lateral;
    const ty = look.y + ny * rival.lateral;
    const want = Math.atan2(ty - rival.y, tx - rival.x);
    let turn = want - rival.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    rival.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
    rival.x += Math.cos(rival.angle) * rival.speed * dt;
    rival.y += Math.sin(rival.angle) * rival.speed * dt;
    // Advance along the loop by nearest-sample search near the last one.
    let best = rival.sample;
    let bestD = Infinity;
    for (let off = -30; off <= 30; off += 1) {
      const i = (((rival.sample + off) % track.count) + track.count) % track.count;
      const s = track.samples[i];
      const d = (s.x - rival.x) * (s.x - rival.x) + (s.y - rival.y) * (s.y - rival.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const prevDist = rival.dist;
    rival.sample = best;
    rival.dist = sampleDistance(track, best);
    if (prevDist > track.length * 0.92 && rival.dist < track.length * 0.08) {
      if (rival.lap >= raceLaps) {
        rival.finished = true;
        rival.finishTime = raceTime;
      } else {
        rival.lap += 1;
      }
    }
    rival.totalProgress = (rival.lap - 1) * track.length + rival.dist;
  }
}

/** The player's place (1-4) from total progress along the loop. */
export function racePosition(playerProgress, rivals) {
  let place = 1;
  for (const rival of rivals) {
    if (rival.totalProgress > playerProgress) place += 1;
  }
  return place;
}
