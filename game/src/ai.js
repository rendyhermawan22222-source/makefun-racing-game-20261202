// The seven rivals' driving: each one chases a point ahead on the centreline, offset to its
// own racing line, and brakes for the corner it can see coming. Faster drivers carry more
// speed into corners; every driver makes seeded mistakes — a late brake, a wide line — so a
// race is won on the track, not on paper. The same controller drives the player's cart in
// the screenshot scenes and in the autopilot playtest.
import { CAR } from './config.js';
import { pointAt } from './tracks.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Signed curvature at distance s: positive when the road bends left. */
function signedCurvature(track, s) {
  const d = ((s % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.ss[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const a = track.angs[(i + 5) % track.count];
  const b = track.angs[(i - 5 + track.count) % track.count];
  const span = track.ss[(i + 5) % track.count] - track.ss[(i - 5 + track.count) % track.count];
  const len = span > 0 ? span : track.length + span;
  return wrapAngle(a - b) / Math.max(len, 1);
}

/** The worst (tightest) curvature in the next `ahead` units of track. */
function worstCurvature(track, s, ahead) {
  let worst = 0;
  for (let d = 0; d <= ahead; d += 24) {
    const c = Math.abs(signedCurvature(track, s + d));
    if (c > worst) worst = c;
  }
  return worst;
}

/** A driver's mind: its racing line, its nerve, and when its next mistake comes. */
export function createDriver(def, random) {
  return {
    def,
    lateralBase: (random() - 0.5) * 44,
    mistakeIn: 6 + random() * 8,
    mistakeLeft: 0,
    mistakeSwing: 0,
    charge: 40 + random() * 20,
    phase: random() * Math.PI * 2,
  };
}

/**
 * One step of driving for `car` on `track`. `playerProgress` is the player's race progress
 * (for the rubber band: a rival far ahead eases off, one far behind pushes on). Returns the
 * control the physics step takes: throttle, steer, drift, boost.
 */
export function driveAI(driver, car, track, playerProgress, progress, dt, random, gripMul) {
  // Mistakes: a seeded wobble every few seconds — a wide line and a late brake.
  driver.mistakeIn -= dt;
  if (driver.mistakeIn <= 0) {
    driver.mistakeLeft = 1.2 + random() * 0.8;
    driver.mistakeSwing = (random() - 0.5) * 70;
    driver.mistakeIn = 7 + random() * 9;
  }
  if (driver.mistakeLeft > 0) driver.mistakeLeft -= dt;

  const speed = Math.max(0, car.speed);
  const ahead = 55 + speed * 0.42;
  const curv = signedCurvature(track, car.s + ahead * 0.5);
  // Cut to the inside of the corner ahead; the mistake swings the line wide instead.
  let lateral = driver.lateralBase + clamp(curv * 2600, -30, 30);
  if (driver.mistakeLeft > 0) lateral += driver.mistakeSwing;
  lateral = clamp(lateral, -(track.width / 2 - 16), track.width / 2 - 16);
  const target = pointAt(track, car.s + ahead, lateral);

  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);

  // Corner speed from the tightest bend ahead: v = sqrt(lateral grip / curvature).
  const worst = worstCurvature(track, car.s + 30, 150);
  const cornerSpeed = worst > 0.0004 ? Math.sqrt(1100 / worst) : CAR.topSpeed;
  let targetSpeed = Math.min(CAR.topSpeed * driver.def.skill, cornerSpeed);
  if (driver.mistakeLeft > 0) targetSpeed *= 0.85;
  // Rubber band: never more than a few seconds from the player either way.
  const gap = progress - playerProgress;
  if (gap > 500) targetSpeed *= 0.965;
  else if (gap < -500) targetSpeed *= 1.035;
  targetSpeed *= 0.94 + 0.06 * gripMul;

  const throttle = speed > targetSpeed * 1.04 ? -1 : 1;
  const drift = Math.abs(diff) > 0.9 && speed > 200 && driver.def.nerve > 0.7;

  // Rivals boost on straights when their lantern is charged.
  driver.charge = Math.min(100, driver.charge + 9 * dt);
  let boost = false;
  if (driver.charge > 60 && worst < 0.002 && speed > 180) {
    boost = true;
    driver.charge = Math.max(0, driver.charge - 34 * dt);
  }
  return { throttle, steer, drift, boost };
}

/** The autopilot: the same controller with a perfect driver, for screenshots and playtests. */
export function driveAutopilot(driver, car, track, dt, random) {
  return driveAI(driver, car, track, car.s, car.s, dt, random, 1);
}
