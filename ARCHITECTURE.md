# Blockxy.io — Architecture

## Runtime layers

1. **Presentation (TypeScript / Three.js):** renderer, camera, input, HUD, block interaction, and scene lifecycle.
2. **World model (TypeScript):** deterministic world state, coordinates, generation seeds, and simulation rules. Keep rendering types out of this layer.
3. **Voxel compute (TypeScript / Web Workers):** background terrain generation and greedy chunk meshing with bounded work queues and main-thread fallbacks.
4. **Physics (TypeScript / Rapier):** fixed-step voxel collision and movement, with lazy-loaded packaged WebAssembly for rigid-body demonstrations.
5. **Platform (JavaScript / browser APIs / Node.js):** storage, workers, networking, local room server, and browser integration.

## Rules

- TypeScript owns orchestration and validates data crossing module boundaries.
- Keep algorithms independently testable and define explicit input/output contracts.
- Introduce custom native/WASM compute only after profiling and reproducible benchmarks justify the added complexity; retain a tested TypeScript fallback for any such optimization.
- Rapier supplies packaged WebAssembly; no separate native build is required.
- Do not couple world simulation to Three.js objects.

## Physics and geometry

The fixed-step player simulation is independent of Three.js. The presentation layer supplies input and a voxel collision query, then copies the resulting eye position into the camera. Camera effects operate on a separate render camera. The geometry builder supplies indexed quad attributes to the chunk mesher. See [the foundation checklist](docs/PHYSICS_AND_MESH.md).

## Medium runtime layers

The fluid and fire simulators react to voxel changes and update through bounded tick budgets. Derived water/lava flow is regenerated from sources rather than persisted. Dynamic rigid bodies and joints run in a separately loaded Rapier world. The chunk renderer merges compatible voxel faces and repeats atlas textures. The player and presentation systems sample these local-world systems without introducing game-mode dependencies. See [the medium checklist](docs/PHYSICS_MEDIUM.md).

## Hard runtime layers

Pure numerical models in `src/physics/hard/` and `src/geometry/advanced.ts`
remain independent of the renderer; `src/physics/hard/lab.ts` is the lazy-loaded
presentation adapter. It runs one bounded lab on the fixed clock and disposes
resources when switched or cleared. Voxel persistence is isolated from the labs.
The Web Audio listener samples movement and voxel occlusion for advanced effects.
See [the Hard checklist](docs/PHYSICS_HARD.md) for exact status.

## Seeded world runtime

`TerrainGenerator` is deterministic and independent of rendering. `SeededTerrain`
stores sparse edit overlays, including air, and supplies a chunk source to
`VoxelWorld`. `TerrainStream` materializes nearby chunks by budget and evicts
distant buffers. Worker chunk meshing consumes real voxel data and virtual
procedural border samples. `targetBlock` traverses the center-aligned voxel
grid, so the highlight and edits agree even across greedy faces.
Browser-local v3 saves are keyed by seed and contain only permanent deltas.
Legacy v1/v2 imports preserve the old source save. See [seeded worlds](docs/SEEDED_WORLD.md).

## Development and server safeguards

Cleanser runs as a pinned development-only tool with manual, read-only checks.
Consoler is pinned separately and supplies the local room’s outer per-connection
message rate guard before JSON parsing. Neither dependency enters the browser
bundle. Gameplay authority and existing command validation stay in the room.
See [development tooling](README.md#development-tooling).

## Milestones

- [x] Browser client and interactive seeded voxel terrain.
- [x] Chunk storage, exposed-face meshing and chunk rendering.
- [x] Fixed-step player movement, basic voxel collision and camera effects.
- [x] Greedy meshing, source-based fluid flow and game-grade medium movement.
- [x] Lazy-loaded Rapier rigid bodies, joints and moving platforms.
- [x] Advanced physics/geometry models and isolated interactive labs.
- [~] Advanced material simulation prototypes; full voxel lighting and destructive world integration remain planned.
- [x] TypeScript world core and deterministic generation tests.
- [x] Worker-based chunk meshing and CPU benchmarks.
- [x] Local save/load and edit history.
- [ ] Multiplayer architecture and authoritative server simulation.
