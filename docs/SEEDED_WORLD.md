# Seeded world generation and block outlines

## Runtime
- The welcome screen accepts a seed of up to 128 characters or generates a random seed. A URL query parameter and the last used seed support re-entry.
- Text seeds map to a deterministic unsigned 32-bit hash. Generator version 1 uses coordinate hashing and layered interpolated noise to create heightfields, surface layers, ores and trees. Distinct seed strings can theoretically hash to the same terrain.
- Chunks remain 16 × 16 × 64, with base terrain occupying Y -32 through 63. Terrain and foliage are sampled in absolute coordinates, including negative coordinates and borders.
- Terrain extends horizontally to ±1,000,000 blocks (a deliberate practical floating-point precision boundary). The player is clamped just inside it. This is not mathematically infinite.
- New worlds use generator v2 with regional terrain, caves and surface water. Saved v1 generators retain their existing sampling rules.
- Terrain generation queues up to three worker jobs with a synchronous fallback. Distant voxel buffers can be evicted independently of permanent edits. Each dense chunk uses 16 KiB for block IDs.
- Procedural block queries remain available outside resident chunks. Fluid simulation is limited to the player vicinity. Flow levels affect surface geometry and transient flow resets on reload.
- An eight-unit grid ray targets exactly one voxel independent of greedy mesh topology. A depth-tested edge box highlights that voxel; clicks reuse the same target and hit-face normal.

## Persistence
Version 3 uses a browser-local key per seed. It stores the generator version, seed and permanent voxel deltas, including air for mined blocks. Reverting a block to its initial generated value removes its delta. Loading or switching a seed resets transient physics, edit history and the player spawn. Old v1 and v2 snapshots remain intact; Ctrl+L imports legacy chunk snapshots into the current seed only when no v3 save exists. The stored legacy chunks are preserved, while surrounding terrain is generated, so legacy chunk borders may be abrupt. Invalid seeded saves are not overwritten automatically. Browser storage capacity, not the terrain radius, limits how many edits can be persisted.

## Validation
The regression suite tests seed reproducibility, negative coordinates, seam consistency, air edits, undo/redo, eviction, save round trips, malformed data and exact grid targeting. Run typecheck, lint, tests, build and benchmark.

The traversal regression moves through 128 distant positions and checks resident
chunk counts. It does not measure total process memory. For the 4 GB target,
profile extended travel, repeated edits and return visits on physical devices.
Record frame-time percentiles, total memory and mesh queue depth after warmup.

## Rendering and streaming improvements

Resident lighting propagates across chunk boundaries and tracks roof heights.
Light changes can still require a new flood across loaded data. Near meshes
include corner occlusion. Far geometry reduces shading detail. The renderer
caps concurrent mesh jobs at two and prioritizes nearby work. Quality adapts
to frame times and estimated mesh bytes. The 96 MiB threshold is a tuning
signal, not a hard cap on memory.

The optional runtime save section stores item stacks, drops, conveyor state
and time. Snapshots serialize the full sparse edit list. Incremental writes,
automatic recovery of the previous revision and cloud storage remain open.
