// The circuits: a closed Catmull-Rom spline through each track's control points, sampled
// into a centreline with a distance, a tangent and a curvature at every step, plus the
// seeded scenery that makes each circuit its own place — market stalls, lantern strings,
// buildings, trees and rain puddles — and the paper-lantern pickups on the racing line.
// Nothing here draws: the renderer reads the samples and the scenery lists.
import { createRandom } from './random.js';

/** Samples per spline segment: 12 control points give about 720 samples, ~4 units apart. */
const SUBDIV = 60;
/** How far ahead of a car the nearest-sample search looks, in samples, each way. */
const SEARCH = 48;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Build a track from its definition: sample the spline, then derive distance, tangent and
 * curvature per sample, then place the seeded scenery and lantern pickups.
 */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SUBDIV; k += 1) {
      const t = k / SUBDIV;
      xs.push(catmull(p0[0], p1[0], p2[0], p3[0], t));
      ys.push(catmull(p0[1], p1[1], p2[1], p3[1], t));
    }
  }
  const count = xs.length;
  const ss = new Array(count);
  const angs = new Array(count);
  const curvs = new Array(count);
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    const dx = xs[j] - xs[i];
    const dy = ys[j] - ys[i];
    const step = Math.hypot(dx, dy);
    ss[i] = length;
    angs[i] = Math.atan2(dy, dx);
    length += step;
  }
  // Curvature from the tangent's change over a short window, per unit of track length.
  for (let i = 0; i < count; i += 1) {
    const a = angs[(i + 5) % count];
    const b = angs[(i - 5 + count) % count];
    const d = ss[(i + 5) % count] - ss[(i - 5 + count) % count];
    const span = d > 0 ? d : length + d;
    curvs[i] = Math.abs(wrapAngle(a - b)) / Math.max(span, 1);
  }

  const random = createRandom(def.seed);
  const half = def.width / 2;
  const scenery = { stalls: [], buildings: [], trees: [], strings: [], puddles: [] };
  // Market stalls and buildings sit just outside the asphalt, facing the track.
  for (let i = 0; i < count; i += 13) {
    const r = random();
    const side = random() < 0.5 ? -1 : 1;
    const off = half + 26 + random() * 46;
    const nx = Math.cos(angs[i] + Math.PI / 2) * side * off;
    const ny = Math.sin(angs[i] + Math.PI / 2) * side * off;
    const x = xs[i] + nx;
    const y = ys[i] + ny;
    if (x < 24 || x > 1256 || y < 24 || y > 456) continue;
    if (r < 0.42) scenery.stalls.push({ x, y, w: 26 + random() * 18, h: 20 + random() * 12, a: angs[i], c: Math.floor(random() * 5) });
    else if (r < 0.62) scenery.buildings.push({ x, y, w: 34 + random() * 30, h: 28 + random() * 26, a: angs[i], lit: random() });
    else if (r < 0.8) scenery.trees.push({ x, y, r: 9 + random() * 7 });
  }
  // Lantern strings glow along both edges of the circuit.
  for (let i = 0; i < count; i += 9) {
    for (const side of [-1, 1]) {
      const off = half + 7;
      const nx = Math.cos(angs[i] + Math.PI / 2) * side * off;
      const ny = Math.sin(angs[i] + Math.PI / 2) * side * off;
      scenery.strings.push({ x: xs[i] + nx, y: ys[i] + ny, ph: random() * Math.PI * 2 });
    }
  }
  // Rain puddles sit on the asphalt, worst where the road is flattest.
  const rain = def.rain;
  const puddleCount = [2, 5, 9, 14][rain];
  for (let p = 0; p < puddleCount; p += 1) {
    const i = Math.floor(random() * count);
    const lat = (random() - 0.5) * (def.width - 44);
    const nx = Math.cos(angs[i] + Math.PI / 2) * lat;
    const ny = Math.sin(angs[i] + Math.PI / 2) * lat;
    scenery.puddles.push({ x: xs[i] + nx, y: ys[i] + ny, rx: 16 + random() * 16, ry: 10 + random() * 8, a: angs[i] });
  }

  // Paper lanterns on the racing line, one every ~150 samples, skipping the start straight.
  const pickups = [];
  for (let i = 60; i < count - 60; i += 150) {
    const lat = ((i / 150) % 3 - 1) * 22;
    const nx = Math.cos(angs[i] + Math.PI / 2) * lat;
    const ny = Math.sin(angs[i] + Math.PI / 2) * lat;
    pickups.push({ s: ss[i], x: xs[i] + nx, y: ys[i] + ny, taken: false, timer: 0 });
  }

  return {
    def, xs, ys, ss, angs, curvs, count, length, width: def.width,
    rain: def.rain, scenery, pickups,
  };
}

/** The sample nearest (x, y), searching a window around the car's last known sample. */
export function nearestSample(track, x, y, hint) {
  const { xs, ys, count } = track;
  let best = hint;
  let bestD = Infinity;
  for (let k = -SEARCH; k <= SEARCH; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = xs[i] - x;
    const dy = ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Distance along the centreline of sample i, in world units. */
export function sampleDistance(track, i) {
  return track.ss[((i % track.count) + track.count) % track.count];
}

/** The point at distance `s` along the centreline, offset `lateral` units to the left (+) of travel. */
export function pointAt(track, s, lateral) {
  const { xs, ys, angs, ss, count, length } = track;
  let d = ((s % length) + length) % length;
  // Binary search: ss is increasing over the samples.
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ss[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % count;
  const span = j === 0 ? length - ss[i] : ss[j] - ss[i];
  const t = span > 0 ? (d - ss[i]) / span : 0;
  const x = xs[i] + (xs[j] - xs[i]) * t;
  const y = ys[i] + (ys[j] - ys[i]) * t;
  const a = angs[i];
  return {
    x: x + Math.cos(a + Math.PI / 2) * lateral,
    y: y + Math.sin(a + Math.PI / 2) * lateral,
    angle: a,
  };
}

/** Curvature (radians per world unit) at distance `s` along the centreline. */
export function curvatureAt(track, s) {
  const d = ((s % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.ss[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  return track.curvs[lo];
}

/** The eight grid slots: staggered pairs behind the start line, player last (P8). */
export function gridSlots(track) {
  const slots = [];
  for (let i = 0; i < 8; i += 1) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    slots.push(pointAt(track, track.length - 34 - row * 46, side * 26));
  }
  return slots;
}
