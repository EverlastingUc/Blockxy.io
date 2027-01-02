# Clan, mail, support and extension foundations

This is the first integrated local social-service stage. It does not restore the removed Voxel World mode or alter the physics engine.

## Clans

- One clan per local social profile, unique case-insensitive name (3–32 characters), unique three-character ASCII alphanumeric tag (normalized uppercase), description, six built-in emblem choices.
- Leader/co-leader can change identity, rules, joining type, channels and custom roles. Only the leader can promote/demote co-leaders and transfer leadership. A co-leader cannot remove the leader or another co-leader.
- Open, request and invite-only membership; approval, rejection, invite, decline, leave and removal. The final member leaving removes the clan; leadership must be transferred before leaving a populated clan.
- Text channels are persistent and scoped to members. Managers always have access. Per-channel role allowlists control viewing and sending; custom roles are additive. Chat history retains the latest 100 messages per channel. Members can delete their own messages through the API; managers can moderate messages.
- The UI includes clan search, invites, roster, rules, channel chat, roles, permissions, XP leaderboard and individual contribution display. Level = 1 + floor(sqrt(XP / 1000)). XP starts at zero; no client action can award XP.
- Initial limits: 200 clans, 50 members per clan, 30 channels, 20 custom roles, 100 pending requests and invites. These are provisional local-service limits.

## Mail and support

Mail retains the authenticated server's inbox/sent/drafts/trash, individual unread state and threaded replies. The page uses a folder rail and separate content area. No external mail delivery is implied.

Support tickets use account, bug, report, purchase or other categories. A player can submit and view their own tickets, reply, mark read, or close; local drafts remain available. Staff actions use the existing server-only administrator credential, not a browser-supplied role. Staff list/thread/reply/status/assignment operations are available through the local API. A staff dashboard, purchase receipts integration, attachments and public deployment remain future work.

The administrator operations are `ticket-admin-list`, `ticket-admin-thread`, `ticket-admin-reply`, `ticket-admin-status`, `ticket-admin-assign`. Send these via the local /api/social JSON API with the configured administrator bearer key. Never expose that credential to client code. Assignment metadata is informational and does not create administrative rights.

## Extensions

The reviewed accent-extension marketplace remains separate from the local userscript library. The latter supports creating, importing, editing, inspecting metadata (name, namespace, version, description, match, grant and run time), searching, exporting and deleting source files. Source is stored as text, never evaluated. Local scripts are not published to the marketplace, and their declared grants are descriptive, not actual permissions.

A Blockxy-specific execution environment is still required: isolated execution, bounded CPU/memory, explicit capability grants, per-extension storage, lifecycle hooks, game-scoped API, versioned review and revocation. Browser-wide host permissions, cookies, cross-origin request interception and unrestricted access to game internals are not part of the web game.

## Next stages

1. Connect a production identity, durable database, role authorization and moderation pipeline.
2. Implement authoritative gameplay events that generate XP/contribution; anti-farming and separate leaderboard metrics.
3. Clan missions, repeatable progression, seasonal clan pass, earned rewards and economy ledger.
4. Clan Base: persistent shared voxel world, resource gathering, clan bank, block placement/breaking using the existing engine, permissions and world backups.
5. Clan Wars: matchmaking, scheduling, rules, standings, results and rewards. Requires actual multiplayer modes and trusted match results.
6. Staff support console, receipt messages, and verified extension runtime.

The static website preview cannot host the local Node social service. Start `npm run social` and `npm run dev` for local end-to-end use; connect a saved profile via Friends first. No fake players, XP, rewards or war results are generated.

## Integrated local clan gameplay

The Clan Base is now a separate playable first-person scene, not a restored public Voxel World mode. It uses the existing voxel registry, VoxelWorld data model and block targeting. A bounded instanced renderer is loaded only on entry and disposed on exit. Drag the view to look, use WASD or the movement buttons, and F/E/R to gather/place/remove. The local service validates tile movement, reach, block obstruction, placement adjacency, ownership, building permissions, stale edit revisions and the balance. Movement currently uses server-authoritative cardinal steps with one-block step-up/down, not the continuous player controller. There is no multiplayer avatar replication yet; members share the persisted base and see accepted changes on refresh/poll.

Provisional game design (no real-money connection):
- The 17 × 17 plot has a protected spawn, a ground plane, a 12-block height limit and a maximum of 512 player-built blocks.
- Four fixed regenerating resource nodes provide 5 clan credits, 5 clan XP and 5 member contribution XP for each successful gather. A node regenerates after 12 seconds. The per-account cooldown is 3 seconds and the daily cap is 100 gatherings, across clan changes. Resource nodes and ground cannot be removed.
- Clan bank credits are shared and ledger-backed. Placement costs 2–4 credits depending on the existing block type. Removal refunds nothing and grants no XP; members can remove their own placed blocks, managers can remove others. Managers can restrict building to managers. No client-supplied amount or score is accepted.
- The weekly mission thresholds are 20, 60 and 150 resource gatherings. The free 28-day clan pass uses 50, 150, 350 and 700 seasonal XP thresholds. Leaders/co-leaders claim each earned clan-wide reward once; credits are credited atomically. Lifetime progression and the bank survive rollover. Unclaimed rewards expire at the UTC period boundary.
- Clan leaderboard separates XP, resource gathering and verified war wins. War challenges need two members per clan, opponent approval, one active challenge per clan and a 24-hour pending expiry. An accepted challenge awaits a real multiplayer match. A server-only result endpoint requires a unique verified match receipt and two bounded scores. MVP rewards: 50 clan XP and 50 credits for a verified win, 10 clan XP for a draw. The client cannot submit results. Staff can cancel an accepted war. The actual combat/match server, matchmaking, live roster and matchmaking anti-cheat are not yet implemented.

The local JSON store is transactional for this single service process, not a production multiplayer database. Production hosting, durable shared infrastructure, rate limiting by authenticated identity, moderation, continuous physics synchronization and real war match integration remain deployment/gameplay work. The static preview cannot run the Node API.
