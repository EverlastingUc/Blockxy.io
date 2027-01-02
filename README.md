# Blockxy.io

**Blockxy.io** is a browser-based voxel building sandbox built with TypeScript and Three.js.

## Current playable build

- First-person creative voxel world with deterministic, streamed terrain, hills, trees and ores.
- Creative flight, with a prototype Survival mode enabled using **G**.
- Twenty original block types plus lava, climbing, conveyor and fire blocks, with generated 16×16 textures and six directional texture tiles per material.
- Nine-slot hotbar, number-key selection, and mouse-wheel switching.
- Block inventory opened with **E**.
- The crosshair outlines exactly the targeted voxel within eight blocks. Left click breaks it; right click places the selected block on the hit face.
- **Ctrl+S** saves and **Ctrl+L** loads the world. Saves use version 3 seed + sparse edits; legacy v1/v2 saves can be imported on explicit load.
- **Ctrl+Z / Ctrl+Y** undo and redo single-block edits.
- **F3** toggles the performance overlay.
- **[ / ]** decreases or increases render distance (1–12 chunks).

## Voxel engine

The live scene now uses the TypeScript voxel world and chunk renderer:

- World data is stored as numeric block IDs in 16×16×64 chunks, independently of Three.js.
- Greedy chunk meshing removes internal block faces and merges matching opaque/cutout rectangles, with repeating atlas textures and neighbour borders.
- Local voxel lighting and per-corner ambient occlusion are included in chunk meshes. Nearby mesh jobs are prioritized with a two-job in-flight limit.
- A runtime texture atlas packs the existing face-specific textures.
- Chunk visuals are streamed around the player and rebuilt when active chunks become dirty.
- Meshing runs through a Web Worker when available, with a main-thread fallback.
- Seeded save v3 stores only deviations from generated terrain, including mined air. Distant chunk buffers are released without deleting edits.
- The F3 overlay reports FPS, stored block count, rendered/stored chunks, render distance, seed and edit count.

The repository also contains bounded selection, fill, replace, copy, paste, and grouped undo/redo logic. Those selection operations are tested but are not yet exposed through in-game selection controls.

## Seeded worlds and block targeting

Enter a text or numeric seed on the welcome screen, or press **Random** to
generate a new seed. The current seed is also shareable via `?seed=YOUR-SEED`
and has its own browser-local save. Identical seeds and generator versions
produce identical terrain, including negative coordinates and chunk borders.

The procedural terrain streams outward as the player travels, with nearest
chunks generated first and a bounded generation budget. The current practical
horizontal precision boundary is ±1,000,000 blocks on each axis, with base
terrain between Y=-32 and Y=63. This is effectively unbounded exploration for
normal gameplay. Terrain generation and meshing use separate workers with
synchronous fallbacks. New worlds use generator v2 with regional variation,
caves and water. Saved generator v1 worlds keep their original terrain.

## Testing the core systems

