import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRoomMessageGuard,
  ROOM_MESSAGE_LIMIT,
  ROOM_MESSAGE_WINDOW_MS,
} from "./security.mjs";

test("Consoler guard accepts normal traffic and rejects excess messages until reset", () => {
  let now = 1000;
  const allow = createRoomMessageGuard(1, () => now);
  for (let i = 0; i < ROOM_MESSAGE_LIMIT; i++) assert.equal(allow(), true);
  assert.equal(allow(), false);
  now += ROOM_MESSAGE_WINDOW_MS - 1;
  assert.equal(allow(), false);
  now++;
  assert.equal(allow(), true);
});

test("connection guards have independent bounded budgets", () => {
  const first = createRoomMessageGuard(1, () => 0);
  const second = createRoomMessageGuard(2, () => 0);
  for (let i = 0; i < ROOM_MESSAGE_LIMIT; i++) assert.equal(first(), true);
  assert.equal(first(), false);
  assert.equal(second(), true);
});
