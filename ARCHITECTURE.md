# Blockxy.io — Architecture

## Runtime layers

1. **Presentation (TypeScript / Three.js):** renderer, camera, input, HUD, block interaction, and scene lifecycle.
2. **World model (Rust):** deterministic world state, coordinates, generation seeds, and simulation rules. Keep rendering types out of this layer.
3. **Voxel compute (C++ → WebAssembly):** isolated, benchmark-driven algorithms such as greedy chunk meshing. Expose a narrow C ABI; keep memory ownership explicit.
4. **Platform (JavaScript / browser APIs):** storage, workers, networking, and browser integration.

## Rules

- TypeScript owns orchestration and validates data crossing module boundaries.
- Rust and C++ modules must have explicit input/output contracts and reproducible tests.
- WebAssembly is an optimization and portability boundary, not a requirement for every feature.
- Keep a working TypeScript fallback for every performance-critical WASM operation.
- Do not couple world simulation to Three.js objects.

## Physics and geometry

The fixed-step player simulation is independent of Three.js. The presentation layer supplies input and a voxel collision query, then copies the resulting eye position into the camera. Camera effects operate on a separate render camera. The geometry builder supplies indexed quad attributes to the chunk mesher. See [the foundation checklist](docs/PHYSICS_AND_MESH.md).

## Milestones

- [x] Browser client and interactive voxel island.
- [x] Chunk storage, exposed-face meshing and chunk rendering.
- [x] Fixed-step player movement, basic voxel collision and camera effects.
- [ ] Greedy meshing, fluid flow and advanced material simulation.
- [ ] Rust world core and deterministic generation tests.
- [ ] C++ chunk meshing benchmark and WASM boundary.
- [x] Local save/load and edit history.
- [ ] Multiplayer architecture and authoritative server simulation.
