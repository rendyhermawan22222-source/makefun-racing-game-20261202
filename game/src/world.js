// The race itself: the countdown, the laps, the positions, the lantern economy, the
// championship points and the time-trial ghost — everything the renderer shows and the
// physics does not own. step() advances one fixed step and returns what happened as bit
// flags, so the caller can beep, chime and announce without the world knowing about sound.
import { LAPS, LANTERN, POINTS, RAIN, RACERS, RIVALS, PLAYER } from './config.js';
import { buildTrack, gridSlots } from './tracks.js';
import { createCar, stepCar, collideCars } from './physics.js';
import { createDriver, driveAI } from './ai.js';
import { createGhost, recordGhost, saveGhost } from './ghost.js';

export const EVENT_LAP = 1;
export const EVENT_BEST_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_PICKUP = 8;
export const EVENT_COUNT = 16;
export const EVENT_ALL_DONE = 32;
export const EVENT_SECTOR = 64;

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_DONE = 'done';

/** Championship points for a finishing order (best first). */
export function pointsFor(place) {
  return POINTS[place - 1] ?? 0;
}

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

export { fmtTime };

/** A fresh championship: five rounds, points per driver, the standings table. */
export function createChampionship() {
  const standings = [{ name: PLAYER.name, color: PLAYER.color, points: 0, isPlayer: true }];
  for (const r of RIVALS) standings.push({ name: r.name, color: r.color, points: 0, isPlayer: false });
  return { round: 0, standings, results: [] };
}

export function applyChampionshipPoints(champ, order) {
  for (let i = 0; i < order.length; i += 1) {
    const row = champ.standings.find((s) => s.name === order[i].name);
    if (row) row.points += pointsFor(i + 1);
  }
  champ.results.push(order.map((r) => ({ name: r.name, place: r.place, time: r.finishTime })));
  champ.round += 1;
}

/**
 * A race on `trackDef`: `mode` is 'championship', 'single' or 'timetrial'; `seed` drives the
 * rivals' mistakes and the puddle wobble. In a time trial the player races alone, against
 * the ghost of their best lap when there is one.
 */
export function createRace(trackDef, mode, seed, ghost, diffMul = 1) {
  const track = buildTrack(trackDef);
  const slots = gridSlots(track);
  const random = (() => {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
  const racers = [];
  const mkRacer = (name, color, number, isPlayer, slot, driverDef) => {
    const car = createCar(slot.x, slot.y, slot.angle);
    // Place the sample at the grid slot: the nearest centreline sample to it.
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < track.count; i += 1) {
      const dx = track.xs[i] - slot.x;
      const dy = track.ys[i] - slot.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    car.sample = best;
    car.s = track.ss[best];
    return {
      name, color, number, isPlayer, car,
      driver: driverDef ? createDriver(driverDef, random) : null,
      lap: 0, started: false, progress: car.s - track.length,
      finished: false, finishTime: null, place: null,
      lapStart: 0, lastLap: null, bestLap: null, lapHistory: [],
      sector: 0, sectorStart: 0, sectorTimes: [],
      charge: 30, boosting: false,
      prevS: car.s,
    };
  };
  // The player starts last (P8) so every race is an overtaking story.
  const order = [];
  for (let i = 0; i < RACERS; i += 1) order.push(i);
  if (mode === 'timetrial') {
    racers.push(mkRacer(PLAYER.name, PLAYER.color, PLAYER.number, true, slots[7], null));
  } else {
    for (let i = 0; i < RIVALS.length; i += 1) {
      const def = { ...RIVALS[i], skill: Math.min(1.02, RIVALS[i].skill * diffMul) };
      racers.push(mkRacer(RIVALS[i].name, RIVALS[i].color, RIVALS[i].number, false, slots[i], def));
    }
    racers.push(mkRacer(PLAYER.name, PLAYER.color, PLAYER.number, true, slots[7], null));
  }
  return {
    track, mode, seed, random,
    racers, player: racers.find((r) => r.isPlayer),
    phase: PHASE_COUNTDOWN,
    countdown: 3.0,
    countTick: 4,
    raceTime: 0,
    doneTimer: 0,
    ghost: ghost ?? null,
    ghostLive: ghost ? createGhost() : null,
    ghostTime: 0,
    messages: [],
    rain: RAIN[trackDef.rain],
  };
}

function addMessage(race, text, secs) {
  race.messages.push({ text, until: race.raceTime + secs });
  if (race.messages.length > 4) race.messages.shift();
}

function orderRacers(race) {
  const rs = [...race.racers];
  rs.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    return b.progress - a.progress;
  });
  for (let i = 0; i < rs.length; i += 1) rs[i].place = i + 1;
  return rs;
}

