# TUMBLEYARD — a physics sandbox builder

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/RacikKopi/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/RacikKopi/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Build it, then break it. Tumbleyard is an original 2D physics sandbox that runs
offline in a desktop browser from plain static files: no library, no network, no
build step. Drag beams between snap points, drop crates, steel balls and wheels, hang
ropes, pin anchors — then press **Test** and watch the physics run. Beams flush red
as their joints strain and snap under overload; dust, debris and screen shake sell
every impact.

## The three yards

- **Bridge the Gap** — span a 420 px chasm with wooden beams (snapped to cliff
  anchors and to each other), then send the little motor cart across to the green
  flag. Score rewards few parts and a fast crossing.
- **Tower Up** — stack the tallest tower on the platform, then hit **Quake** and see
  what survives. Height is measured live in metres.
- **Free Play** — an open yard with a ramp, a seesaw, a swinging wrecking ball and
  three star targets to knock down.

## Controls

| Input | Does |
| --- | --- |
| Tools 1–7 | Beam, Block, Ball, Wheel, Rope, Anchor, Erase |
| Drag (Beam/Rope) | Lay a beam / hang a rope between two points |
| Click | Drop a block, ball, wheel or anchor; erase a part |
| Space / ▶ Test it | Run the physics (unfreezes everything) / back to build |
| Q | Quake (Tower yard) |
| C | Clear your parts |
| R | Back to build (keeps your parts, frozen again) |
| B / T / F | Bridge / Tower / Free Play yard |

Going back to build never eats your work: placements are recorded and rebuilt frozen,
ready to adjust after a failed test.

## How it is built

- `game/src/physics.js` — the engine: circles and boxes, sequential impulses with
  friction, distance joints that snap under strain, verlet ropes.
- `game/src/parts.js` — part factories and the snap-point logic beams and ropes use.
- `game/src/world.js` — the three yards, the challenges, scoring, particles.
- `game/src/render.js` — canvas drawing: wood grain, crate planks, stress colours.
- `game/src/input.js`, `game/src/ui.js`, `game/src/audio.js` — pointer/keyboard,
  the DOM toolbar, procedural WebAudio effects (no audio files).
- `game/src/shots.js` — the four staged screenshot scenes (`?shot=…&seed=N`): each
  stages a real game through the same place/test calls a player makes, then runs the
  physics forward a fixed number of steps, so every screenshot is a genuine render
  of this code.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` via the vendored make.fun library.
- `serve.ts` — local static server (`node serve.ts`, http://localhost:8080).

## Run it

```sh
node serve.ts            # http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in
```

MIT licensed (see LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=pthebz3v&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
