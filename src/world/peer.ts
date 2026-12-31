import * as T from "three";
import { fly, type Command } from "./room";
import type { PlayerState } from "../physics/player";
import { SeededTerrain } from "./generation";
import type { VoxelWorld } from "./world";
export class Peer {
  private socket?: WebSocket;
  private pending: Command[] = [];
  private seq = 0;
  private peers = new Map<number, { mesh: T.Mesh; target: T.Vector3 }>();
  private geometry = new T.BoxGeometry(0.6, 1.7, 0.6);
  private material = new T.MeshStandardMaterial({ color: 0x88aacc });
  ready = false;
  constructor(
    private scene: T.Scene,
    private player: PlayerState,
    private world: VoxelWorld,
    private activate: (t: SeededTerrain) => void,
    private status: (s: string) => void,
  ) {
    this.connect();
  }
  private connect() {
    const s = (this.socket = new WebSocket("ws://127.0.0.1:8787"));
    s.onclose = () => {
      this.ready = false;
      this.pending = [];
      this.status("Room offline · retrying");
      setTimeout(() => this.connect(), 2000);
    };
    s.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.kind === "init") {
        this.activate(SeededTerrain.parse(m.save));
        this.ready = true;
        this.status("Local room connected");
      }
      if (m.kind === "edit") this.world.setBlock(m.q, m.block);
      if (m.kind === "state") {
        this.pending = this.pending.filter((c) => c.seq > m.ack);
        Object.assign(this.player, m.player);
        for (const c of this.pending) fly(this.player, c);
        const visible = new Set<number>();
        for (const [id, p] of m.near) {
          visible.add(id);
          let peer = this.peers.get(id);
          if (!peer) {
            const mesh = new T.Mesh(this.geometry, this.material);
            this.scene.add(mesh);
            mesh.position.copy(p);
            peer = { mesh, target: new T.Vector3() };
            this.peers.set(id, peer);
          }
          peer.target.set(p.x, p.y - 0.77, p.z);
        }
        for (const [id, peer] of this.peers)
          if (!visible.has(id)) {
            this.scene.remove(peer.mesh);
            this.peers.delete(id);
          }
      }
    };
  }
  update(dt: number) {
    for (const peer of this.peers.values())
      peer.mesh.position.lerp(peer.target, 1 - Math.exp(-16 * dt));
  }
  move(input: Omit<Command, "seq">) {
    if (!this.ready || this.pending.length >= 12) return;
    const c = { ...input, seq: ++this.seq };
    this.pending.push(c);
    fly(this.player, c);
    this.socket!.send(JSON.stringify({ ...c, kind: "move" }));
  }
  edit(direction: T.Vector3, block: number) {
    if (this.ready)
      this.socket!.send(JSON.stringify({ kind: "edit", direction, block }));
  }
}