function crossLine(racer, track, raceTime) {
  const L = track.length;
  const prev = racer.prevS;
  const now = racer.car.s;
  if (prev > L * 0.75 && now < L * 0.25) return 1; // forward across the line
  if (prev < L * 0.25 && now > L * 0.75) return -1; // reversed back over it
  return 0;
}

function completeLap(racer, race, raceTime) {
  const lapTime = raceTime - racer.lapStart;
  racer.lastLap = lapTime;
  racer.lapHistory.push({ lap: racer.lap, time: lapTime, sectors: racer.sectorTimes });
  racer.sectorTimes = [];
  racer.sector = 0;
  racer.sectorStart = raceTime;
  let events = EVENT_LAP;
  if (racer.bestLap === null || lapTime < racer.bestLap) {
    racer.bestLap = lapTime;
    events |= EVENT_BEST_LAP;
    if (racer.isPlayer) {
      addMessage(race, `BEST LAP ${fmtTime(lapTime)}`, 2.5);
      if (race.mode === 'timetrial' && race.ghostLive && race.ghostLive.samples.length > 10) {
        saveGhost(race.track.def.id, lapTime, race.ghostLive.samples);
        race.ghost = { trackId: race.track.def.id, lapTime, samples: race.ghostLive.samples };
      }
    }
  }
  if (racer.lap >= LAPS) {
    racer.finished = true;
    racer.finishTime = raceTime;
    events |= EVENT_FINISH;
    if (racer.isPlayer) addMessage(race, 'FINISH!', 3);
  } else {
    racer.lap += 1;
    racer.lapStart = raceTime;
    if (racer.isPlayer) {
      addMessage(race, racer.lap === LAPS ? 'FINAL LAP' : `LAP ${racer.lap}/${LAPS}`, 2.2);
    }
  }
  return events;
}

/**
 * One fixed step of the race. `input` is the player's control ({throttle, steer, drift,
 * boost}); the rivals drive themselves. Returns EVENT_* flags for the caller.
 */
