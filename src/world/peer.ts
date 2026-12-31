import * as T from "three";
import { fly, type Command } from "./room";
import type { PlayerState } from "../physics/player";
import { SeededTerrain } from "./generation";
import type { VoxelWorld } from "./world";
export class Peer {
  private socket?: WebSocket;
  private pending: Command[] = [];
  private seq = 0;
  private sentAt=new Map<number,number>();
  private sent=0;private received=0;private bytesOut=0;private bytesIn=0;private latency:number|undefined;
  get ping(){return this.ready?this.latency:undefined;}
  get diagnostics(){return `ROOM      ${this.ready?"connected":"offline"} · ack ${this.latency?.toFixed(0)??"—"} ms · messages ${this.sent}/${this.received} · KiB ${(this.bytesOut/1024).toFixed(1)}/${(this.bytesIn/1024).toFixed(1)}`;}
  private send(data:object){const payload=JSON.stringify(data);this.socket!.send(payload);this.sent++;this.bytesOut+=new TextEncoder().encode(payload).length;}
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
      this.pending = [];this.sentAt.clear();
      this.status("Room offline · retrying");
      setTimeout(() => this.connect(), 2000);
    };
    s.onmessage = (e) => {
      this.received++;this.bytesIn+=new TextEncoder().encode(e.data).length;
      const m = JSON.parse(e.data);
      if (m.kind === "init") {
        this.activate(SeededTerrain.parse(m.save));
        this.ready = true;
        this.status("Local room connected");
      }
      if (m.kind === "edit") this.world.setBlock(m.q, m.block);
      if (m.kind === "state") {
        const time=this.sentAt.get(m.ack);if(time!==undefined)this.latency=performance.now()-time;
        for(const seq of this.sentAt.keys())if(seq<=m.ack)this.sentAt.delete(seq);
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
    this.sentAt.set(c.seq,performance.now());this.send({ ...c, kind: "move" });
  }
  edit(direction: T.Vector3, block: number) {
    if (this.ready)
      this.send({ kind: "edit", direction, block });
  }
}
