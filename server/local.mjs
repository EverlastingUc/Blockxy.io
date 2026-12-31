import {setInterval} from "node:timers";
import console from "node:console";
import { WebSocketServer } from "ws";
import { createServer } from "vite";
import { createRoomMessageGuard } from "./security.mjs";
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
const { Room } = await vite.ssrLoadModule("/src/world/room.ts");
const room = new Room();
const server = new WebSocketServer({
  host: "127.0.0.1",
  port: 8787,
  maxPayload: 1024,
  verifyClient: ({ origin }) =>
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin),
});
server.on("connection", (socket) => {
  if (room.players.size >= 16) {
    socket.close(1013);
    return;
  }
  const id = room.join(),
    send = (data) => socket.send(JSON.stringify(data));
  const allowMessage = createRoomMessageGuard(id);
  send({ kind: "init", id, save: room.terrain.save() });
  socket.on("message", (raw) => {
    if (!allowMessage()) {
      socket.close(1008, "Message rate exceeded");
      return;
    }
    try {
      const event = room.command(id, JSON.parse(raw.toString()));
      if (event)
        for (const peer of server.clients)
          if (peer.readyState === 1) peer.send(JSON.stringify(event));
    } catch {
      socket.close(1008);
    }
  });
  socket.on("close", () => room.players.delete(id));
  socket.player = id;
});
setInterval(() => room.tick(), 1000 / 60);
setInterval(() => {
  for (const s of server.clients)
    if (s.readyState === 1 && room.players.has(s.player)) {
      if (s.bufferedAmount > 65536) {
        s.close(1013);
        continue;
      }
      s.send(JSON.stringify(room.snapshot(s.player)));
    }
}, 50);
console.log("Local creative session listening on 127.0.0.1:8787");
