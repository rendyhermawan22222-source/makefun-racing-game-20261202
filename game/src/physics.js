// One cart's driving model, shared by the player and the seven rivals: throttle and brake
// along the heading, speed-sensitive steering, a velocity split into forward and sideways
// parts so a drift is a real slide (the handbrake drops the grip and the cart steps out),
// and the track itself as a limit — off the asphalt the cart drags, in a puddle it drags
// more and wobbles. Pure numbers in, numbers out; no drawing, no browser.
import { CAR } from './config.js';
import { nearestSample } from './tracks.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A fresh cart body: position, heading, velocity, and where it sits on the circuit. */
export function createCar(x, y, angle) {
  return {
    x, y, angle, vx: 0, vy: 0,
    sample: 0, s: 0, offTrack: false, inPuddle: false, drifting: false,
    speed: 0,
  };
}

/**
 * One fixed step. `ctl` is { throttle -1..1, steer -1..1, drift, boost }: throttle is
 * up/down (brake, then reverse), steer is left/right, drift is the handbrake, boost is the
 * lantern. `env` is { gripMul, random } — rain scales the grip, the seeded random wobbles
 * a cart in a puddle. The cart's `sample` is its last known centreline sample; the search
 * window around it is small because a cart moves a few units a step.
 */
export function stepCar(car, ctl, track, dt, env) {
  const half = track.width / 2;
  let hx = Math.cos(car.angle);
  let hy = Math.sin(car.angle);
  let fwd = car.vx * hx + car.vy * hy;
  let latX = car.vx - fwd * hx;
  let latY = car.vy - fwd * hy;

  // Throttle, brake, reverse.
  if (ctl.throttle > 0) fwd += CAR.accel * ctl.throttle * dt;
  else if (ctl.throttle < 0) {
    if (fwd > 10) fwd += CAR.brake * ctl.throttle * dt;
    else fwd += CAR.accel * 0.6 * ctl.throttle * dt;
  }
  const top = CAR.topSpeed * (ctl.boost ? 1.38 : 1) * (car.offTrack ? CAR.offTrackTop : 1);
  if (fwd > top) fwd = Math.max(top, fwd - CAR.brake * 2 * dt);
  if (fwd < -CAR.reverseMax) fwd = -CAR.reverseMax;

  // Drag: rolling, plus the handbrake's scrub, the off-track drag, a puddle's drag.
  let drag = 0.22;
  if (ctl.drift) drag += CAR.driftDrag;
  if (car.offTrack) drag += CAR.offTrackDrag;
  if (car.inPuddle) drag += 1.1;
  fwd -= fwd * drag * dt;

  // Steering: no turn at a standstill, full lock at speed, a drift turns harder.
  const spdF = clamp(Math.abs(fwd) / 140, 0, 1) * (fwd >= 0 ? 1 : -1);
  const rate = CAR.turnRate * (ctl.drift ? 1.4 : 1);
  car.angle += ctl.steer * rate * spdF * dt;
  hx = Math.cos(car.angle);
  hy = Math.sin(car.angle);

  // Sideways slide dies at the grip rate; a drift lets it live.
  const grip = (ctl.drift ? CAR.driftGrip : CAR.grip) * env.gripMul * (car.offTrack ? 0.7 : 1);
  const decay = Math.exp(-grip * dt);
  latX *= decay;
  latY *= decay;
  // A puddle shoves the cart sideways a little, seeded so a replay matches.
  if (car.inPuddle && env.random) {
    latX += (env.random() - 0.5) * 26 * dt;
    latY += (env.random() - 0.5) * 26 * dt;
  }

  car.vx = hx * fwd + latX;
  car.vy = hy * fwd + latY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  car.drifting = ctl.drift && Math.abs(fwd) > 60;

  // Where the cart sits on the circuit now.
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  car.s = track.ss[car.sample];
  const dx = car.x - track.xs[car.sample];
  const dy = car.y - track.ys[car.sample];
  car.offTrack = Math.hypot(dx, dy) > half;
  car.inPuddle = false;
  const puddles = track.scenery.puddles;
  for (let i = 0; i < puddles.length; i += 1) {
    const p = puddles[i];
    const px = car.x - p.x;
    const py = car.y - p.y;
    const ca = Math.cos(-p.a);
    const sa = Math.sin(-p.a);
    const lx = px * ca - py * sa;
    const ly = px * sa + py * ca;
    if ((lx * lx) / (p.rx * p.rx) + (ly * ly) / (p.ry * p.ry) < 1) {
      car.inPuddle = true;
      break;
    }
  }
  return car;
}

/** Resolve a bump between two carts: push them apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR.radius * 2;
  if (d >= min || d === 0) return 0;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.55;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
    return -rel;
  }
  return 0;
}
