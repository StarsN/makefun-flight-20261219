[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/StarsN/makefun-flight-20261219/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/StarsN/makefun-flight-20261219/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

# Lantern Coast Rescue

A sunset seaplane flight game for the make.fun competition
[best-flight-game-20261219-1200](https://make.fun/c/best-flight-game-20261219-1200).
You fly a little coral-and-cream floatplane over a hand-drawn archipelago at
dusk: glittering sea, pine islands, patchwork fields, a harbour town switching
its lamps on, and a lighthouse sweeping its beam across the water. Pure
canvas, no libraries, no network — every pixel and every sound is generated
in code.

## Missions

Press **1**, **2** or **3** on the menu:

1. **Ring Run** — thread all 8 glowing sunset rings in order (dead-centre
   threading pays double), then land on the runway. Time, hull and fuel left
   all add to your score.
2. **Raft Rescue** — three life rafts are drifting somewhere out there,
   marked only by orange flare smoke. Pick survivors up with a slow, low pass
   (under 90 kt — throttle discipline matters), then deliver them to the
   harbour dock.
3. **Free Flight** — no clock, no orders. Explore the coast, land on the
   water wherever you like (she is a seaplane, after all).

Fuel burns faster at full throttle, hard arrivals cost hull, the wing stalls
if you get too slow, and evening gusts push the nose around. Watch the
gauges: airspeed, altimeter, artificial horizon, heading tape, fuel, hull,
throttle, plus a minimap of the whole coast.

## Controls

| Key | Action |
| --- | --- |
| W / S or ↑ / ↓ | pitch (climb / descend) |
| A / D or ← / → | bank (turn) |
| Shift / Ctrl | throttle up / down |
| Space | brake |
| Mouse | click once, then steer with the pointer |
| C | camera: chase / cockpit |
| P | pause |
| M | mute |
| R | restart mission |
| Esc | back to menu |

Take off with full throttle (Shift), then W to climb once the speed builds.
Land gently: low sink rate, wings level — on the runway, the grass, or the
sea.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Node 22+, standard library only. `?demo=1` runs an autopilot showcase that
flies the whole ring course; `?shot=cover|rings|rescue|landing` freezes
composed moments of real gameplay (used for the entry screenshots).

To build the make.fun entry dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## File map

- `game/index.html` — the page; a fullscreen canvas and nothing else.
- `game/src/main.js` — game state machine and frame loop.
- `game/src/flight-model.js` — flight physics: throttle, pitch/bank, stall,
  gusts, fuel, hull damage, water landings, autopilot.
- `game/src/terrain.js` — the archipelago heightfield, named places, ring
  course, raft spots, scenery placement.
- `game/src/scenery.js` — camera, projection, and rendering the world:
  sunset sky, islands, sea glitter, town, lighthouse, rings, rafts, runway.
- `game/src/plane-render.js` — the seaplane sprite and cockpit nose, drawn
  with canvas paths.
- `game/src/hud.js` — instrument panel, gauges, minimap, heading tape,
  banners and menu/end screens.
- `game/src/missions.js` — Ring Run, Raft Rescue and Free Flight rules and
  scoring.
- `game/src/input.js` — keyboard and mouse steering.
- `game/src/audio.js` — synthesised engine, wind, chimes and splashes
  (WebAudio, no audio files).
- `game/src/shots.js` — frozen screenshot states.
- `main.ts` — copies `game/` + `screenshots/` to the output and writes
  `dossier.json` via the vendored make.fun library.
- `serve.ts` — tiny static server for local play.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
- `screenshots/` — the four entry screenshots (first by name is the cover).
- `shots.json` — which frozen state each screenshot shows.
