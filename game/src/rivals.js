// The rival field: three cars that drive the racing line. Each one brakes for corners
// (its target speed falls with the curvature ahead), holds its own lateral offset, and
// rubber-bands a little — faster when it falls behind the player, slower when it pulls
// away — so the field stays close for the whole race instead of spreading out.
import { COLORS, RIVALS } from './config.js';
import { pointAhead, sampleDistance } from './track.js';

/** Rival i starts a few car-lengths ahead of the grid, staggered across the road. */
export function createRivals(track, startIndex, random) {
  return RIVALS.map((spec, i) => {
    const ahead = 120 + i * 70;
    const at = pointAhead(track, startIndex, ahead);
    const atIndex = track.samples.indexOf(at);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    const jitter = (random() - 0.5) * 14;
    const dist = sampleDistance(track, atIndex);
    return {
      ...spec,
      x: at.x + nx * (spec.lateral + jitter),
      y: at.y + ny * (spec.lateral + jitter),
      angle: at.angle,
      speed: 0,
      sample: atIndex,
      dist,
      prevDist: dist,
      progressBase: 0,
      lap: 1,
      totalProgress: dist,
      finished: false,
      finishTime: null,
      puffs: [],
      puffClock: 0,
    };
  });
}

/** One fixed step for every rival. `playerProgress` drives the rubber-band. */
export function stepRivals(rivals, dt, track, playerProgress, raceTime, raceLaps) {
  for (const rival of rivals) {
    // Puffs keep ageing even after a rival finishes, so no smoke freezes mid-air.
    for (const puff of rival.puffs) {
      puff.life -= dt * 1.3;
      puff.r += 15 * dt;
      puff.y -= 6 * dt;
    }
    rival.puffs = rival.puffs.filter((p) => p.life > 0);
    if (rival.finished) continue;
    // How sharp is the road 200 px ahead? That sets the corner speed.
    const aheadPoint = pointAhead(track, rival.sample, 200);
    const corner = Math.min(1, Math.abs(aheadPoint.curvature) * 6);
    let target = 218 * rival.pace * (1 - corner * 0.62);
    // Rubber-band: stay within reach of the player either way.
    const gap = playerProgress - rival.totalProgress;
    if (gap > 250) target *= 1.07;
    else if (gap < -350) target *= 0.94;
    const accel = rival.speed < target ? 320 : 560;
    rival.speed += Math.sign(target - rival.speed) * Math.min(Math.abs(target - rival.speed), accel * dt);
    // Steer toward a point a little ahead on its own line (centreline + its offset).
    const look = pointAhead(track, rival.sample, 150);
    const nx = -Math.sin(look.angle);
    const ny = Math.cos(look.angle);
    const tx = look.x + nx * rival.lateral;
    const ty = look.y + ny * rival.lateral;
    const want = Math.atan2(ty - rival.y, tx - rival.x);
    let turn = want - rival.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    rival.angle += Math.max(-3.2 * dt, Math.min(3.2 * dt, turn));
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
    // Monotonic progress, same wrap-aware base as the player's.
    if (rival.dist < rival.prevDist - track.length * 0.5) rival.progressBase += track.length;
    else if (rival.dist > rival.prevDist + track.length * 0.5) rival.progressBase -= track.length;
    rival.prevDist = rival.dist;
    rival.totalProgress = rival.progressBase + rival.dist;
    // Tyre smoke when a rival is working hard through a corner: same puffs as the
    // player's, spawned from the sim so staged scenes are reproducible.
    if (corner > 0.35 && rival.speed > 120) {
      rival.puffClock += dt;
      if (rival.puffClock > 0.05) {
        rival.puffClock = 0;
        rival.puffs.push({
          x: rival.x - Math.cos(rival.angle) * 13,
          y: rival.y - Math.sin(rival.angle) * 13,
          r: 4,
          life: 0.8,
        });
        if (rival.puffs.length > 40) rival.puffs.shift();
      }
    }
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

/** The reference pace a distance gap is turned into a time gap with, px per second. */
const GAP_PACE = 140;

/**
 * The live classification: every car in running order (finishers first, by time; then
 * by progress), each with its gap to the leader in seconds — a real time gap for a
 * finisher, a distance-derived one for a car still running. The leader's gap is null.
 */
export function buildStandings(player, rivals) {
  const entries = [
    {
      name: 'Comet', color: COLORS.playerColor, number: 7, isPlayer: true,
      finished: player.finished, finishTime: player.finishTime,
      totalProgress: player.totalProgress, lap: player.lap,
    },
    ...rivals.map((r) => ({
      name: r.name, color: r.color, number: r.number, isPlayer: false,
      finished: r.finished, finishTime: r.finishTime,
      totalProgress: r.totalProgress, lap: r.lap,
    })),
  ];
  entries.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  const leader = entries[0];
  for (const entry of entries) {
    if (entry === leader) entry.gapSec = null;
    else if (entry.finished && leader.finished) entry.gapSec = entry.finishTime - leader.finishTime;
    else entry.gapSec = Math.max(0, (leader.totalProgress - entry.totalProgress) / GAP_PACE);
  }
  return entries;
}
