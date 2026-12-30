# Hard physics and advanced geometry

The Hard milestone adds bounded game-grade models and six interactive, transient
physics labs to the existing sandbox. All 60 roadmap entries have an initial
implementation at the level described below, **not** a production-grade
scientific solution or a claim of full persistent-world integration.

Status: **Runtime** = used by existing gameplay; **Lab** = interactive local
demonstration; **Model** = reusable, tested calculation, not yet a complete
gameplay mechanic. Some lab models are deliberately approximate.

## Physics checklist

| ID | System | Status and implementation |
|---|---|---|
| H01 | Fluid pressure | Lab: hydrostatic pressure from column depth |
| H02 | Fluid displacement | Lab: movable volume displaces water via surface head |
| H03 | Fluid conservation | Lab: simultaneous bounded mass transfers, explicit evaporation accounting |
| H04 | Surface waves | Lab: inertial inter-column flow with restoring head gradient |
| H05 | Surface tension | Lab: discrete curvature-gradient smoothing term; no droplets |
| H06 | Evaporation | Lab: configured surface loss, tracked in the volume ledger |
| H07 | Non-Newtonian fluids | Lab: shear-dependent apparent viscosity |
| H08 | Turbulence | Lab: deterministic fluctuating flow forcing, not resolved turbulence |
| H09 | Pulleys | Lab/model: ideal mechanical advantage and rope-travel relation; animated fixed pulley |
| H10 | Gears | Lab: extruded tooth geometry and tooth-ratio counterrotation; no tooth contact solver |
| H11 | Ropes | Lab: weighted Verlet particles and distance constraints |
| H12 | Structural integrity | Lab/model: support graph and routed load capacity |
| H13 | Stress and strain | Lab/model: stress/strain relations and bond strain diagnostic; strain participates in constraint failure |
| H14 | Structural collapse | Lab: removable overloaded supports with cascading failure model |
| H15 | Soft body dynamics | Lab: deformable braced particle cage |
| H16 | Cloth simulation | Lab: pinned cloth lattice, wind and floor constraint; no self collision |
| H17 | Elasticity | Lab: bond-distance restoring constraint |
| H18 | Plasticity | Lab: permanent rest-length changes beyond strain yield |
| H19 | Material fracture | Lab: bonds fail beyond break strain |
| H20 | Ragdoll physics | Lab: articulated particle mannequin with distance constraints; not a full anatomical joint solver |
| H21 | Lightning | Lab: seeded lightning path and short visual/sound effect |
| H22 | Heat transfer | Lab: thermal cells with heat capacity and energy exchange |
| H23 | Conduction | Lab: pairwise energy transfer with equilibrium cap |
| H24 | Convection | Lab: additional convective exchange coefficient; no air circulation layer |
| H25 | Thermal radiation | Lab: Stefan–Boltzmann cooling/heating with ambient cap |
| H26 | Combustion | Lab: fuel/oxygen/ignition-dependent heat release; existing voxel fire remains separate |
| H27 | Atmospheric pressure | Lab/model: exponential atmosphere |
| H28 | Erosion | Lab: water-driven sediment transport |
| H29 | Avalanches | Lab: repose threshold and downhill mass transfer |
| H30 | Landslides | Lab: same heightfield transport model, tunable repose/rate and wetness |
| H31 | Earthquakes | Lab: decaying seismic displacement, not tectonic simulation |
| H32 | Explosion physics | Lab/model: bounded radial blast impulse; local terrain displacement only |
| H33 | Refraction | Lab: Snell ray and total internal reflection calculation |
| H34 | Scattering | Lab: attenuation and wavelength-dependent scattering coefficient |
| H35 | Global illumination | Lab/model: sampled indirect-light approximation, **no scene-wide bounced-light solver** |
| H36 | Atmospheric scattering | Lab/model: Rayleigh wavelength approximation, not a sky renderer |
| H37 | Volumetric lighting | Lab: layered translucent beam, not volume ray marching |
| H38 | Doppler effect | Runtime: source/listener relative velocity adjusts effect playback rate |
| H39 | Echo | Runtime: bounded acoustic delay and wet gain |
| H40 | Reverberation | Runtime: short procedural convolution tail based on an example room |
| H41 | Sound occlusion | Runtime: sampled voxel-obstruction filter and attenuation |
| H42 | Underwater acoustics | Runtime: submerged listener changes filter, sound speed and echo |
| H43 | Resonance | Lab/model: damped frequency response drives light effect; no resonant object audio model |
| H44 | Aerodynamics | Lab/model: aerodynamic force equation; existing movement remains independent |
| H45 | Lift | Lab/model: wing display uses lift coefficient and dynamic pressure |
| H46 | Electromagnetism | Lab/model: Lorentz force on example charged particle |
| H47 | Electrical circuits | Lab: series resistance, current and power with on/off switch |
| H48 | Joule heating | Lab/model: resistor power/current heats a local thermal cell; lamp emissivity visualizes dissipation, no wire-heat network |
| H49 | Orbital mechanics | Lab: softened kick-drift-kick orbital integration |
| H50 | Variable gravity | Lab: field query depends on position and source masses |
| H51 | N-body gravity | Lab: simultaneous softened pair interactions, up to 128 bodies |
| H52 | Tidal forces | Lab/model: difference of gravitational accelerations shown as a local vector |
| H53 | Relativistic mechanics | Lab/model: special-relativistic momentum diagnostic and guarded Lorentz factor |
| H54 | Time dilation | Lab/model: proper-time clock at configured sub-light speed |
| H55 | Gravitational lensing | Lab/model: weak-field light-deflection approximation |

