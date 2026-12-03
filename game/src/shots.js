// The screenshot scenes behind ?shot=race|start|rain|finish. Each one plays the real rules
// forward from a fresh race for a fixed number of steps, the player's cart driven by the
// autopilot, so the frame is what a real race looks like and the same seed always gives the
// same frame. The finish scene runs a whole race to its results table.
import { STEP, TRACKS } from './config.js';
import { createRace, stepRace, PHASE_DONE, createChampionship, applyChampionshipPoints } from './world.js';
import { driveAutopilot, createDriver } from './ai.js';

const RACE_SECONDS = 52;
const RAIN_SECONDS = 38;
const FINISH_LIMIT_SECONDS = 400;

/** Run the race forward with the autopilot at the wheel, until `stop` says the scene is set (or the time cap). */
function playForward(race, seconds, stop) {
  const driver = createDriver({ skill: 0.99, nerve: 1 }, race.random);
  // Skip the countdown: the scene starts with the field already racing.
  race.phase = 'racing';
  race.countdown = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    const ctl = driveAutopilot(driver, race.player.car, race.track, STEP, race.random);
    stepRace(race, ctl, STEP);
    if (race.phase === PHASE_DONE) break;
    if (stop && stop(race)) break;
  }
}

/** The cover moment: lap 2, halfway round, the field spread out around the player. */
function midRace(race) {
  return race.player.lap === 2 && race.player.car.s > race.track.length * 0.45;
}

/**
 * Set up the named scene and return the view the renderer draws: the screen, the race, a
 * championship (for the results buttons), the track selection and the best laps to show.
 */
export function stageShot(name, seed) {
  const champ = createChampionship();
  const bests = {};
  if (name === 'start') {
    const race = createRace(TRACKS[2], 'single', seed, null, 1);
    return { screen: 'race', race, champ, selTrack: 2, selDiff: 'pro', bests, countdown: true };
  }
  if (name === 'rain') {
    const race = createRace(TRACKS[1], 'single', seed, null, 1);
    playForward(race, RAIN_SECONDS, midRace);
    return { screen: 'race', race, champ, selTrack: 1, selDiff: 'pro', bests, countdown: false };
  }
  if (name === 'finish') {
    const race = createRace(TRACKS[3], 'single', seed, null, 1);
    playForward(race, FINISH_LIMIT_SECONDS);
    applyChampionshipPoints(champ, [...race.racers].sort((a, b) => (a.place || 99) - (b.place || 99)));
    return { screen: 'results', race, champ, selTrack: 3, selDiff: 'pro', bests, countdown: false };
  }
  // race: the cover — lap 2 of the night market, mid-pack, lanterns lit, speed up.
  const race = createRace(TRACKS[0], 'single', seed, null, 1);
  playForward(race, RACE_SECONDS, midRace);
  return { screen: 'race', race, champ, selTrack: 0, selDiff: 'pro', bests, countdown: false };
}
