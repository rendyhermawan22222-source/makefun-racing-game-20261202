# makefun-racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/rendyhermawan22222-source/makefun-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/rendyhermawan22222-source/makefun-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**LANTERN RUN: Night-Market Grand Prix — 5 tracks, 3 laps, 8 carts, lantern boost, monsoon drift.** A complete original top-down racing game set in Kota Lentera, a lantern-lit night-market city. You drive Rendy's clockwork delivery cart, Lentera-7, from the back of an 8-cart grid against seven named rivals, over five street circuits in a championship, a single race, or a time trial against your own ghost.

## The racing idea at its heart

The core verb is **charge the lantern, spend the light**. Paper lanterns hang on the racing line: collect one (+25 charge), drift through a wet corner (+26/s), or slipstream a rival (+30/s) — then burn the charge with **SHIFT for a boost**. Rain is not decoration: each circuit has its own weather (dry to monsoon), and wet asphalt means less grip, more drift, and puddles that drag and shove the cart. The track you see is the whole race — one screenshot shows the circuit, all eight carts, the lap counter, the speed, the position and the finish line.

## What is in the game

- **5 circuits, 5 places**: Pasar Malam (night market, drizzle), Monsoon Pass (hairpins, monsoon), Harbour Docks (long straights, dry), Rice Terrace (S-curves, rain), Old Town (tight cobbled alleys). Each is a Catmull-Rom spline circuit with its own scenery: stalls with striped awnings, lit windows, trees, glowing lantern strings, and seeded rain puddles.
- **8 carts, 7 named rivals**: Mira, Bimo, Sari, Dedi, Laras, Agus and Nina, each with a colour, a number, a skill level and a nerve — they brake for corners, cut to the inside, make seeded mistakes, and rubber-band just enough to keep every race close.
- **3 laps, real race rules**: a 3-2-1-GO countdown, checkpoint-safe lap counting (reversing over the line does not count), sector splits, last/best lap times, live positions for all eight carts, and a finish order with gaps.
- **Championship**: 5 rounds, points 10-8-6-5-4-3-2-1, a standings table after every round and a champion at the end. Rookie / Pro / Master rival difficulty.
- **Time trial + ghost**: race alone against a translucent ghost of your best lap, saved per circuit in the browser.
- **Lantern economy**: pickups, drift charge, slipstream charge, boost with a meter; hitting a stall costs nothing but the racing line.
- **Night-market feel**: headlight cones, glowing lantern strings, rain streaks, drift smoke, and a fully synthesised WebAudio soundscape (engine, skid, chimes, countdown, fanfare) — no audio files.
- **Minimap, standings strip, speed readout, weather badge** — everything a race needs at a glance.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | Throttle / brake & reverse |
| ← → / A D | Steer |
| Space | Handbrake drift (charges the lantern on wet asphalt) |
| Shift | Lantern boost (needs 20%+ charge) |
| 1–5, Enter | Pick a circuit on the title screen, start a single race |
| P / Esc | Pause · R restart · M mute |
| Mouse | Click the circuits, modes and buttons |

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network request, everything loads from `game/`.

To hand the entry in (what the grader runs):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's vendored `buildDossier`. Screenshots are staged scenes of the real game (`?shot=race|start|rain|finish&seed=7`, see `shot.mjs`).

## Files

- `game/index.html` — the page; `game/src/` — one job per file: `config.js` (tuning, circuits, rivals), `tracks.js` (spline circuits + scenery), `physics.js` (cart driving model), `ai.js` (rival drivers + autopilot), `world.js` (race, laps, championship, lantern economy), `ghost.js` (time-trial ghost), `audio.js` (synth sounds), `input.js`, `render.js` (track, HUD, minimap, menus), `shots.js` (staged screenshot scenes), `main.js` (boot + loop + screens).
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `main.ts` — the entrypoint the grader runs.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rendy-hermawan-syah&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
