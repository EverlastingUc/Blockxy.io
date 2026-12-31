import { SeededTerrain } from "./generation";
import { createPlayer, stepPlayer, type PlayerState } from "../physics/player";
import { targetBlock } from "./targeting";
import { item, validPoint, intersects } from "./runtime";
import type { Vec3 } from "../physics/kinematics";
export interface Command {
  seq: number;
  forward: number;
  right: number;
  vertical: number;
  yaw: number;
}
export function fly(player: PlayerState, c: Command) {
  stepPlayer(
    player,
    { ...c, sprint: false, jumpPressed: false, flying: true },
    1 / 60,
    () => false,
  );
  for (const axis of ["x", "y", "z"] as const)
    player.position[axis] = Math.max(
      -512,
      Math.min(512, player.position[axis]),
    );
}
export class Room {
  terrain = new SeededTerrain("Blockxy local");
  players = new Map<
    number,
    {
      state: PlayerState;
      queue: Command[];
      ack: number;
      last: number;
      tokens: number;
    }
  >();
  private next = 1;
  rev = 0;
  join() {
    const id = this.next++;
    this.players.set(id, {
      state: createPlayer({ x: 0, y: 31.2, z: 0 }),
      queue: [],
      ack: 0,
      last: 0,
      tokens: 120,
    });
    return id;
  }
  tick() {
    for (const p of this.players.values()) {
      p.tokens = Math.min(120, p.tokens + 1.5);
      const c = p.queue.shift();
      if (c) {
        fly(p.state, c);
        p.ack = c.seq;
      }
    }
  }
  command(
    id: number,
    m: Command & { kind: string; direction: Vec3; block: number },
  ) {
    const p = this.players.get(id);
    if (!p || !m || p.tokens < 1) return;
    p.tokens--;
    if (m.kind === "move") {
      if (
        !Number.isSafeInteger(m.seq) ||
        m.seq <= p.last ||
        p.queue.length >= 15 ||
        ![m.forward, m.right, m.vertical].every(
          (n) => Number.isFinite(n) && Math.abs(n) <= 1,
        ) ||
        !Number.isFinite(m.yaw)
      )
        return;
      p.last = m.seq;
      p.queue.push({
        seq: m.seq,
        forward: m.forward,
        right: m.right,
        vertical: m.vertical,
        yaw: m.yaw,
      });
      return;
    }
    if (
      m.kind !== "edit" ||
      p.tokens < 6 ||
      !validPoint(m.direction) ||
      !(m.block === 0 || item(m.block)) ||
      this.terrain.editCount >= 10000
    )
      return;
    p.tokens -= 6;
    const hit = targetBlock(
      p.state.position,
      m.direction,
      (q) => !!this.terrain.blockAt(q),
    );
    if (!hit) return;
    const q = { ...hit.position };
    if (m.block) {
      for (const a of ["x", "y", "z"] as const) q[a] += hit.normal[a];
      if (
        this.terrain.blockAt(q) ||
        [...this.players.values()].some((u) => intersects(q, u.state))
      )
        return;
    }
    this.terrain.record(q, m.block);
    return { kind: "edit", q, block: m.block, rev: ++this.rev };
  }
  snapshot(id: number) {
    const p = this.players.get(id)!,
      eye = p.state.position;
    return {
      kind: "state",
      ack: p.ack,
      player: p.state,
      near: [...this.players]
        .filter(
          ([i, u]) =>
            i !== id &&
            Math.hypot(
              u.state.position.x - eye.x,
              u.state.position.y - eye.y,
              u.state.position.z - eye.z,
            ) < 80,
        )
        .map(([i, u]) => [i, u.state.position]),
    };
  }
}
