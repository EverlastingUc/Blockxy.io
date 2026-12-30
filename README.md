# Blockxy.io

**Blockxy.io** is a browser-based voxel building sandbox built with TypeScript and Three.js.

## Current playable build

- First-person creative voxel world with a generated starter island and trees.
- Creative flight, with a prototype Survival mode enabled using **G**.
- Twenty block types with generated 16×16 textures and six directional texture tiles per block.
- Nine-slot hotbar, number-key selection, and mouse-wheel switching.
- Block inventory opened with **E**.
- Left click breaks blocks; right click places the selected block.
- **Ctrl+S** saves and **Ctrl+L** loads the world. Saves use version 2 chunk data; older v1 local saves are migrated on load.
- **Ctrl+Z / Ctrl+Y** undo and redo single-block edits.
- **F3** toggles the performance overlay.
- **[ / ]** decreases or increases render distance (1–12 chunks).

## Voxel engine

The live scene now uses the TypeScript voxel world and chunk renderer:

- World data is stored as numeric block IDs in 16×16×64 chunks, independently of Three.js.
- Exposed-face meshing removes internal block faces and samples neighbour borders.
- A runtime texture atlas packs the existing face-specific textures.
- Chunk visuals are streamed around the player and rebuilt when active chunks become dirty.
- Meshing runs through a Web Worker when available, with a main-thread fallback.
- Chunk save v2 serializes numeric IDs and merges changed chunks; legacy v1 saves are migrated.
- The F3 overlay reports FPS, stored block count, rendered/stored chunks, and configured render distance.

The repository also contains bounded selection, fill, replace, copy, paste, and grouped undo/redo logic. Those selection operations are tested but are not yet exposed through in-game selection controls.

## Run locally

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Physics and geometry foundation

The client runs player movement at a fixed 60 Hz simulation step with bounded catch-up. Horizontal acceleration, deceleration, normalized input, gravity, terminal speed, jump buffering, coyote time and voxel collision are implemented in `src/physics/player.ts`. Creative flight bypasses collisions. Camera bob, roll and sprint FOV are visual effects and do not change collision state.

`src/physics/kinematics.ts` provides vector operations, mass and force integration, momentum, impulse, friction and energy helpers. `src/physics/environment.ts` provides basic angular, restitution and weather parameters. Rain and snow are visual particles; temperature is a configuration value. These helpers do not constitute a full rigid-body or thermal solver.

`src/geometry/mesh.ts` builds indexed quads with normals, UVs and vertex colors and computes bounds. The chunk mesher uses it to emit exposed voxel faces by render layer. Geometry coordinates are local to the chunk. Greedy meshing and advanced simulations remain future work.

See [the foundation checklist](docs/PHYSICS_AND_MESH.md) for the scope and validation details.

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse | Look around |
| Ctrl + WASD | Sprint |
| Shift / C in Survival | Crouch / crawl |
| V | Toggle first/third-person camera |
| M | Toggle reduced camera motion |
| T | Cycle clear/rain/snow weather |
| Space / Shift | Fly up / down in Creative |
| Left click | Break block |
| Right click | Place selected block |
| 1–9 | Select hotbar slot |
| Mouse wheel | Cycle hotbar slots |
| E | Open / close block inventory |
| G | Toggle Creative / Survival |
| Ctrl + S | Save world |
| Ctrl + L | Load saved world |
| Ctrl + Z | Undo last block edit |
| Ctrl + Y | Redo last block edit |
| F3 | Toggle performance overlay |
| [ / ] | Decrease / increase render distance |
| Esc | Pause / release mouse |

## Verification

GitHub Actions runs:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

A deterministic mesher benchmark is available with:

```bash
npm run benchmark
```

Automated CI checks validate the code and unit tests. Manual browser gameplay regression testing and representative in-game performance measurements are still required before calling the engine migration complete.

Recent CI runs (GitHub-hosted Ubuntu, Node.js 22) measured **0.71–1.17 ms per 16×64×16 chunk** (about **855–1,407 chunks/second**, depending on runner load). Individual runs used 428–704 samples with 1.10–1.45% relative margin of error. Treat this as a CPU microbenchmark, not a browser FPS or full-world throughput claim.

## Technology direction

- **TypeScript + Three.js:** browser client, world orchestration, rendering, input, and UI.
- **Web Workers:** background chunk meshing with a tested main-thread fallback.
- **Rust / WebAssembly:** planned for deterministic world generation and simulation after the TypeScript world API stabilizes.
- **C++ / WebAssembly:** only for performance-critical algorithms if benchmarks demonstrate a measurable benefit.

Rust, C++, and WASM are not yet integrated. Public multiplayer, cloud saves, advanced Survival mechanics, and creator publishing remain future milestones.

See [GAME_ROADMAP.md](./GAME_ROADMAP.md) for the master implementation plan.
