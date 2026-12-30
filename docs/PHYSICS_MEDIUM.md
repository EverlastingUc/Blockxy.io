# Medium physics and geometry

This milestone extends the fixed 60 Hz player controller and chunk world. It implements local game-grade physics and rendering. Systems remain modular and independent of game modes.

## Checklist

| ID | Feature | Implementation and limits |
|---|---|---|
| M01 | Collision detection | Axis-aligned player/voxel overlap and Rapier body contacts |
| M02 | Collision response | Swept substeps, contact bisection and Rapier contact impulses |
| M03 | Air resistance | Horizontal player drag and a reusable quadratic drag function |
| M04 | Camera inertia | Exponential visual eye smoothing and fixed-step interpolation |
| M05 | Camera collision | Sampled third-person camera arm |
| M06 | Landing effect | Decaying camera offset and roll on landing |
| M07 | Sliding | Low-traction momentum slide (hold Q while moving) |
| M08 | Climbing | Climbing block, vertical movement with Space/Shift or forward input |
| M09 | Swimming | Fluid-aware horizontal and vertical controller |
| M10 | Diving | Hold Shift in liquid |
| M11 | Floating | Density-dependent buoyant acceleration |
| M12 | Gliding | Hold R while airborne, limited descent and wind effect |
| M13 | Slope movement | Stepped voxel terrain and generated continuous ramps |
| M14 | Step climbing | Automatic one-voxel step with overhead clearance |
| M15 | Surface traction | Ice, snow and normal surfaces change acceleration |
| M16 | Moving platforms | Kinematic deck displacement and support, plus Rapier deck collider |
| M17 | Conveyor movement | +X surface velocity from conveyor blocks |
| M18 | Water flow | Bounded source-based cellular propagation |
| M19 | Lava flow | Shorter reach and lower tick frequency than water |
| M20 | Viscosity | Different liquid drag and propagation rates |
| M21 | Buoyancy | Density and submerged fraction |
| M22 | Fluid drag | Exponential relative-velocity damping |
| M23 | Water currents | Directed velocity from neighboring fluid cells |
| M24 | Waterfalls | Downward-first flow through air |
| M25 | Fluid sources | Persistent water/lava source blocks; derived flow excluded from saved chunks |
| M26 | Fluid splash | Short-lived entry particles and spatial splash sound |
| M27 | Fluid interaction | Water solidifies adjacent lava into cobblestone and extinguishes adjacent fire |
| M28 | Fluid temperature | Water/lava temperature properties and weather temperature |
| M29 | Freezing | Exposed water sources freeze at or below 0°C near the player |
| M30 | Melting | Exposed ice melts at or above 5°C near the player |
| M31 | Rigid bodies | Rapier-based boxes and rolling balls, CCD enabled |
| M32 | Torque | Rapier torque impulse and vector cross product |
| M33 | Center of mass | Mass-weighted helper and Rapier body properties |
| M34 | Moment of inertia | Box inertia helper and Rapier mass properties |
| M35 | Object stacking | Rapier contact solver, tested with stacked boxes |
| M36 | Rolling | Sphere contacts, friction and rotation |
| M37 | Hinges | Rapier revolute joints |
| M38 | Springs | Rapier spring joints |
| M39 | Dampers | Joint damping and spring force helper |
| M40 | Levers | Revolute-joint demonstration with torque and lever force helper |
| M41 | Wind | Weather wind affects particles, gliding and rigid bodies |
| M42 | Hail | Fast ice-like visual particles |
| M43 | Storms | Dense fast precipitation, strong wind and reduced sunlight |
| M44 | Fire propagation | Budgeted spread through flammable blocks and weather extinguishing |
| M45 | Smoke | Rising drifting particles at nearest fire |
| M46 | Light propagation | Runtime Three.js lighting and tested voxel flood-light helper; no baked per-voxel light map yet |
| M47 | Reflection | Locally generated sky environment on Three.js physical materials |
| M48 | Absorption | Material opacity and light attenuation helper; no spectral optics |
| M49 | Shadows | Directional shadow map and dynamic body shadows |
| M50 | Transparency | Material layer/alpha and repeated atlas UVs |
| M51 | Sound propagation | Web Audio HRTF positional noise |
| M52 | Sound attenuation | Inverse distance model and tested equation |
| M53 | Material acoustics | Surface-specific footstep filters and splash |
| M54 | Spatial audio | Camera listener orientation and world-positioned sound sources |
| M55 | Greedy meshing | Rectangle merging of same-ID opaque/cutout faces with repeating atlas coordinates |
| M56 | Chunk meshing | Padded chunk snapshot and worker/fallback |
| M57 | Dynamic meshing | Dirty chunk rebuilds, border revision invalidation and world reload generation guard |
| M58 | Procedural meshing | Generated face geometry and block terrain |
| M59 | Collision mesh | Validated static Rapier triangle meshes for generated ramps; regular voxel terrain uses cuboids |
| M60 | Convex hull | Rapier hull construction used for dynamic boxes |

## Testing controls

These controls extend the existing sandbox temporarily, while the final interface remains deferred.

- Hold **Q** to slide, **R** to glide, and **Space / Shift** to swim up/down or climb. Conveyor blocks push toward +X.
- Place water/lava sources, climbing blocks, conveyor blocks and fire from the inventory.
- **T** cycles clear, rain, snow, hail and storm weather.
- **B** spawns a box, **Shift+B** spawns a ball, **Alt+B** spawns a spring-mounted box, and **Ctrl+B** spawns a lever demonstration.
- **P** creates a moving deck and **Shift+P** creates a walkable ramp. **X** clears the transient demonstration objects.
- **V** toggles camera view. **M** enables or disables visual camera effects.

## Performance and persistence

Rapier is lazy-loaded on the first rigid-body demonstration. The client caps demonstration rigid bodies at 12 and moving decks and ramps at four each. Terrain colliders are generated near active bodies, and dynamic objects are transient. Voxel fluids operate at a bounded update budget, are quantized by cell, and have no volume-conservation guarantee. Water and lava flow fills whole rendered blocks. Temperature is a simplified weather-driven parameter. Generated flow is rebuilt from persistent sources after loading. The saved world still uses v2 chunk storage. Fire changes are persisted, but simulation ages are transient.

Greedy meshing merges compatible faces only, retains per-block atlas repeats and leaves translucent faces individual. The shader uses an atlas gutter and nearest filtering. In a deterministic 4×3×2 solid block test, the visible quad count drops from 52 to six (88.46%). Actual CPU performance varies with chunk content and hardware. Run the benchmark for local measurements.

The medium scope covers reusable foundations and basic effects. Accurate liquid surfaces, scientific thermal/fluid solvers, baked voxel lighting, general arbitrary mesh collision integration, multiplayer authority, and final interface work are not claimed complete. The next stage is now documented in [Hard physics and geometry](PHYSICS_HARD.md). Its experimental models are isolated from the persistent voxel world.

## Validation

Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run benchmark`. Tests cover fluid spread and retraction, persistence, interaction and temperature, player movement, moving surfaces, mechanical properties, rigid contacts, joints, convex geometry, camera/audio and greedy mesh topology. Browser and device-specific gameplay/performance testing remain necessary.

The medium milestone passed 69 unit tests across 17 test files, TypeScript, ESLint and production build. A headless Chromium smoke test loaded the production client, entered pointer lock, switched camera/weather, requested the lazy Rapier chunk, spawned a box/deck/ramp, switched to Survival, and opened diagnostics without application console errors. The external Google Fonts stylesheet was stubbed in this isolated test because the execution environment could not reach it. Software-rendered FPS is not representative of player hardware.
