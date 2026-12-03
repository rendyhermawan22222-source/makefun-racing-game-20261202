// The time-trial ghost: the player's best lap, recorded at 10 Hz and replayed as a
// translucent cart, so a time trial is always a race against your own best self. The
// ghost is kept per track in localStorage and loaded again on the next visit.
import { GHOST_KEY } from './config.js';

/** A fresh, empty ghost for one lap. */
export function createGhost() {
  return { trackId: null, lapTime: 0, samples: [], lastSample: -1 };
}

/** Record this frame's pose into the ghost, at most once per tenth of a second. */
export function recordGhost(ghost, t, x, y, angle) {
  if (t - ghost.lastSample < 0.1 && ghost.samples.length > 0) return;
  ghost.lastSample = t;
  ghost.samples.push([Math.round(t * 100) / 100, Math.round(x), Math.round(y), Math.round(angle * 100) / 100]);
}

/** The ghost's pose at lap time `t`, interpolated between its samples. */
export function ghostAt(ghost, t) {
  const s = ghost.samples;
  if (s.length === 0) return null;
  if (t <= s[0][0]) return { x: s[0][1], y: s[0][2], angle: s[0][3] };
  if (t >= s[s.length - 1][0]) return { x: s[s.length - 1][1], y: s[s.length - 1][2], angle: s[s.length - 1][3] };
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid][0] <= t) lo = mid;
    else hi = mid - 1;
  }
  const a = s[lo];
  const b = s[lo + 1];
  const f = (t - a[0]) / Math.max(b[0] - a[0], 0.001);
  let da = b[3] - a[3];
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, angle: a[3] + da * f };
}

export function loadGhost(trackId) {
  try {
    const raw = window.localStorage.getItem(GHOST_KEY + trackId);
    if (!raw) return null;
    const g = JSON.parse(raw);
    if (!g || !Array.isArray(g.samples) || g.samples.length < 10) return null;
    return g;
  } catch {
    return null;
  }
}

export function saveGhost(trackId, lapTime, samples) {
  try {
    window.localStorage.setItem(GHOST_KEY + trackId, JSON.stringify({ trackId, lapTime, samples }));
  } catch {
    // Storage can be off: the ghost then lasts this visit only.
  }
}