- Press **G** in solo play and hold the left mouse button to mine. Move near drops to collect them. Placement consumes inventory in Survival. Aim at a conveyor and press **F** to rotate it.
- **Alt+E** exports the current world as JSON. **Alt+I** imports a backup after confirmation. Save after importing. Browser shortcuts can intercept these combinations.
- Solo play checkpoints every 30 seconds. IndexedDB keeps the current and previous snapshots per seed. A newer current checkpoint can restore on startup. **Ctrl+L** reads the localStorage copy. Keep exported backups before clearing site data.
- **F3** shows frame timing, mesh buffer estimates and the region. Allow 120 frames for the first p95 reading. The estimate excludes other browser and GPU allocations.
- For a local Creative session, run `npm run room` alongside `npm run dev` after running `npm run tools:setup` and installing dependencies. Open [the local room](http://localhost:5173/?room=local) in two tabs and press Play in both. Adjust the page port to match Vite. Edit a block and reload one tab to check synchronization.

The room runs on loopback port 8787 with up to 16 clients. It validates movement
commands and block targets, sends player snapshots and broadcasts edits.
Rejoining downloads the seed and current edit list. Restarting the server
clears the session. Public hosting, shared Survival simulation, persistent
server storage and per-chunk network updates remain future work.

See [seeded world architecture and validation](docs/SEEDED_WORLD.md).

## Main menu

The main screen follows the approved three-column layout: profile and empty
friends rail, a reserved character panel, and a game area with icon-only
settings, shop and pet controls. The blue geometric scenery is decorative CSS,
with no character model, logo artwork, or game screenshots. The gear opens
the existing settings dialog. Shop and pet show their current availability;
profile is local to the browser and there is no account or friend backend.

One of the 18 slots opens the existing seed-based voxel world (or the existing
local room when using room mode). The other 17 are disabled question-mark
placeholders. Invalid seed saves leave the setup dialog open with an error.
The wide bottom panel includes a Watch Ad / Earn coins button. It currently
shows an availability message only; no ad provider, currency balance or
reward delivery is connected. The remaining panel space is reserved. Responsive layouts retain the
character area on phones and allow vertical scrolling on smaller displays.
Keyboard focus and reduced-motion preferences are supported.

Use **Esc** to pause and **Main menu** to return. Solo worlds are saved before
returning. The local room session ends when returning to the menu.

### Profile interface — Easy

The profile overview groups Game Day, match history and honor score, collections, equally sized Status and Cover tiles, and social links in one column; UID and copy-only Blockxymail sit alongside the username and reserved octagonal XP badge. The character panel shows icon-only preferred presence, with a slow online blink where reduced motion is not requested. XP is unavailable until a progression system is connected. The About me card displays multiline bios in a single bounded scrollable text area. Its background can be chosen independently of Cover from official earned artwork, leaving the overall profile landscape unchanged. See [asset sources](docs/ASSET_SOURCES.md) for icon provenance and license information. The approved profile layout uses original voxel landscape artwork, a large
outer frame, an empty reserved character area, an identity header, and a
larger About Me card with decorative trees. Achievements, trophies, medals,
stats, status, Game Day, Blockxymail, and five social platforms open basic
availability views with a back button. The layout adapts to smaller screens.
The username, bio, and one spoken language can be edited, saved to local
browser storage, or cancelled. Legacy local profile records remain readable.
External picture selection is no longer offered in the profile UI; previously
stored local avatars are preserved. Status publishing uses the in-game
camera described in the Hard section. No sample player statistics, badges, account UID,
mail address, or presence are fabricated. The UID copy button stays disabled
until a UID exists.

### Profile interface — Medium

The profile editor now validates usernames (3–15 ASCII letters, digits or
underscores), shows a 400-character About Me counter, supports multiple spoken
languages, and saves the player's Online, Idle or Do not disturb preference
locally. Live presence remains unavailable. Existing version-1 records
migrate to version 2 when saved, including the previous single language; old
display names remain readable until edited. Username uniqueness and permanent
UID assignment still require an online account service.

Each secondary screen has its own layout: stats categories with unavailable
values, achievements with All/Unlocked/Locked filters, trophy and medal empty
states, camera gallery with screenshot/video filters and native media preview,
Game Day details, and Blockxymail Inbox/Sent navigation. Camera media previews
accept an optional read-only camera provider through `MenuOptions.getProfileCaptures`
or the persistent camera library. No device upload control is exposed.
Capture object URLs are released when changing views or closing the profile.

YouTube, Reddit, Instagram, Snapchat and Discord links can be added, edited,
opened in a separate tab, and removed. Links are local HTTPS profile URLs
restricted to the selected platform, not authenticated social accounts.
All editable preferences persist locally and cancel discards unsaved edits.
Real gameplay records, achievement awards, live presence, mailbox delivery
and Blockxpoints remain unconnected.

### Profile interface — Hard

- The pause menu includes **Take screenshot** and **Record video & resume**.
  During play use Alt+Shift+S for a screenshot and Alt+Shift+R to start or
  stop video recording. Captures copy the game-rendered canvas immediately
  after a frame is drawn, excluding the HTML HUD and menus. No camera,
  microphone, desktop capture, or device upload permission is requested.
- Screenshots are PNG; supported browsers can record silent WebM or MP4
  video at up to 1280 × 720, 24 fps and 30 seconds. Recording stops on pause,
  hidden tabs, context loss or the duration limit. Returning to the main
  menu waits for an active save to finish. Video controls are disabled in
  browsers without the required recording APIs.
- The browser's IndexedDB camera library persists captures, supports
  screenshot/video/local-status filters, preview, local publication,
  unpublication and confirmed deletion. Current local quota is 40 captures,
  64 MiB total and 32 MiB per capture. Capture media and publication state
  stay on this device; status likes, public distribution, points and purchased
  storage require the account/backend service.
- Game Day records the first successful world entry observed by this version
  of the game using the browser’s local calendar date and shows the next annual anniversary. A February 29
  anniversary falls on February 28 in non-leap years. Historical play dates
  are not fabricated; friend notifications and yearly rewards are pending.
- A dedicated character portrait scene reuses the configured actual GLB,
  entry/idle clips, lighting and ground shadow with the shared renderer. It is
  loaded only when a real character asset is configured in `src/menu-character.ts`.
  No dummy model is supplied, so the approved character area stays empty.
- No modes, fake badges, simulated achievements, trophies, medals, stats,
  real account UID, or mail deliveries are added. The remaining integration
  needs actual game-mode records, character assets and authenticated player
  services.

### Medium interface

- The profile circle opens the full profile overview described above. The
  browser-local profile and saved-world count are preserved. Saving commits
  the draft; closing discards unapplied edits.
- Friends opens a separate panel with disabled request controls and explicit
  service availability for incoming/outgoing requests. The rail stays empty.
- World setup enumerates seed keys from local backups and IndexedDB checkpoints
  without reading edit payloads. Entries are deduplicated; selecting one fills
  the seed, and the existing world loader handles validation. The list reports
  partial storage access and ignores stale results when the modal is closed.
  Local room mode keeps the existing join flow without solo seed controls.
- Menu entrance and dialog opening transitions, cloud drift and daylight accents
  are lightweight CSS effects. Interface > Menu animations, reduced motion,
  particle settings and low-memory mode control these effects; hidden tabs pause
  background motion. No new character assets or 3D menu renderer are required.
- Keyboard/touch-compatible controls, real storage/save feedback, world opening
  status and pointer-lock failure feedback use existing game navigation.

Profile images, visual layout, actual mobile touch and controller navigation
still require real-browser validation. Unit tests exercise the menu's event
wiring and data validation without a GPU.

### Hard interface

- Original, procedural voxel island in the reserved character panel: instanced
  terrain, stepped water, block trees and clouds, gentle camera orbit, daylight
  and occasional non-flashing decorative rain. The graphics are built from
  shared geometry and no external game assets. The menu reuses the gameplay
  WebGL renderer and moves its canvas back before entering the world. The
  lazily loaded scene is capped at 24 FPS and roughly 600,000 render pixels,
  pauses offscreen or in hidden tabs, renders only when needed in reduced motion,
  and disposes its geometry, materials and animation state on departure.
  Low-memory mode, disabled particles, disabled 3D menu scenery or graphics
  failure retain the existing CSS scenery.
- The optional character presentation adapter in `src/menu-character.ts`
  accepts an owned local GLB and configured idle/entry clips/head bone. It
  normalizes scale, supports a fly-in/landing transition, animation blending,
  optional head tracking, supported shadows, static reduced-motion pose and
  cleanup on departure. `MENU_CHARACTER` is intentionally undefined until the
  actual Blockxy character is supplied. No model or fake avatar appears.
- Menu state tracks home, modal, launching and playing states; stale async
  results are ignored, duplicate launching and overlapping dialogs are blocked,
  and native close restores focus. Settings confirmation protects unapplied
  drafts. Versioned local menu memory records the last playable card and
  successfully opened solo-world seed. Invalid records use safe defaults.
- Gamepad menus accept D-pad and left-stick spatial navigation with hysteresis,
  bounded repeats, remapped jump/down confirm/back, neutral gating on entry
  and disconnect, and visible focus. Existing per-game bindings are preserved.
  Interface scale applies to menu control sizes, with a minimum touch target.
- Automated tests cover navigation, state, persistence, asset-free character
  handling, shared renderer ownership, buffer limits and cleanup. Real
  WebGL/device testing, controller hardware and screen readers, and 4 GB RAM
  browser performance measurements are pending; tests do not establish GPU
  frame rate. CI includes CPU benchmarks for the menu island/scene construction
  and the existing mesher, without WebGL draws.

## Settings

Open the gear in the main menu or Settings in the pause menu. Graphics, audio,
camera, interface and accessibility preferences use a versioned local record.
Apply commits the draft; Cancel or Escape discards it. Search filters the
available controls, and category/all resets become active only after Apply.

Graphics presets adjust real render distance, render scale, shadows, effects
particles and near-chunk corner shading. Existing adaptive quality can lower
the effective resolution and distance. The audio master and effects controls
drive a shared gain stage; individual gameplay events have category gain.
Mouse and touch look use independent horizontal and vertical multipliers.
Crosshair, HUD, FPS/coordinates and reduced motion are adjustable. Sprint and
crouch can be set to toggle (Creative flight remains hold-to-descend).

Settings for future content (music, UI sounds, cloud and weather audio systems,
cloud rendering, dedicated water effects, first-person viewmodel and flashing
effects) are intentionally absent until those systems exist. Custom HUD and remappable controls are now available as described below.

### Medium settings

- **PC Controls** remaps movement, jump/flight, crouch, sprint, block actions,
  inventory, hotbar, mode, camera, save/load and diagnostics. Conflicting
  bindings are rejected. Save/load require Ctrl plus a letter. Lab shortcuts
  and Escape remain reserved. Jump/up and crouch/down share their respective
  bindings with Creative flight. Break/place support mouse buttons.
- **Mobile Controls** provides analog fixed/floating joystick, configurable
  touch sensitivity, automatic sprint threshold, and single-target tap mining.
  **Custom HUD** appears on touch-first devices. Drag and resize controls in
  the preview, set their opacity or position, hide optional controls, lock
  positions, and save/rename/duplicate/delete layouts (up to eight). Three
  initial layouts are included, with left/right-handed reset presets.
  Hotbar positioning and essential-control visibility are validated.
- **Sensitivity** supports low/medium/high and named custom presets, separate
  mouse, touch and controller multipliers, plus a drag test area.
- **Graphics / Performance** includes shadow map size and coverage, pixel
  or linear filtering, optional FXAA, translucent reflection and water
  opacity, particle density, fog distance, frame-rate limits, adaptive
  quality, chunk budget and detail distance. Low-memory mode limits
  radius to two chunks and disables FXAA and shadows.
- **World** controls default seed/mode and periodic autosave. Save/import/
  export are available for solo play, and the previous IndexedDB checkpoint
  can be restored or deleted. Storage usage is an origin-wide browser
  estimate. Restoring or importing a world replaces the current session
  after confirmation.
- **Advanced** supports current chunk boundaries, third-person collision
  bounds, light and physics diagnostics and frame-time history. Local room
  diagnostics report acknowledged movement latency and cumulative message
  counts/bytes (not transport-level packet statistics).

Settings apply atomically when Apply is selected. World actions have their
own immediate behavior and destructive actions prompt for confirmation.
Existing version-1 preference records are migrated with defaults for new
fields. Mobile layouts and remapping are included in that record.

HUD share codes, alignment guides, per-device profiles, full controller
remapping, real-device performance verification and more advanced
accessibility are future work. The HUD editor has a layout preview;
it does not simulate gameplay. Browser/phone interaction testing is
still required.

## Run locally

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Physics and geometry foundation

The client runs player movement at a fixed 60 Hz simulation step with bounded catch-up. Horizontal acceleration, deceleration, normalized input, gravity, terminal speed, jump buffering, coyote time and voxel collision are implemented in `src/physics/player.ts`. Creative flight bypasses collisions. Camera bob, roll and sprint FOV are visual effects and do not change collision state.

`src/physics/kinematics.ts` provides vector operations, mass and force integration, momentum, impulse, friction and energy helpers. `src/physics/environment.ts` provides basic angular, restitution and weather parameters. Rain and snow are visual particles; temperature is a configuration value. These helpers do not constitute a full rigid-body or thermal solver.

`src/geometry/mesh.ts` builds indexed quads with normals, UVs and vertex colors and computes bounds. The chunk mesher uses it to emit exposed voxel faces by render layer. Geometry coordinates are local to the chunk. Greedy meshing is active in the chunk renderer. Advanced and experimental models are available separately in the Hard physics labs.

See [the foundation checklist](docs/PHYSICS_AND_MESH.md) for the scope and validation details.

## Medium physics

The sandbox supports water and lava source flow, fluid movement, climbing, sliding, gliding, moving decks, conveyors, material traction, weather, fire, smoke and surface-dependent spatial sound. Rapier is lazy-loaded for rigid bodies, rolling, stacking, springs, hinges and lever demonstrations. See [the medium implementation checklist](docs/PHYSICS_MEDIUM.md) for the 60-system scope, controls, and limitations.

## Hard physics and advanced geometry

Six interactive Hard labs demonstrate advanced fluids, material constraints,
thermal and terrain dynamics, optical/acoustic effects, gravity and circuits,
and mesh simplification, LOD, skeletal animation, deformation and fracture.
The existing spatial audio path now includes Doppler, voxel occlusion, echoes,
reverberation and underwater filtering. Press **H** to cycle the experiments,
**J** to interact and **F3** for their live numerical diagnostics.

See [the 60-system Hard checklist](docs/PHYSICS_HARD.md) for implementation
levels and limitations. Experimental simulations run in isolated transient
labs; they are not yet production-grade or integrated into persistent terrain.

### Hard settings

- Custom HUD: share/import/export versioned `BXY1` codes and local HUD files, optionally including touch sensitivity; alignment guides, snap grid, overlap warnings, undo/redo, and device-specific layouts (portrait, landscape, tablet).
- Controller: configurable button mappings, radial deadzone, response curve, analog trigger threshold, axis inversion, optional supported haptics, and D-pad menu focus / A activate / B back. Held inputs are released on disconnect. Standard-layout controllers are recommended.
- Camera: saved first/third-person preference, adjustable third-person arm distance, collision-safe easing, response speed, sprint FOV adjustment and a framing preview in settings.
- Performance: target FPS and estimated engine-buffer budget, automatic resolution/chunk radius/chunk work-budget adjustment, memory-pressure mesh/FXAA reduction, capability-based preset recommendation, and WebGL context restoration with optional conservative recovery.
- Accessibility: HUD accent palettes, directional text cues for positional sounds, reduced flash/particle/camera effects, readable text scaling and an accessibility preset.
- Persistence: version-2 settings migration with validation, six named local profiles, JSON import/export, draft undo and optional per-seed local world mode, autosave and render-distance overrides. No account or cloud sync is implied.

All settings are local, and hardware features depend on browser support. The camera preview is a framing diagram, not a second live 3D renderer. The memory estimate covers engine buffers, not total browser memory. Physical controller/mobile checks, actual 4 GB RAM gameplay benchmarks, WebGL context-loss exercises and assistive-technology testing remain manual validation tasks.

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse | Look around |
| Ctrl + WASD | Sprint |
| Shift / C in Survival | Crouch / crawl |
| V | Toggle first/third-person camera |
| M | Toggle reduced camera motion |
| T | Cycle clear/rain/snow/hail/storm weather |
| Q / R in Survival | Slide / glide |
| Space / Shift in liquid | Swim up / dive |
| B / Shift+B | Spawn dynamic box / ball |
| Alt+B / Ctrl+B | Spawn spring / lever demonstration |
| P / Shift+P / X | Spawn moving deck / ramp / clear transient physics objects |
| H / I | Cycle Hard physics lab / interact with active experiment |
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

## Development tooling

[Cleanser](https://github.com/EverlastingUc/Cleanser) and
[Consoler](https://github.com/EverlastingUc/consoler) are pinned Git submodules
under `tools/vendor/`. From a Git clone of Blockxy.io, run:

```sh
npm ci
npm run tools:setup
```

The setup initializes the pinned submodules and installs Cleanser's locked
production dependencies. It does not change the browser bundle.

- `npm run cleanser:doctor`: validate the manual, safe-mode configuration.
- `npm run cleanser:audit`: inspect Blockxy files and dependencies without
  modifying files or auditing the upstream tool checkouts.
- `npm run cleanser:check`: check formatting without writing files.
- `npm run cleanser:analyze`: report static analysis findings.
- `npm run cleanser:preview`: review formatting changes before applying them.
- `npm run security:test`: test the Consoler server-side rate guard.

CI validates the Cleanser configuration, runs the read-only audit, and tests the
Consoler guard in addition to the existing checks. Formatting and analyzer
findings are not yet strict CI gates; existing code is not auto-rewritten.

The local room uses Consoler's bounded rate limiter before parsing incoming
WebSocket messages: each server-assigned connection is allowed up to 180
messages per one-second window. The existing gameplay command token budget,
payload-size limit, origin policy and server-side validation remain in place.
The limiter is single-process and per connection; it is not account authentication,
distributed abuse protection, or a complete anti-cheat system. Consoler does not
intercept DevTools, transmit telemetry or run translation in the game.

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

The reliability regression suite checks invalid runtime archives, delayed checkpoint recovery, stationary chunk eviction, worker watchdog fallback and cancellation. Terrain and meshing workers fall back to the existing deterministic main-thread implementations after a 15-second unanswered job.

Automated CI checks validate the code and unit tests. Manual browser gameplay regression testing and representative in-game performance measurements are still required before declaring the engine production-ready.

Historical pre-greedy CI runs (GitHub-hosted Ubuntu, Node.js 22) measured **0.71–1.17 ms per 16×64×16 chunk** (about **855–1,407 chunks/second**, depending on runner load). Individual runs used 428–704 samples with 1.10–1.45% relative margin of error. The medium-phase local benchmark measured 2.22 ms for the exposed-face path and 1.37 ms for the greedy path on the same sample (1.61× throughput). The Hard-phase local regression measured 2.58 ms and 1.82 ms respectively (1.42× throughput). These CPU microbenchmarks do not measure browser FPS or full-world throughput.

## Technology direction

- **TypeScript + Three.js:** browser client, voxel world model, deterministic terrain generation, meshing, rendering, input, and UI.
- **Web Workers:** background terrain generation and greedy chunk meshing with main-thread fallbacks.
- **Rapier 3D (WebAssembly):** lazy-loaded rigid-body simulation.
- **Web Audio:** positional procedural effects.
- **Node.js + WebSocket:** local room server and synchronized player/block updates.

The project is TypeScript-first. Rapier supplies its own packaged WebAssembly physics solver; no separate native compilation toolchain is needed. Consider custom native/WASM optimizations only when profiling identifies a bottleneck and benchmarks demonstrate a measurable benefit. Public multiplayer, cloud saves, advanced Survival mechanics, and creator publishing remain future milestones.

See [GAME_ROADMAP.md](./GAME_ROADMAP.md) for the master implementation plan.

## Friends, Blockxymail and notifications

The main menu has an independent Friends rail, envelope and bell. Friends
has Friends, Requests and Sent tabs; incoming requests never enter the bell
feed. Blockxymail has Inbox, Sent, Drafts and Trash, threaded replies, read
state and search. Notices have independent per-player read state. Empty
lists contain no fabricated players, messages, badges or events.

### Local testing

Run `npm run social` in one terminal and `npm run dev` in another.
The development and preview servers proxy `/api/social` to the loopback
service on port 8788. In two independent browser profiles (or regular and
private windows), save different valid usernames in Profile, then open
Friends or Mail and select **Connect local profile**. Use exact username,
UID or the displayed internal mail address to find players. Sync profile
copies the saved username and preferred presence to the social service.
UIDs and mail addresses stay stable across username changes.

The local service persists a bounded database in `.blockxy/social.json`
(ignored by Git), uses randomly generated device credentials stored in
browser storage and hashes those credentials on the server. Clearing the
browser key loses access to that local identity. The directory and mail
addresses are local to this service; no external email delivery is provided.
Polling refreshes menu counts every 15 seconds while visible. Offline is
derived from heartbeat expiry; there is no manual invisible setting.

Official notices can be published on the local server by setting
`BLOCKXY_SOCIAL_ADMIN_KEY` to a private random value of at least 32
characters and sending a JSON POST to `http://127.0.0.1:8788/api/social`
with that value in the Bearer authorization header and
`{"op":"publish","input":{"type":"announcement","title":"Game update","body":"Details"}}`.
A targeted notice also accepts a player UID in `input.to`. The admin key
must never be embedded in a client build. Game Day, rewards, achievement,
badge and like events must be connected to their authoritative systems
when implemented; no event is simulated.

This is a local development service, not a production identity provider.
Account recovery, public deployment, authenticated global profiles,
verified avatars, event producers, production database migrations and
load testing remain future work. Mail is text-only, and the service
enforces device authentication, participant-only reads, per-user folders,
blocking, payload/rate limits and capacity bounds.
Run `npm run social:test` for local persistence and permission regression tests.

### Interface polish and activities

The main menu has an updates book, CPS test, calendar, missions, and Royale
(Luck Royal, Gold Royal, Gem Royal). The event banner beside Watch Ad rotates
active event images every five seconds, supports manual navigation and pause,
and respects reduced motion. Populate the published event, update and mission
lists in `src/menu-events.ts`; empty lists are intentional. No missions,
event art, prizes, draws or currency mechanics are invented.

The profile uses a viewport-responsive dashboard with a reserved character area,
aligned icon-only social links and a separate identity/bio/languages editor.
Overview, editor and detail views share the same full-page frame. Normal desktop
layouts fit without scrolling; short or narrow screens and enlarged accessibility
text can scroll rather than hide content. Unselected presence is hidden. About me is limited to 150 Unicode code points, with an emoji picker. The original landscape is permanent, and earned event artwork appears in a separate Cover tile. Menu pages use a lightweight click-origin reveal when motion is enabled. Settings
include Light/Dark UI theme, Keybinds, FPS, room acknowledgement ping, rolling
one-second CPS and incoming friend request permission. The local social server
enforces the latter for new requests after preference synchronization. The
standalone CPS board supports 1, 5, 10, 15, 30 and 60-second tests.

### Menu, shop and profile extensions

- Shop catalog, owned and wishlist filters cover wardrobe categories (including top, bottom, accessories, titles and emblems). The catalog remains empty until original items are released.
- Main menu exposes calendar (with updates), missions, royale, legal documents and a Battle Pass entry. Legal documents and unreleased seasons are intentionally empty; no rewards or purchases are simulated.
- The timed CPS board lives in Settings → Interface, and can be found through settings search.
- Profile displays a rolling local game-entry heatmap, populated only after successful world entry. Match history and honor score await match/rating systems; titles and emblems await an inventory. Gallery uses in-game captures only.
- Profile visitors are recorded by the authenticated social service when a player explicitly opens another profile, excluding self-visits and blocked players, with a one-minute repeat cooldown and a bounded list. The owner sees the visitor identity and time. Sharing and locally generated QR codes point to the same social-service-backed player link; they require a connected profile and reachable service. The static preview does not host this service.

### Menu pages and community foundation

Menu sections have their own shareable/reloadable URL routes (for example
`/#/shop`, `/#/settings`, `/#/profile`, `/#/calendar`, `/#/community`,
`/#/extensions`, and `/#/leaderboard`). Public profiles use
`/#/profile/<UID>`; the owner-only visitor history is never included in the
public response. Public profile information is updated when the connected
profile is synced. Blockxymail is copy-only in the profile.

Run `npm run social` with the existing local frontend to use the persistent
social service. The static preview cannot host this local Node service.
Community supports text posts, likes, comments, and public/private saved-post
folders. The compact profile Social card previews the latest own post, opens a full owned-post list, and identifies private posts; visitor profiles show public posts only. The card requires the connected local social service. Camera status photos are purpose-specific, local-only, and expire
24 hours after publishing; ordinary gallery captures do not become statuses.
No external file uploads are accepted. Per-mode activity records successful
world entries on the local browser; earlier unclassified plays are not
retroactively assigned to modes.

Extension submissions require administrator-verified developers. The initial
extension format is declarative profile accent configuration (not executable
third-party code). Admin-only operations use the existing
`BLOCKXY_SOCIAL_ADMIN_KEY`: `developer-verify`, `community-admin`,
`extension-review` (with optional bounded reward), and
`profile-background-grant` (requires an official mission/artwork catalog entry).
The latter catalog starts empty in `server/profile-art.mjs`; real artwork
assets and mission completion integration are future content. No ranked mode
results or event images are fabricated. Production social hosting, media
moderation, account authentication, and real-money rewards are not enabled.

### Native toolkit

Press **J** in the lobby or during gameplay to open the four-slot radial toolkit.
Settings → Toolkit lets you drag tools between fixed positions (or select two
slots to swap), reset the layout, and Apply to retain it on this device.
The wheel contains Stopwatch, Paint, Notepad and Keyboard. Stopwatch is a
runtime tool only, with laps and an optional persistent HUD. Paint, Notepad
and Keyboard appearance defaults are grouped in Toolkit settings; drawing
and writing occur only from the wheel. Mouse Trail, Display Enhancer, Texture
Packs and Keybinds remain independent categories. Texture Packs supports the
original built-in palettes, local 216×216 atlas imports and a local 32×32
cursor (including an optional crosshair image). Raster uploads are resized or
validated locally and are not published to other players. The original
block atlas template can be downloaded in a WebGL-capable session.
Super Zoom is a standalone hold keybind (U by default), available in solo
play, not a wheel slot. The previous hard-physics lab action uses I.
No third-party userscripts are injected; the tools are native to Blockxy.
The profile displays only linked social platforms outside Manage mode, and
the About me no-background option uses the matching light/dark card surface.

### Advanced local toolkit

The toolkit wheel contains Stopwatch, Paint, Notepad and Visual Keyboard.
Paint and Notepad workspaces are available from the wheel; their defaults
are in Settings → Toolkit. Paint offers a full viewport drawing overlay with
shape previews, brush styles, a reference image layer, bounded undo/redo,
PNG/JPG exports and local/JSON projects. Notes support ten named tabs, safe
rich-text formatting, local raster images, coordinate presets and recoverable
trash. The keyboard layout editor supports individual physical keys, mouse
buttons, custom placement, themes and optional synthesized feedback.

Mouse Trail remains a separate settings category with six motion modes,
eight shapes, palette-based emoji particles, and five click effects with
separate color/gradient controls. Reduced motion disables the trail;
low-memory mode caps active particles and glow. All tool images, drawings
and notes are device-local and are never public profile uploads.

The desktop profile uses shared row tracks so About me matches the combined
height of the navigation and collection cards, and Social links starts on
the same heading baseline as Game activity. Toolkit controls are separated
into bordered Paint, Notepad and Keyboard sections; the responsive key
manager keeps key names readable and preserves the selected-key indication.
Hover feedback avoids moving positioned or draggable controls.

### Clan and support foundation

Clans now have persistent identity, joining policies, membership, leader/co-leader controls, custom roles, text channels and per-channel permissions through the local social service. Clan level, XP leaderboard and contributions have read-only foundations; gameplay awards are not yet connected. Blockxymail has a folder rail, support tickets have private threads and staff API actions, and the extension page has a local source library without arbitrary code execution.

See [Clan, mail, support and extensions](docs/CLANS_AND_COMMUNITY.md) for current scope, limits, local testing and the remaining gameplay dependencies.

### Clan gameplay

A separate, bounded first-person clan base now connects the local social service to a shared credit bank, server-validated gathering and block edits, XP/member contribution, weekly missions, seasonal clan pass and clan war challenge lifecycle. Wars await a trusted multiplayer result rather than accepting client scores. See [Clan gameplay details](docs/CLANS_AND_COMMUNITY.md#integrated-local-clan-gameplay) for provisional balance values and deployment limits.
