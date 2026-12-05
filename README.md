# farlight

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/pasmaeldo/farlight/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/pasmaeldo/farlight/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**FARLIGHT — Last Survey of the Ember Star.** A real-3D space exploration game. Ember is dying: in twelve minutes its final flare sterilises the whole system. You fly the survey skiff **KESTREL**, the last ship out here, on one job — triangulate the **First Signal** (a derelict alien ring broadcasting from beyond the flare) and bank 1000 survey data at the Ark station before the light takes you.

The signature mechanic is **signal triangulation**: three anomalies (Meridian's rings, Haldane's dark side, the belt cluster) each have to be scanned from **three different angles** — bearings less than 40° apart don't count. Around that: Newtonian flight with gravity slingshots around six real-orbiting worlds, asteroid mining for fuel, rover landings on two worlds with buried beacons, docking at the Ark to bank data, refuel and repair, and a 12-minute flare clock that eats the system planet by planet. One light source (the star), procedural textures, no network, keyboard + mouse.

## Run it

```sh
cd game && python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

Controls: **W/S** thrust · **A/D** steer · **SHIFT** boost · **E** scan / mine · **F** dock / land · drag: camera. The hand-in program (`main.ts`) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=seca0d54&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
