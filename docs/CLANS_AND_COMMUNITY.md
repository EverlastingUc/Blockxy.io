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
