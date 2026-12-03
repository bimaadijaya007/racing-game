[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/bimaadijaya007/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/bimaadijaya007/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Kestrel Ring — Sunset Sprint

A complete top-down circuit racer for make.fun's **"Make the best racing game"** bounty
(`best-racing-game-20261202-2000`). Original track, cars, art and sounds — nothing copied.

## The game

- **One recognisable circuit**: Kestrel Ring, a ~6,130 px closed loop in a 2400×1500
  world — a long start straight under a named gantry, an S-climb on the right, esses
  across the top, a dive through an infield hairpin, and a second hairpin on the left
  before home. A smooth camera follows your car; the live minimap always shows the
  whole circuit, so one screenshot shows both the racing and the track's full shape.
  Red/white kerbs, a dashed centre line and a checkered start/finish line throughout.
- **A circuit that feels like a place**: a grandstand full of crowd beside the start
  straight, a pit building, trackside billboards (SUNSET GP, APEX TYRES, TURBO FUEL),
  tyre stacks on the sharp corners, trees with long evening shadows, light poles
  glowing at dusk, and a warm sunset wash over everything.
- **4 cars, 3 laps**: you (blue #7 "Comet") against three rivals — Vex, Mira and Juno —
  who brake for corners, hold their own racing lines and rubber-band so the field stays
  close for the whole race. A flying lap takes ~24–26 s; a full race about 75 s.
- **Real driving feel**: accelerate/brake/reverse, steering that bites less at speed,
  a handbrake (Space) that kicks the tail out into a drift — skid marks on the road and
  smoke off the rear tyres — and grass that slows you when you run wide.
- **HUD**: lap counter (LAP 1/3) with last-lap and running lap times, speed readout
  (km/h), race timer, race position (1/4), best lap, a **live standings tower** with
  gaps to the leader, the full-circuit minimap, and a 3-2-1-GO countdown with lights.
- **Finish line that means something**: crossing it after both checkpoints banks the
  lap; after 3 laps the results screen shows the **full classification** — every car's
  time or gap — plus your total time, best lap and lap times, and saves your best race
  (locally, in the browser).
- **Sound**: synthesised with WebAudio (engine hum, countdown beeps, finish fanfare) —
  no audio files, no network requests, fully offline.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space | Handbrake drift |
| Enter / click | Start race, race again |
| P / Esc | Pause |
| R | Restart race |

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Node.js 22.18+ and a desktop browser. No build step, no dependencies.

## Layout

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output`
  (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `dossier.json` via
  `vendor/makefun-game.ts`.
- `game/index.html` — the page; `game/src/` holds one job per file:
  `config.js` (tuning), `track.js` (circuit spline + smoothed curvature),
  `car.js` (player physics + laps), `rivals.js` (AI field + standings),
  `input.js`, `audio.js` (WebAudio synth), `render.js` (camera, canvas drawing + HUD),
  `shots.js` (deterministic screenshot scenes), `main.js` (boot + loop).
- `screenshots/` — 4 real renders of the game's own code, staged by `?shot=`:
  `1-start.jpg` (grid + countdown under the gantry), `2-race.jpg` (lap 2, drifting
  through the top esses), `3-corner.jpg` (the infield hairpin, field bunched, smoke
  hanging), `4-finish.jpg` (results screen with the full classification).
  See `shots.json`.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `LICENSE` — MIT.

## Screenshots

Staged deterministically with `?shot=start|race|corner|finish&seed=1` — each scene
plays the real rules forward under an autopilot (with a scripted handbrake burst for
the drift frames), so the same seed always gives the same frame. All 1280×800 JPEGs.