export function stepRace(race, input, dt) {
  let events = 0;
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    const tick = Math.ceil(race.countdown);
    if (tick !== race.countTick && tick >= 0) {
      race.countTick = tick;
      events |= EVENT_COUNT;
    }
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.countdown = 0;
      events |= EVENT_COUNT;
      for (const r of race.racers) {
        r.lapStart = 0;
        r.sectorStart = 0;
      }
      addMessage(race, 'GO!', 1.2);
    }
    return events;
  }
  if (race.phase === PHASE_DONE) return events;

  race.raceTime += dt;
  const track = race.track;
  const gripMul = race.rain.grip;

  for (const racer of race.racers) {
    const car = racer.car;
    racer.prevS = car.s;
    let ctl;
    if (racer.isPlayer) {
      ctl = input;
    } else {
      ctl = driveAI(racer.driver, car, track, race.player.progress, racer.progress, dt, race.random, gripMul);
    }
    // The lantern economy: boost spends charge, drifting and drafting earn it back.
    let boosting = false;
    if (racer.isPlayer) {
      if (ctl.boost && racer.charge >= LANTERN.boostMin) boosting = true;
      if (boosting) {
        racer.charge = Math.max(0, racer.charge - LANTERN.boostDrain * dt);
        if (racer.charge <= 0) boosting = false;
      }
      if (car.drifting && Math.abs(car.speed) > 60) {
        racer.charge = Math.min(100, racer.charge + LANTERN.driftPerSec * dt);
      }
      // Slipstream: a cart close ahead, in line, charges the lantern.
      for (const other of race.racers) {
        if (other === racer) continue;
        const dx = other.car.x - car.x;
        const dy = other.car.y - car.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 70 && dist > 4) {
          const along = (dx * Math.cos(car.angle) + dy * Math.sin(car.angle)) / dist;
          if (along > 0.85) {
            racer.charge = Math.min(100, racer.charge + LANTERN.draftPerSec * dt);
            break;
          }
        }
      }
    } else if (ctl.boost) {
      boosting = true;
    }
    racer.boosting = boosting;
    stepCar(car, { throttle: ctl.throttle, steer: ctl.steer, drift: ctl.drift, boost: boosting }, track, dt, { gripMul, random: race.random });

    // Lantern pickups on the racing line (player only; rivals drive past them).
    if (racer.isPlayer) {
      for (const p of track.pickups) {
        if (p.taken) {
          p.timer -= dt;
          if (p.timer <= 0) p.taken = false;
          continue;
        }
        const dx = car.x - p.x;
        const dy = car.y - p.y;
        if (dx * dx + dy * dy < 28 * 28) {
          p.taken = true;
          p.timer = LANTERN.respawnSec;
          racer.charge = Math.min(100, racer.charge + LANTERN.pickup);
          events |= EVENT_PICKUP;
        }
      }
    }

    // Sectors: a third and two thirds of the lap.
    if (racer.started && !racer.finished) {
      const frac = car.s / track.length;
      const want = frac < 1 / 3 ? 0 : frac < 2 / 3 ? 1 : 2;
      if (want > racer.sector) {
        racer.sectorTimes.push(race.raceTime - racer.sectorStart);
        racer.sectorStart = race.raceTime;
        racer.sector = want;
        if (racer.isPlayer) events |= EVENT_SECTOR;
      }
    }

    // The start/finish line.
    const cross = crossLine(racer, track, race.raceTime);
    if (cross === 1 && !racer.finished) {
      if (!racer.started) {
        racer.started = true;
        racer.lap = 1;
        racer.lapStart = race.raceTime;
        racer.sectorStart = race.raceTime;
        if (racer.isPlayer) addMessage(race, 'LAP 1/3', 1.5);
      } else {
        events |= completeLap(racer, race, race.raceTime);
      }
    } else if (cross === -1 && racer.started && racer.lap > 1 && !racer.finished) {
      racer.lap -= 1;
      racer.lapStart = race.raceTime;
    }

    // Progress for the standings: laps plus distance, or behind the line before the start.
    if (racer.finished) racer.progress = LAPS * track.length + Math.max(0, 100000 - racer.finishTime);
    else if (!racer.started) racer.progress = car.s - track.length;
    else racer.progress = (racer.lap - 1) * track.length + car.s;

    // Time-trial ghost: record the player's current lap.
    if (race.mode === 'timetrial' && racer.isPlayer && racer.started && !racer.finished) {
      if (race.ghostLive) recordGhost(race.ghostLive, race.raceTime - racer.lapStart, car.x, car.y, car.angle);
    }
  }

  // Cart-to-cart bumps, every pair once.
  for (let i = 0; i < race.racers.length; i += 1) {
    for (let j = i + 1; j < race.racers.length; j += 1) {
      collideCars(race.racers[i].car, race.racers[j].car);
    }
  }

  orderRacers(race);

  // The race ends when the player finishes and the field follows, or the clock runs out.
  if (race.player.finished) {
    race.doneTimer += dt;
    const allIn = race.racers.every((r) => r.finished);
    if (allIn || race.doneTimer > 25) {
      for (const r of race.racers) {
        if (!r.finished) {
          r.finished = true;
          r.finishTime = race.raceTime;
        }
      }
      orderRacers(race);
      race.phase = PHASE_DONE;
      events |= EVENT_ALL_DONE;
    }
  }
  return events;
}

/** Reset the lantern pickups (a new race starts with all of them lit). */
export function resetPickups(track) {
  for (const p of track.pickups) {
    p.taken = false;
    p.timer = 0;
  }
}
