# Kestrel Ring: Sunset Sprint

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/bimaadijaya007/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/bimaadijaya007/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer built for make.fun's "Make the best racing game" bounty
([the bounty on make.fun](https://make.fun/bounty/best-racing-game-20261202-2000)).
You are blue #7 "Comet" against 3 AI rivals (Vex 12, Mira 27, Juno 44) over 3 laps
of the Kestrel Ring: a closed loop with a long start straight, an S-curve across
the top, a hairpin dip on the left and a fast sweeper. No build step, no network:
open `game/index.html` in a desktop browser and race.

## The game

- **Track**: Catmull-Rom closed loop, 624 samples, red/white curbs, dashed centre
  line, checkered start/finish line — the whole circuit in one 1280×800 frame.
- **Physics**: accel / brake / reverse, speed-sensitive steering, handbrake drift
  (Space) with skid marks, grass slows you off-track, speed streaks at full pace.
- **Rivals**: 3 AI cars that brake for corners, hold their own lines and
  rubber-band so the field stays close.
- **HUD**: lap counter (LAP 1/3), speed readout (km/h), race time, position (1/4),
  best lap, live minimap, 3-2-1-GO countdown with lights. Crossing the finish line
  after both checkpoints banks the lap; after 3 laps the results screen shows
  place, total time, best lap and lap times, and saves the best race locally.
- **Sound**: synthesised WebAudio (engine hum, beeps, fanfare) — no audio files.

## How to play

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake & reverse |
| ← → / A D | Steer |
| Space | Handbrake (drift) |
| Enter / click | Start & race again |
| P / Esc | Pause |
| R | Restart |

## Run it

```sh
node main.ts   # copies game/ + screenshots/ to $MAKEFUN_OUTPUT_DIR, writes dossier.json
```

Or just open `game/index.html` in a desktop browser.

## Layout

- `main.ts` — hand-in program (Node 22): copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/` — the game (static files, `index.html` + `src/`).
- `screenshots/` — 4 real renders of the game's own code.
- `vendor/makefun-game.ts` — make.fun kit library, copied unchanged.
