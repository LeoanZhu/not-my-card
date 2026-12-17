import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  buildView,
  generateCode,
  newPlayer,
  removePlayer,
  rooms,
  uniqueCode,
  type Room,
} from "./rooms.js";

// Each test starts with no rooms.
beforeEach(() => rooms.clear());

// Makes a room with the given player names. The first one is host.
function makeRoom(code: string, ...names: string[]): Room {
  const players = names.map((name, i) => newPlayer(`socket-${i}`, name));
  const room: Room = { code, hostId: players[0].id, players };
  rooms.set(code, room);
  return room;
}

test("generateCode makes 4 characters from the safe alphabet", () => {
  for (let i = 0; i < 1000; i++) {
    const code = generateCode();
    assert.equal(code.length, CODE_LENGTH);
    for (const ch of code) assert.ok(CODE_ALPHABET.includes(ch), `bad character ${ch}`);
  }
});

test("generateCode is random, not the same code every time", () => {
  const codes = new Set(Array.from({ length: 50 }, generateCode));
  assert.ok(codes.size > 40);
});

test("uniqueCode never returns a code that is already used", () => {
  for (let i = 0; i < 500; i++) {
    const code = uniqueCode();
    assert.equal(rooms.has(code), false);
    makeRoom(code, "someone");
  }
});

test("buildView never includes socket ids", () => {
  const room = makeRoom("ABCD", "Leona", "Sam");
  const view = buildView(room, room.players[1].id);
  assert.equal(JSON.stringify(view).includes("socket-"), false);
  assert.deepEqual(view.players, [
    { id: room.players[0].id, name: "Leona" },
    { id: room.players[1].id, name: "Sam" },
  ]);
});

test("buildView tells each player which one they are", () => {
  const room = makeRoom("ABCD", "Leona", "Sam");
  assert.equal(buildView(room, room.players[0].id).youId, room.players[0].id);
  assert.equal(buildView(room, room.players[1].id).youId, room.players[1].id);
  assert.equal(buildView(room, room.players[1].id).hostId, room.players[0].id);
  assert.equal(buildView(room, room.players[1].id).code, "ABCD");
});

test("removePlayer takes the player out of the list", () => {
  const room = makeRoom("ABCD", "Leona", "Sam", "Ana");
  removePlayer(room, room.players[1].id);
  assert.deepEqual(room.players.map((p) => p.name), ["Leona", "Ana"]);
});

test("removePlayer passes host to the earliest joiner when the host leaves", () => {
  const room = makeRoom("ABCD", "Leona", "Sam", "Ana");
  const sam = room.players[1];
  removePlayer(room, room.hostId);
  assert.equal(room.hostId, sam.id);
});

test("removePlayer keeps the host when someone else leaves", () => {
  const room = makeRoom("ABCD", "Leona", "Sam");
  const host = room.hostId;
  removePlayer(room, room.players[1].id);
  assert.equal(room.hostId, host);
});

test("removePlayer deletes the room when the last player leaves", () => {
  const room = makeRoom("ABCD", "Leona");
  removePlayer(room, room.players[0].id);
  assert.equal(rooms.has("ABCD"), false);
});
