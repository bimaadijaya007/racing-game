// Kestrel Ring: one closed circuit, sampled from a Catmull-Rom spline through control
// points. The loop is a rounded bowl with an S-curve across the top straight and a hairpin
// dip on the left — a shape you can recognise at a glance. Everything about the track
// (points, tangents, curvature, length) is derived from the samples, so the car, the rivals,
// the lap logic and the minimap all agree on where the road is.
import { FIELD } from './config.js';

/** Control points of the centreline, clockwise from the start straight. */
export const CONTROL_POINTS = [
  [320, 640], [640, 700], [960, 670], [1120, 520], [1100, 320],
  [940, 200], [760, 150], [560, 210], [700, 300], [520, 330],
  [340, 300], [230, 420], [260, 540],
];

export const ROAD_HALF = 48;
export const SAMPLES_PER_SEGMENT = 48;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled track: points with x, y, angle, curvature and distance along the loop. */
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const count = raw.length;
  const samples = raw.map(([x, y], i) => {
    const next = raw[(i + 1) % count];
    const prev = raw[(i - 1 + count) % count];
    const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    return { x, y, angle, dist: 0, curvature: 0 };
  });
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = length;
    length += seg;
  }
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    let turn = b.angle - a.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    samples[i].curvature = turn;
  }
  return { samples, length, count };
}

/** Distance from a point to the centreline, and which sample is nearest (searched near `hint`). */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint;
  let bestD = Infinity;
  const window = 60;
  for (let off = -window; off <= window; off += 1) {
    const i = (((hint + off) % count) + count) % count;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (a respawn, a shot scene), fall back to a full scan.
  if (bestD > ROAD_HALF * ROAD_HALF * 4) {
    for (let i = 0; i < count; i += 1) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

/** Distance along the loop (0..length) of sample `index`, plus a fractional offset. */
export function sampleDistance(track, index) {
  return track.samples[index].dist;
}

/** A point `ahead` pixels along the centreline from sample `index`, with its angle. */
export function pointAhead(track, index, ahead) {
  const { samples, count, length } = track;
  const start = samples[index].dist;
  let target = start + ahead;
  if (target >= length) target -= length;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= target) lo = mid;
    else hi = mid - 1;
  }
  return samples[lo];
}

/** Start/finish: the sample at the bottom straight, where the grid lines up. */
export function startSample(track) {
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const s = track.samples[i];
    // The bottom straight runs left-to-right near y=690; pick its middle sample.
    const score = s.y - Math.abs(s.x - 620) * 0.4 - Math.abs(Math.sin(s.angle)) * 400;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

export { FIELD };
