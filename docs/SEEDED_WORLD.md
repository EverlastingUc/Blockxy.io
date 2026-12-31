# Seeded world generation and block outlines

## Runtime
- The welcome screen accepts a seed of up to 128 characters or generates a random seed. A URL query parameter and the last used seed support re-entry.
- Text seeds map to a deterministic unsigned 32-bit hash. Generator version 1 uses coordinate hashing and layered interpolated noise to create heightfields, surface layers, ores and trees. Distinct seed strings can theoretically hash to the same terrain.
- Chunks remain 16 × 16 × 64, with base terrain occupying Y -32 through 63. Terrain and foliage are sampled in absolute coordinates, including negative coordinates and borders.
- Terrain extends horizontally to ±1,000,000 blocks (a deliberate practical floating-point precision boundary). The player is clamped just inside it. This is not mathematically infinite.
- Chunk data materializes nearest-first, at most four per normal frame, and distant cached chunks are evicted. An initial six-chunk budget gives a nearby preview. Meshing uses the existing worker; terrain generation runs on the main thread.
- Procedural block queries and sparse edits remain available even for nonresident chunk data. Fluids and fire simulate in materialized chunks; transient flow is not persisted. The generator does not yet create lakes, caves, structures or full biome systems.
- An eight-unit grid ray targets exactly one voxel independent of greedy mesh topology. A depth-tested edge box highlights that voxel; clicks reuse the same target and hit-face normal.

## Persistence
Version 3 uses a browser-local key per seed. It stores the generator version, seed and permanent voxel deltas, including air for mined blocks. Reverting a block to its initial generated value removes its delta. Loading or switching a seed resets transient physics, edit history and the player spawn. Old v1 and v2 snapshots remain intact; Ctrl+L imports legacy chunk snapshots into the current seed only when no v3 save exists. The stored legacy chunks are preserved, while surrounding terrain is generated, so legacy chunk borders may be abrupt. Invalid seeded saves are not overwritten automatically. Browser storage capacity, not the terrain radius, limits how many edits can be persisted.

## Validation
The regression suite tests seed reproducibility, negative coordinates, seam consistency, air edits, undo/redo, eviction, save round trips, malformed data and exact grid targeting. Run typecheck, lint, tests, build and benchmark.

The feature milestone passed **102 tests in 22 test files**, TypeScript, ESLint,
production build and the mesher benchmark. A headless Chromium production
smoke test selected a custom seed after testing random seed generation, mined
a block, saved and restored its edit, moved in the world and checked the
diagnostics with no application console errors. External Google Fonts CSS was
stubbed in the isolated environment. Software-rendered FPS is not a reliable
measure of real-device performance.

## Rendering and streaming improvements

Chunk meshes now include per-corner ambient occlusion and a local skylight and
emissive-light flood volume. Greedy merges preserve matching light and occlusion
values. Lighting currently assumes sky enters the top of each padded chunk
volume, so tall structures crossing vertical chunk boundaries can show light
leaks. A persistent world-wide light field remains future work.

The renderer prioritizes nearby chunk jobs and allows at most two in-flight
meshes. Boundary edits invalidate diagonal neighbors as well as face neighbors.
Camera collision samples a small volume around the camera arm. Fluids wake
at newly materialized horizontal chunk borders. Generation still runs on the
main thread. These changes do not establish a measured 4 GB device guarantee.