## Mesh checklist

| ID | System | Status and implementation |
|---|---|---|
| H56 | Mesh simplification | Lab: vertex clustering, degenerate/duplicate triangle removal; untextured surfaces only |
| H57 | Level of detail | Lab: three simplified levels, distance thresholds and hysteresis; chunk LOD remains pending |
| H58 | Skeletal mesh | Lab: Three.js two-bone SkinnedMesh, normalized blend weights and real skeletal deformation |
| H59 | Mesh deformation | Lab: CPU vertex deformation and recomputed normals |
| H60 | Mesh fracturing | Lab: nearest-seed face fragments with local indices; open surface shards, no interior caps |

## Controls and lifecycle

- **H** spawns/cycles one lab at a time, in front of the player: fluid tank,
  constraints/structures, thermal/terrain, optics/acoustics, gravity/fields,
  and advanced geometry.
- **J** interacts with the active lab (displacement, stress/collapse, disturbance,
  acoustic pulse, circuit switch, or fracture). **F3** displays live diagnostics.
- **X** clears transient physics objects, including the current lab. Loading a
  saved world also clears them. Labs run on the fixed simulation clock while
  playing, are lazy-loaded, dispose their Three.js resources when removed, and
  never edit or become part of the saved voxel world.

## Boundaries and future integration

The shallow-column solver is a closed, finite demonstration grid, not the
existing world water/lava source-flow solver. The environmental models operate
on a local heightfield and thermal cells rather than destructively altering
saved terrain. The structural graph routes loads along a single support path;
real structures require distributed forces and more sophisticated contacts.
Field models use game-scaled parameters and bounded timesteps. They do not
simulate relativistic gravity or general electromagnetic fields. Existing voxel
mesh textures and greedy meshing remain unchanged.

Full-world structural destruction, conserved liquid surfaces, real-time global
illumination, dynamic atmospheric simulation, full-body inverse kinematics,
watertight fracture with volumetric collision, voxel circuit networks and
multiplayer authority are future integration or fidelity work. No new game
modes, account/database backend or final interface is introduced here.

## Verification

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and
`npm run benchmark`. Hard tests cover mass and heat conservation, non-negative
depths, stress and fracture, cascading collapse, sediment conservation,
refraction, acoustics, circuit power, orbital symmetry, relativistic bounds,
mesh topology and skinning weights.

The Hard milestone passed **94 tests across 20 test files**, including six
lab lifecycle tests, TypeScript, ESLint, production build and the mesher
benchmark. A headless Chromium smoke test of the production build entered
pointer lock, cycled all six experiments, interacted with each using J,
checked finite diagnostics, cleared the lab with X and switched to Survival,
with no application console errors. Google Fonts CSS was stubbed because the
isolated runner cannot access that external resource. Hardware-specific
performance and audio quality require player testing. The Hard lab chunk is
lazy-loaded (about 8 kB gzip in the tested production build); existing Three.js
and Rapier large-chunk build warnings remain.
