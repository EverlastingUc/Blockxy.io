# Physics and mesh foundation

## Scope

The current milestone focuses on game-grade foundations. One block equals one world unit. Player state uses eye coordinates and block coordinates refer to block centers.

| Area | Implementation | Validation |
| --- | --- | --- |
| Position, displacement, velocity, acceleration | Vector operations and semi-implicit integration | Kinematics tests |
| Mass, weight, density, momentum, impulse, energy | Physical quantity helpers and dynamic bodies | Kinematics tests |
| Gravity, terminal speed, friction, restitution | Player gravity and speed limit, reusable friction and bounce helpers | Kinematics and player tests |
| Static and kinematic bodies | Body integration contracts | Kinematics tests |
| Angular velocity and acceleration | Angular velocity integration helper | Environment tests in kinematics suite |
| Walking, sprinting, flight, jumping and falling | Fixed-step player controller | Player tests |
| Crouching and crawling | Variable eye and collider height with clearance checks | Player tests |
| Ground detection, collision, air control | Axis-separated voxel checks and bounded substeps | Player tests |
| Jump buffering and coyote time | Time-limited input and ground grace | Player controller |
| Fall damage and knockback | Landing health reduction and external velocity helper | Player impact tests; knockback helper awaits gameplay triggers |
| First and third person, yaw and pitch | Pointer lock camera and collision-shortened third-person arm | Camera helper tests |
| Camera smoothing, bob, sway, roll and FOV | Visual-only camera motion; reduced motion toggle | Camera helper tests |
| Landing effects and impact shake | Decaying visual landing offset and roll | Browser feel review pending |
| Temperature, rain and snow | Temperature parameter and visual precipitation | Weather state test |
| Vertices, edges, faces, polygon and triangle meshes | Indexed quad construction and voxel face triangles | Geometry and mesher tests |
| Normals, UVs and vertex colors | Per-face attributes and atlas mapping | Geometry and mesher tests |
| Voxel and chunk meshes | Exposed faces, layers, chunk worker and render manager | Mesher and renderer tests |
| Instancing | Repeated avatar limbs use an instanced mesh | Browser review pending |

The next implementation stage is documented in [Medium physics and geometry](PHYSICS_MEDIUM.md).

## Timing and limits

The simulation uses 1/60 second ticks and caps catch-up at five steps. Long pauses discard excess elapsed time to keep the client responsive. The player controller is local and is not yet an authoritative multiplayer simulation. Collision uses axis-aligned voxel checks. The camera arm uses sampled voxel checks. Visual weather is local to the camera and does not simulate fluid dynamics.

## Controls

Use WASD to move, Ctrl to sprint and Space to jump in Survival. Hold Shift to crouch or C to crawl. Creative uses Space and Shift for vertical flight. V switches camera perspective, M reduces camera motion and T cycles weather.

## Verification

Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. Test camera feel, pointer lock, jumping and weather in a browser before releasing. Cleanser and Consoler remain planned integrations until their available interfaces are verified.
