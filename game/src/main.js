// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, race, paused, results and the
// championship standings. ?shot=race|start|rain|finish (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?drive=1 plays the race with the autopilot at the wheel, for playtesting.
import { BEST_KEY, CHAMP_KEY, LAPS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createRace, stepRace, createChampionship, applyChampionshipPoints, PHASE_DONE, EVENT_LAP, EVENT_BEST_LAP, EVENT_FINISH, EVENT_PICKUP, EVENT_COUNT, EVENT_ALL_DONE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE, createInput } from './input.js';
import { createRenderer, SCREEN_TITLE, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS, SCREEN_STANDINGS } from './render.js';
import { createAudio } from './audio.js';
import { createDriver, driveAutopilot } from './ai.js';
import { loadGhost } from './ghost.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const DIFF_MUL = { rookie: 0.92, pro: 1.0, master: 1.07 };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const drive = params.get('drive') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBests() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBests(bests) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch {
    // Storage can be off: best laps then last this visit only.
  }
}

function readChamp() {
  try {
    return JSON.parse(window.localStorage.getItem(CHAMP_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function saveChamp(champ) {
  try {
    window.localStorage.setItem(CHAMP_KEY, JSON.stringify({ round: champ.round, standings: champ.standings }));
  } catch {
    // Storage can be off: the championship then lasts this visit only.
  }
}

function runShot(name) {
  const view = stageShot(name, seed);
  view.now = 12.5;
  view.hover = null;
  let painted = 0;
  function paint() {
    renderer.draw(view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let selTrack = 0;
  let selDiff = 'pro';
  let bests = readBests();
  let champ = null;
  let champTrack = 0;
  let race = createRace(TRACKS[0], 'single', 1234, null, 1);
  let accumulator = 0;
  let last = 0;
  let autopilot = null;
  let hover = null;

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    hover = renderer.toField(event.clientX - rect.left, event.clientY - rect.top);
  });

  function announce(message) {
    status.textContent = message;
  }

  /** Start a race on track `trackIdx` in `mode`; a championship starts its own table. */
  function startRace(trackIdx, mode) {
    const ghost = mode === 'timetrial' ? loadGhost(TRACKS[trackIdx].id) : null;
    const raceSeed = Math.floor(Math.random() * 4294967296);
    race = createRace(TRACKS[trackIdx], mode, raceSeed, ghost, DIFF_MUL[selDiff]);
    autopilot = drive ? createDriver({ skill: 0.99, nerve: 1 }, createRandom(raceSeed)) : null;
    screen = SCREEN_RACE;
    announce(`${TRACKS[trackIdx].name}. ${mode === 'timetrial' ? 'Time trial. Beat your ghost.' : 'Three laps. Eight carts.'} Lights out on GO.`);
  }

  function startChampionship() {
    champ = createChampionship();
    champTrack = 0;
    saveChamp(champ);
    startRace(0, 'championship');
  }

  function finishRace() {
    const p = race.player;
    const id = race.track.def.id;
    if (p.bestLap !== null && (bests[id] === undefined || p.bestLap < bests[id])) {
      bests[id] = p.bestLap;
      saveBests(bests);
    }
    if (race.mode === 'championship' && champ && !race.counted) {
      race.counted = true;
      const order = [...race.racers].sort((a, b) => (a.place || 99) - (b.place || 99));
      applyChampionshipPoints(champ, order);
      saveChamp(champ);
    }
    screen = SCREEN_RESULTS;
    const msg = race.mode === 'timetrial'
      ? `Time trial done. Best lap ${p.bestLap !== null ? p.bestLap.toFixed(3) : '—'}.`
      : p.place === 1 ? `You win at ${race.track.def.name}!` : `Finished P${p.place} at ${race.track.def.name}.`;
    announce(msg);
    audio.finish();
  }

  function handleEvents(events) {
    if (events & EVENT_COUNT) audio.beep(race.phase === 'racing');
    if (events & EVENT_PICKUP) audio.chime();
    if (events & (EVENT_LAP | EVENT_BEST_LAP)) audio.lap();
    if (events & EVENT_FINISH) audio.finish();
    if (events & EVENT_ALL_DONE) finishRace();
  }

  function buttonAt(x, y) {
    const buttons = lastButtons;
    for (const b of buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  function clickButton(id) {
    if (!id) return false;
    if (id.startsWith('track-')) {
      selTrack = Number(id.slice(6));
      race = createRace(TRACKS[selTrack], 'single', 1234, null, 1);
      return true;
    }
    if (id.startsWith('diff-')) {
      selDiff = id.slice(5);
      return true;
    }
    if (id === 'mode-champ') { startChampionship(); return true; }
    if (id === 'mode-single') { champ = null; startRace(selTrack, 'single'); return true; }
    if (id === 'mode-time') { champ = null; startRace(selTrack, 'timetrial'); return true; }
    if (id === 'resume') { screen = SCREEN_RACE; announce('Playing.'); return true; }
    if (id === 'restart') { startRace(currentTrackIndex(), race.mode); return true; }
    if (id === 'race-again') { startRace(currentTrackIndex(), race.mode); return true; }
    if (id === 'to-menu') { screen = SCREEN_TITLE; race = createRace(TRACKS[selTrack], 'single', 1234, null, 1); announce('Lantern Run. Pick a circuit.'); return true; }
    if (id === 'next-race') {
      if (champ && champ.round >= 5) { screen = SCREEN_STANDINGS; return true; }
      if (champ) {
        champTrack = champ.round;
        startRace(champTrack, 'championship');
        return true;
      }
      return true;
    }
    return false;
  }

  function currentTrackIndex() {
    const idx = TRACKS.findIndex((t) => t.id === race.track.def.id);
    return idx === -1 ? 0 : idx;
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (click && screen !== SCREEN_RACE) {
      if (clickButton(buttonAt(click.x, click.y))) return;
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        champ = null;
        startRace(selTrack, 'single');
      }
    } else if (screen === SCREEN_RACE) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        startRace(currentTrackIndex(), race.mode);
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_RACE;
        announce('Playing.');
      } else if (actions & ACTION_RESTART) {
        startRace(currentTrackIndex(), race.mode);
      } else if (actions & ACTION_CONFIRM && click) {
        clickButton(buttonAt(click.x, click.y));
      }
    } else if (screen === SCREEN_RESULTS || screen === SCREEN_STANDINGS) {
      if (actions & ACTION_CONFIRM && click) clickButton(buttonAt(click.x, click.y));
      else if (actions & ACTION_RESTART) startRace(currentTrackIndex(), race.mode);
    }
  }

  function handleKeys() {
    // Number keys 1-5 pick a circuit on the title screen.
    window.addEventListener('keydown', (event) => {
      if (screen !== SCREEN_TITLE) return;
      const n = Number.parseInt(event.code.replace('Digit', ''), 10);
      if (Number.isInteger(n) && n >= 1 && n <= TRACKS.length) {
        selTrack = n - 1;
        race = createRace(TRACKS[selTrack], 'single', 1234, null, 1);
      }
    });
  }

  let lastButtons = [];
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000;
    if (last === 0) last = now;
    accumulator += Math.min(now - last, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_RACE) {
      while (accumulator >= STEP) {
        const ctl = autopilot
          ? driveAutopilot(autopilot, race.player.car, race.track, STEP, race.random)
          : input.control();
        if (race.phase === 'countdown' || race.phase === 'racing') {
          const events = stepRace(race, ctl, STEP);
          handleEvents(events);
        }
        accumulator -= STEP;
      }
      const p = race.player;
      audio.engine(p.car.speed, p.car.drifting || p.car.offTrack, race.phase === 'racing');
    } else {
      accumulator = 0;
      audio.engine(0, false, false);
    }
    const view = {
      screen, race, champ, selTrack, selDiff, bests, now, hover,
    };
    renderer.draw(view);
    lastButtons = view._buttons;
    // A playtest hook: the race's live state, for the autopilot check and the screenshots.
    window.__race = {
      screen, phase: race.phase, lap: race.player.lap, place: race.player.place,
      speed: Math.round(Math.abs(race.player.car.speed) * 0.9),
      raceTime: race.raceTime, finished: race.player.finished,
      charge: Math.round(race.player.charge), bestLap: race.player.bestLap,
    };
  }

  // Leaving the tab pauses a running race rather than letting the field drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  handleKeys();
  audio.unlock();
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  // Playtest mode: start racing at once, the autopilot at the wheel.
  if (drive) {
    const t = Number.parseInt(params.get('track') ?? '0', 10);
    startRace(Number.isInteger(t) && t >= 0 && t < TRACKS.length ? t : 0, params.get('mode') || 'single');
  }
  announce('Lantern Run. Pick a circuit, then a mode.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
