import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  buildView,
  generateCode,
  MAX_PLAYERS,
  newPlayer,
  newRoom,
  removePlayer,
  startProblem,
  rooms,
  uniqueCode,
  type Room,
} from "./rooms.js";

// Each test starts with no rooms.
beforeEach(() => rooms.clear());

// Makes a room with the given player names. The first one is host.
function makeRoom(code: string, ...names: string[]): Room {
  const players = names.map((name, i) => newPlayer(`socket-${i}`, name));
  const room = newRoom(code, players[0]);
  room.players = players;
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
    { id: room.players[0].id, name: "Leona", points: 0 },
    { id: room.players[1].id, name: "Sam", points: 0 },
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

// ---------- M2 ----------

// A room that is ready to start, so each test can break one thing.
function readyRoom(...names: string[]): Room {
  const room = makeRoom("ABCD", ...names);
  room.settings = { categoryId: "animals", timerSeconds: 100, rounds: 3 };
  return room;
}

test("a new room starts in the lobby with nothing picked", () => {
  const room = makeRoom("ABCD", "Leona");
  assert.equal(room.phase, "lobby");
  assert.equal(room.settings.categoryId, null);
  assert.equal(room.settings.timerSeconds, null);
  assert.deepEqual(room.spectators, []);
});

test("new rooms don't share one settings object", () => {
  const a = makeRoom("AAAA", "Leona");
  const b = makeRoom("BBBB", "Sam");
  a.settings.rounds = 5;
  assert.equal(b.settings.rounds, 3);
});

test("startProblem allows a ready room with 2 players", () => {
  assert.equal(startProblem(readyRoom("Leona", "Sam")), null);
});

test("startProblem allows 7 players", () => {
  assert.equal(startProblem(readyRoom("A", "B", "C", "D", "E", "F", "G")), null);
});

test("startProblem refuses 1 player", () => {
  assert.equal(typeof startProblem(readyRoom("Leona")), "string");
});

test("startProblem refuses more than 7 players", () => {
  const room = readyRoom("A", "B", "C", "D", "E", "F", "G");
  room.players.push(newPlayer("socket-x", "H"));
  assert.ok(room.players.length > MAX_PLAYERS);
  assert.equal(typeof startProblem(room), "string");
});

test("startProblem refuses when no category is picked", () => {
  const room = readyRoom("Leona", "Sam");
  room.settings.categoryId = null;
  assert.equal(typeof startProblem(room), "string");
});

test("startProblem refuses when no timer is picked", () => {
  const room = readyRoom("Leona", "Sam");
  room.settings.timerSeconds = null;
  assert.equal(typeof startProblem(room), "string");
});

test("startProblem allows the timer to be off (0)", () => {
  const room = readyRoom("Leona", "Sam");
  room.settings.timerSeconds = 0;
  assert.equal(startProblem(room), null);
});

test("startProblem refuses a game that already started", () => {
  const room = readyRoom("Leona", "Sam");
  room.phase = "playing";
  assert.equal(typeof startProblem(room), "string");
});

test("buildView shows settings, phase and spectators to everyone", () => {
  const room = readyRoom("Leona", "Sam");
  room.spectators.push(newPlayer("socket-s", "Watcher"));
  const view = buildView(room, room.players[1].id);
  assert.equal(view.phase, "lobby");
  assert.equal(view.settings.categoryId, "animals");
  assert.deepEqual(view.spectators.map((p) => p.name), ["Watcher"]);
  assert.equal(JSON.stringify(view).includes("socket-"), false);
});

test("removePlayer can remove a spectator", () => {
  const room = readyRoom("Leona", "Sam");
  const watcher = newPlayer("socket-s", "Watcher");
  room.spectators.push(watcher);
  removePlayer(room, watcher.id);
  assert.deepEqual(room.spectators, []);
  assert.equal(room.players.length, 2);
});

test("when the last player leaves, spectators become players in the lobby", () => {
  const room = readyRoom("Leona");
  room.phase = "playing";
  const watcher = newPlayer("socket-s", "Watcher");
  room.spectators.push(watcher);
  removePlayer(room, room.players[0].id);
  assert.equal(rooms.has("ABCD"), true);
  assert.equal(room.phase, "lobby");
  assert.deepEqual(room.players.map((p) => p.name), ["Watcher"]);
  assert.equal(room.hostId, watcher.id);
});
