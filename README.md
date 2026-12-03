# Velocity Circuit — Top-Down Racing

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Iyannn11/velocity-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Iyannn11/velocity-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer for make.fun's [best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000) bounty. One closed circuit you can recognise in a single screenshot — hairpin, S-curves, top straight, lakeside kink — four cars on the grid, three laps, and a HUD that always shows the lap, your position, the race time and your speed. No network, no libraries: static files and a WebAudio engine note.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. Gas with ↑ / W, brake with ↓ / S, steer with ← → / A D, restart with R, pause with P, mute with M. Click or press Space to start.

## The race

- **The circuit.** A closed Catmull-Rom spline with a hairpin, an S-curve section, a long top straight and a lakeside kink, drawn as smooth vector asphalt with edge lines, a dashed centre, red/white curbs in the corners and a checkered start/finish line. The whole loop fits on screen, with a live track map in the corner.
- **The field.** You (orange #1) against three rivals — NOVA, JADE and VIOLET — each with its own skill, racing line and pace. They brake for the corners, fight for the line and rubber-band gently so the race stays close.
- **The rules.** Three laps, checkpoints at each quarter so cutting the course never counts, off-track grass that drags you down, car-to-car bumps, a 3-2-1-GO countdown, and a results screen with your finishing position, race time and best time.
- **The feel.** Skid marks when you drift, dust when you run wide, brake lights when you lift, a speedometer with a bar that runs hot near the top, and a synthesised engine note that rises with speed — all drawn and sounded in code.

## Shots

The screenshots are real renders of the game's own code, staged deterministically:

| Shot | Scene |
| --- | --- |
| `1-start.jpg` | `?shot=start&seed=1` — the grid, cars on the line, HUD live |
| `2-play.jpg` | `?shot=play&seed=1` — mid lap 1, the pack bunched through the corners |
| `3-battle.jpg` | `?shot=battle&seed=1` — lap 2, positions settled, racing hard |
| `4-end.jpg` | `?shot=end&seed=1` — the chequered flag, results on screen |

## Files

- `main.ts` — the entry program (Node 22, stdlib only): copies `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` and writes `dossier.json`.
- `game/index.html` — the page; `game/src/` holds the game, one module per concern: `config.js` (tuning + track shape), `track.js` (spline + racing line), `world.js` (physics, AI, laps), `render.js` (all drawing), `input.js`, `audio.js` (WebAudio synth), `shots.js` (deterministic scenes), `main.js` (boot + loop).
- `vendor/makefun-game.ts` — the make.fun dossier library, byte for byte as the kit ships it.
- `screenshots/` — the four renders above.
- `serve.ts` — a tiny static server for local play-testing (development only).
