# Lantern Bank — bank the light or push deeper · 8 mazes, 3 tools

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Gold light motes hide in the dead ends of 8 growing mazes. Carry them to a
blue bank shrine and **BANK** them at a multiplier up to ×5 — or **PUSH
DEEPER** for one more mote while magenta wisp thieves hunt every unbanked
light you carry. A wisp touch steals the whole load and adds 5 seconds.
Exiting through the glowing EXIT door banks what you carry at face value
only (×1), so the shrine decision is the game.

- **8 mazes** (15×15 → 29×29 tiles) that get harder for stated reasons:
  bigger, shorter lantern radius, 0→3 wisp thieves, and from maze 4 an iron
  gate across the exit route with its brass key in a dead end.
- **3 tools that change the route:** break a wall (Space), chalk a route
  mark (C), flare the lantern to ink the map and freeze wisps (F).
- **The map fills as you walk** — explored corridors ink onto the minimap;
  the EXIT door glows through the dark from anywhere.
- **Timed and counted:** run timer, step counter, par time and shortest
  route shown at every maze clear; full run total after maze 8.
- Keyboard (WASD/arrows) and mouse (click a corridor to walk there),
  pause (P), restart maze (R), mute (M). All art is canvas-drawn and all
  sound is WebAudio tones made in code — no assets, no network requests.
- Shareable runs: `game/index.html?seed=42&level=3` rebuilds the same maze.

## Run it

```sh
# play: serve the game folder with any static server
python3 -m http.server 8080 --directory game
# then open http://localhost:8080

# hand in: copies game/ + screenshots/ to the output dir, writes dossier.json
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout (one job per file)

| File | Job |
| --- | --- |
| `game/index.html` | HUD bar, decision banner, map panel, tool buttons |
| `game/style.css` | Page layout and HUD styling |
| `game/game-loop.js` | Run state, input, timer, level flow |
| `game/maze-generator.js` | Carves mazes; places exit, motes, shrines, key, gate |
| `game/player-movement.js` | Walking, click-to-walk pathfinding, the 3 tools |
| `game/map-memory.js` | Explored-tile memory and the filling minimap |
| `game/risk-bank.js` | The BANK-or-PUSH-DEEPER decision and its prices |
| `game/guard-wisps.js` | Wisp thieves that hunt carried light |
| `game/render-maze.js` | Draws walls, floor, exit door, shrines, wisps, keeper |
| `game/hud.js` | Counted-run numbers and overlay cards |
| `game/audio-tones.js` | Every sound as a WebAudio oscillator tone |
| `main.ts` | Copies the entry to `/output`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The make.fun kit library, unchanged |
