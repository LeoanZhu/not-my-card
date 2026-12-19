import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  buildView,
  dealCards,
  flipProblem,
  passTurn,
  shuffle,
  startTurns,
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
import { findCategory } from "@card-guess/shared";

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
    { id: room.players[0].id, name: "Leona", points: 0, card: null, flipped: [] },
    { id: room.players[1].id, name: "Sam", points: 0, card: null, flipped: [] },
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

// ---------- M3: dealing and hiding cards ----------

const ANIMALS = findCategory("animals")!.items;

test("shuffle keeps every item exactly once", () => {
  const items = ["a", "b", "c", "d", "e"];
  assert.deepEqual([...shuffle(items)].sort(), items);
});

test("shuffle doesn't change the list you give it", () => {
  const items = ["a", "b", "c", "d", "e"];
  shuffle(items);
  assert.deepEqual(items, ["a", "b", "c", "d", "e"]);
});

test("shuffle is random, not the same order every time", () => {
  const orders = new Set<string>();
  for (let i = 0; i < 20; i++) orders.add(shuffle(ANIMALS).join(","));
  assert.ok(orders.size > 1);
});

test("dealCards gives every player a card from the category", () => {
  const room = readyRoom("Leona", "Sam", "Ana");
  dealCards(room);
  for (const p of room.players) assert.ok(ANIMALS.includes(p.card!), `${p.name} got ${p.card}`);
});

test("dealCards never gives two players the same card", () => {
  for (let i = 0; i < 50; i++) {
    const room = readyRoom("A", "B", "C", "D", "E", "F", "G");
    dealCards(room);
    const cards = room.players.map((p) => p.card);
    assert.equal(new Set(cards).size, 7);
  }
});

test("dealCards doesn't deal to spectators", () => {
  const room = readyRoom("Leona", "Sam");
  room.spectators.push(newPlayer("socket-s", "Watcher"));
  dealCards(room);
  assert.equal(room.spectators[0].card, null);
});

test("buildView hides your own card and shows everyone else's", () => {
  const room = readyRoom("Leona", "Sam", "Ana");
  dealCards(room);
  for (const viewer of room.players) {
    const view = buildView(room, viewer.id);
    for (const p of view.players) {
      const real = room.players.find((r) => r.id === p.id)!;
      if (p.id === viewer.id) assert.equal(p.card, null, `${viewer.name} can see their own card`);
      else assert.equal(p.card, real.card, `${viewer.name} can't see ${p.name}'s card`);
    }
  }
});

test("a spectator sees every player's card", () => {
  const room = readyRoom("Leona", "Sam");
  const watcher = newPlayer("socket-s", "Watcher");
  room.spectators.push(watcher);
  dealCards(room);
  const view = buildView(room, watcher.id);
  assert.deepEqual(view.players.map((p) => p.card), room.players.map((p) => p.card));
});

test("going back to the lobby clears the cards", () => {
  const room = readyRoom("Leona");
  dealCards(room);
  room.phase = "playing";
  const watcher = newPlayer("socket-s", "Watcher");
  room.spectators.push(watcher);
  removePlayer(room, room.players[0].id);
  assert.equal(room.players[0].card, null);
});

// ---------- M4: turns and flips ----------

function playingRoom(...names: string[]): Room {
  const room = makeRoom("TURN", ...names);
  room.settings.categoryId = "animals";
  room.phase = "playing";
  dealCards(room);
  return room;
}

test("startTurns gives the first turn to one of the players, at random", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const room = playingRoom("A", "B", "C");
    startTurns(room);
    assert.ok(room.players.some((p) => p.id === room.turnPlayerId));
    seen.add(room.players.find((p) => p.id === room.turnPlayerId)!.name);
  }
  assert.equal(seen.size, 3, "not random: someone never went first");
});

test("passTurn goes to the next seat and wraps from the last seat to the first", () => {
  const room = playingRoom("A", "B", "C");
  const [a, b, c] = room.players.map((p) => p.id);
  room.turnPlayerId = a;
  passTurn(room);
  assert.equal(room.turnPlayerId, b);
  passTurn(room);
  assert.equal(room.turnPlayerId, c);
  passTurn(room);
  assert.equal(room.turnPlayerId, a);
});

test("if the current player leaves, the next seat gets the turn (wrapping too)", () => {
  const room = playingRoom("A", "B", "C");
  const [a, b, c] = room.players.map((p) => p.id);
  room.turnPlayerId = b;
  removePlayer(room, b);
  assert.equal(room.turnPlayerId, c);
  removePlayer(room, c); // last seat leaves on their turn: back to the first
  assert.equal(room.turnPlayerId, a);
});

test("if someone else leaves, the turn stays put", () => {
  const room = playingRoom("A", "B", "C");
  const [a, b] = room.players.map((p) => p.id);
  room.turnPlayerId = b;
  removePlayer(room, a);
  assert.equal(room.turnPlayerId, b);
});

test("flipProblem allows a good flip and refuses bad ones", () => {
  const room = playingRoom("A", "B");
  const a = room.players[0];
  const item = findCategory("animals")!.items[0];
  assert.equal(flipProblem(room, a.id, item), null);
  assert.ok(flipProblem(room, a.id, "Spaceship"), "not on the board");
  assert.ok(flipProblem(room, a.id, 7), "not a string");
  assert.ok(flipProblem(room, "nobody", item), "not a player");
  a.flipped.push(item);
  assert.ok(flipProblem(room, a.id, item), "already flipped");
  room.phase = "lobby";
  assert.ok(flipProblem(room, room.players[1].id, item), "not playing");
});

test("buildView shows everyone's flips, including your own", () => {
  const room = playingRoom("A", "B");
  room.players[0].flipped = ["Cat"];
  const view = buildView(room, room.players[1].id);
  assert.deepEqual(view.players[0].flipped, ["Cat"]);
  assert.deepEqual(buildView(room, room.players[0].id).players[0].flipped, ["Cat"]);
});

test("a new deal clears everyone's flips", () => {
  const room = playingRoom("A", "B");
  room.players[0].flipped = ["Cat"];
  dealCards(room);
  assert.deepEqual(room.players[0].flipped, []);
});
