// End-to-end checks of the M2 to M6 "done when": the real server, real sockets.
// Starts `src/index.ts` on its own port, connects fake browsers with
// socket.io-client, and tries to cheat.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { io, type Socket } from "socket.io-client";
import type {
  ActionResult,
  ChatMessage,
  GuessResult,
  ClientToServerEvents,
  RoomResult,
  RoomView,
  ServerToClientEvents,
  Settings,
} from "@card-guess/shared";
import { findCategory } from "@card-guess/shared";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const PORT = 3000 + Math.floor(Math.random() * 1000) + 1000;
let server: ChildProcess;
const clients: Client[] = [];

before(async () => {
  server = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    env: { ...process.env, PORT: String(PORT), TIMER_SCALE: "0.01" }, // M4: 50 s turn = 0.5 s
    stdio: ["ignore", "pipe", "inherit"],
  });
  // Wait until the server prints that it's listening.
  await new Promise<void>((resolve, reject) => {
    server.stdout!.on("data", (chunk: Buffer) => {
      if (chunk.toString().includes("listening")) resolve();
    });
    server.on("exit", () => reject(new Error("server exited")));
  });
});

after(() => {
  for (const c of clients) c.disconnect();
  server.kill();
});

async function connect(): Promise<Client> {
  const c: Client = io(`http://localhost:${PORT}`, { transports: ["websocket"] });
  clients.push(c);
  await new Promise<void>((resolve) => c.on("connect", () => resolve()));
  return c;
}

const create = (c: Client, name: string) =>
  new Promise<RoomResult>((resolve) => c.emit("room:create", { name }, resolve));
const join = (c: Client, code: string, name: string) =>
  new Promise<RoomResult>((resolve) => c.emit("room:join", { code, name }, resolve));
const setSettings = (c: Client, settings: unknown) =>
  new Promise<ActionResult>((resolve) => c.emit("room:settings", settings as Settings, resolve));
const start = (c: Client) => new Promise<ActionResult>((resolve) => c.emit("room:start", resolve));
const nextUpdate = (c: Client) => new Promise<RoomView>((resolve) => c.once("room:update", resolve));

// Host + one guest in a fresh room.
async function twoPlayerRoom() {
  const host = await connect();
  const guest = await connect();
  const created = await create(host, "Host");
  assert.ok(created.ok);
  const code = created.view.code;
  // After a join, the server sends BOTH players a room:update. Wait for both,
  // so a later nextUpdate() doesn't catch this old one.
  const hostSeesJoin = nextUpdate(host);
  const guestSeesJoin = nextUpdate(guest);
  assert.ok((await join(guest, code, "Guest")).ok);
  await Promise.all([hostSeesJoin, guestSeesJoin]);
  return { host, guest, code };
}

const good: Settings = { categoryId: "animals", timerSeconds: 100, rounds: 3 };

test("the server rejects a settings change from a non-host", async () => {
  const { guest } = await twoPlayerRoom();
  const res = await setSettings(guest, good);
  assert.equal(res.ok, false);
});

test("a guest can't become host by sending a hostId", async () => {
  const { guest } = await twoPlayerRoom();
  const res = await setSettings(guest, { ...good, hostId: guest.id });
  assert.equal(res.ok, false);
});

test("the server rejects a bad setting from the host", async () => {
  const { host } = await twoPlayerRoom();
  for (const bad of [{ ...good, timerSeconds: 99 }, { ...good, rounds: 2 }, { ...good, categoryId: "cars" }, null, "x"]) {
    assert.equal((await setSettings(host, bad)).ok, false, `should reject ${JSON.stringify(bad)}`);
  }
});

test("a good settings change from the host reaches every player", async () => {
  const { host, guest } = await twoPlayerRoom();
  const guestUpdate = nextUpdate(guest);
  assert.equal((await setSettings(host, good)).ok, true);
  assert.deepEqual((await guestUpdate).settings, good);
});

test("a non-host can't start the game", async () => {
  const { host, guest } = await twoPlayerRoom();
  await setSettings(host, good);
  assert.equal((await start(guest)).ok, false);
});

test("the host can't start before picking a category and timer", async () => {
  const { host } = await twoPlayerRoom();
  assert.equal((await start(host)).ok, false);
});

test("the host can't start alone", async () => {
  const host = await connect();
  await create(host, "Solo");
  await setSettings(host, good);
  assert.equal((await start(host)).ok, false);
});

test("after Start, settings are locked and a new joiner becomes a spectator", async () => {
  const { host, guest, code } = await twoPlayerRoom();
  const settingsUpdate = nextUpdate(guest);
  await setSettings(host, good);
  await settingsUpdate;
  const guestUpdate = nextUpdate(guest);
  assert.equal((await start(host)).ok, true);
  assert.equal((await guestUpdate).phase, "playing");

  assert.equal((await setSettings(host, { ...good, rounds: 5 })).ok, false);

  const late = await connect();
  const res = await join(late, code, "Late");
  assert.ok(res.ok);
  assert.equal(res.view.phase, "playing");
  assert.deepEqual(res.view.spectators.map((p) => p.name), ["Late"]);
  assert.equal(res.view.players.length, 2);
});

// ---------- M3: the "done when" test ----------

// Host + guests in a fresh room, with settings picked, ready to start.
async function readyRoom(...guestNames: string[]) {
  const host = await connect();
  const created = await create(host, "Host");
  assert.ok(created.ok);
  const code = created.view.code;
  const players: { name: string; client: Client }[] = [{ name: "Host", client: host }];
  for (const name of guestNames) {
    const client = await connect();
    assert.ok((await join(client, code, name)).ok);
    players.push({ name, client });
  }
  assert.ok((await setSettings(host, good)).ok);
  // let the last round of room:update messages arrive before we listen again
  await new Promise((r) => setTimeout(r, 100));
  return { host, code, players };
}

test("after Start, no player receives their own card", async () => {
  const { host, players } = await readyRoom("Sam", "Ana", "Bo");
  // Listen BEFORE pressing Start, so we catch the message every player gets.
  const views = players.map((p) => nextUpdate(p.client));
  assert.equal((await start(host)).ok, true);
  const received = await Promise.all(views);

  // The real cards, as everyone else sees them.
  const cardOf = new Map<string, string | null>();
  for (const view of received) {
    for (const p of view.players) if (p.id !== view.youId) cardOf.set(p.id, p.card);
  }

  for (const view of received) {
    const me = view.players.find((p) => p.id === view.youId)!;
    //my own sport has no card
    assert.equal(me.card, null, `${me.name} recieve their own card`);
    //everyone else's spot has their real card
    for (const p of view.players) {
      if (p.id !== view.youId) assert.ok(p.card, `${me.name} can't see ${p.name}'s card`);
    }
    //my card name is nowhere in the raw message
    const myCard = cardOf.get(me.id)!;
    assert.equal(JSON.stringify(view).includes(`"${myCard}"`), false, `"${myCard}" leaked to ${me.name}`);
  }

  // Everyone was dealt a different card.
  assert.equal(new Set(cardOf.values()).size, players.length);
});

test("a late joiner (spectator) sees every player's card", async () => {
  const { host, code, players } = await readyRoom("Sam");
  const hostView = nextUpdate(host);
  await start(host);
  await hostView;
  const late = await connect();
  const res = await join(late, code, "Late");
  assert.ok(res.ok);
  assert.equal(res.view.players.length, players.length);
  for (const p of res.view.players) assert.ok(p.card, `spectator can't see ${p.name}'s card`);
});

// ---------- M4: turns, Next, flipping, the server timer ----------

const flip = (c: Client, item: unknown) =>
  new Promise<ActionResult>((resolve) => c.emit("card:flip", { item } as { item: string }, resolve));
const next = (c: Client) => new Promise<ActionResult>((resolve) => c.emit("turn:next", resolve));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Start a game and return everyone's first "playing" view.
async function startedRoom(settings: Settings, ...guestNames: string[]) {
  const { host, code, players } = await readyRoom(...guestNames);
  await setSettings(host, settings);
  await wait(50);
  const views = players.map((p) => nextUpdate(p.client));
  assert.equal((await start(host)).ok, true);
  const first = await Promise.all(views);
  // client of a player id, so tests can act as "whoever's turn it is"
  const clientOf = (id: string) => players[first.findIndex((v) => v.youId === id)].client;
  return { host, code, players, first, clientOf };
}

const noTimer: Settings = { ...good, timerSeconds: 0 };

test("Start picks a first player and every view agrees on it", async () => {
  const { first, players } = await startedRoom(noTimer, "Sam", "Ana");
  const turn = first[0].turnPlayerId;
  assert.ok(players.some((_, i) => first[i].youId === turn), "turn isn't a player");
  for (const v of first) assert.equal(v.turnPlayerId, turn);
  // timer off: no deadline
  assert.equal(first[0].turnEndsAt, null);
});

test("only the player whose turn it is can press Next, and turns rotate in seat order", async () => {
  const { first, players, clientOf } = await startedRoom(noTimer, "Sam", "Ana");
  const order = first[0].players.map((p) => p.id);
  let turn = first[0].turnPlayerId!;
  // someone else pressing Next is refused
  const other = players.map((p) => p.client).find((c) => c !== clientOf(turn))!;
  assert.equal((await next(other)).ok, false);
  // go round the table once and a bit: A -> B -> C -> A
  for (let step = 0; step < order.length + 1; step++) {
    const update = nextUpdate(players[0].client);
    assert.equal((await next(clientOf(turn))).ok, true);
    const expected = order[(order.indexOf(turn) + 1) % order.length];
    turn = (await update).turnPlayerId!;
    assert.equal(turn, expected);
  }
});

test("a flip is stored on the server and everyone sees it", async () => {
  const { players } = await startedRoom(noTimer, "Sam");
  const [host, sam] = players.map((p) => p.client);
  const item = findCategory("animals")!.items[0];
  const samSees = nextUpdate(sam);
  assert.equal((await flip(host, item)).ok, true);
  const view = await samSees;
  const hostSpot = view.players.find((p) => p.name === "Host")!;
  assert.deepEqual(hostSpot.flipped, [item]);
  // a later, unrelated update still carries it: it lives on the server
  const later = nextUpdate(host);
  await flip(sam, item);
  assert.deepEqual((await later).players.find((p) => p.name === "Host")!.flipped, [item]);
});

test("the server refuses bad flips", async () => {
  const { code, players } = await startedRoom(noTimer, "Sam");
  const host = players[0].client;
  const item = findCategory("animals")!.items[0];
  assert.equal((await flip(host, "Spaceship")).ok, false, "card not on the board");
  assert.equal((await flip(host, 42)).ok, false, "not a string");
  assert.equal((await flip(host, item)).ok, true);
  assert.equal((await flip(host, item)).ok, false, "already flipped (can't flip back up)");
  const late = await connect();
  assert.ok((await join(late, code, "Late")).ok);
  assert.equal((await flip(late, item)).ok, false, "spectators can't flip");
});

test("when the current player leaves, the turn goes to the next seat", async () => {
  const { first, players, clientOf } = await startedRoom(noTimer, "Sam", "Ana");
  const order = first[0].players.map((p) => p.id);
  const turn = first[0].turnPlayerId!;
  const expected = order[(order.indexOf(turn) + 1) % order.length];
  const watcher = players.map((p) => p.client).find((c) => c !== clientOf(turn))!;
  const update = nextUpdate(watcher);
  clientOf(turn).emit("room:leave");
  assert.equal((await update).turnPlayerId, expected);
});

test("a timeout skips to the next player, and Next cancels the old timer", async () => {
  // 50 seconds x TIMER_SCALE 0.01 = 500 ms per turn
  const { first, players, clientOf } = await startedRoom({ ...good, timerSeconds: 50 }, "Sam");
  const host = players[0].client;
  const a = first[0].turnPlayerId!;
  assert.ok(first[0].turnEndsAt, "timer on, so there's a deadline");

  // nobody presses anything: the server skips A after ~500 ms
  const skipped = await nextUpdate(host);
  assert.notEqual(skipped.turnPlayerId, a);
  const b = skipped.turnPlayerId!;

  // B presses Next after 250 ms. If B's old timer weren't cancelled it would
  // fire at 500 ms and skip A too early.
  await wait(250);
  const afterNext = nextUpdate(host);
  assert.equal((await next(clientOf(b))).ok, true);
  const v = await afterNext;
  assert.equal(v.turnPlayerId, a);
  await wait(350); // 600 ms after B's turn began
  const stillA = nextUpdate(host);
  await flip(host, findCategory("animals")!.items[3]); // any action, to get a fresh view
  assert.equal((await stillA).turnPlayerId, a, "the old timer skipped the new player");
});

// ---------- M5: a full match over real sockets ----------

const guess = (c: Client, item: unknown) =>
  new Promise<GuessResult>((resolve) => c.emit("turn:guess", { item } as { item: string }, resolve));
const nextRound = (c: Client) => new Promise<ActionResult>((resolve) => c.emit("round:next", resolve));
const again = (c: Client) => new Promise<ActionResult>((resolve) => c.emit("room:again", resolve));

test("a full 3-round match works, negatives included", async () => {
  const { host, players, first, clientOf } = await startedRoom(noTimer, "Sam", "Ana");
  // latest view of every player, kept up to date
  const views = [...first];
  players.forEach((p, i) => p.client.on("room:update", (v) => (views[i] = v)));
  const ids = first.map((v) => v.youId);
  // a player's real card, read from someone else's view
  const cardOf = (id: string) =>
    views.find((v) => v.youId !== id)!.players.find((p) => p.id === id)!.card!;
  const items = findCategory("animals")!.items;
  // The player who loses every round makes one wrong guess per round.
  const loser = ids[2];
  const expected = new Map(ids.map((id) => [id, 0]));
  const add = (id: string, n: number) => expected.set(id, expected.get(id)! + n);

  for (let round = 1; round <= 3; round++) {
    assert.equal(views[0].round, round);
    assert.equal(views[0].phase, "playing");
    assert.equal((await nextRound(host)).ok, false, "can't skip a round that isn't over");
    let missed = false;
    let place = 0;
    while (views[0].phase === "playing") {
      const turn = views[0].turnPlayerId!;
      const me = clientOf(turn);
      const other = players.map((p) => p.client).find((c) => c !== me)!;
      assert.equal((await guess(other, items[0])).ok, false, "not their turn");
      if (turn !== loser) {
        assert.deepEqual(await guess(me, cardOf(turn)), { ok: true, correct: true });
        add(turn, [15, 8][place++]);
      } else if (!missed) {
        const wrong = items.find((i) => i !== cardOf(turn))!;
        assert.deepEqual(await guess(me, wrong), { ok: true, correct: false });
        add(turn, -3);
        missed = true;
      } else {
        assert.equal((await next(me)).ok, true);
      }
      await wait(20);
      // nobody still guessing is ever sent their own card
      for (const v of views) {
        const mine = v.players.find((p) => p.id === v.youId)!;
        if (v.phase === "playing" && mine.place === null) assert.equal(mine.card, null);
      }
    }
    for (const p of views[0].players) assert.equal(p.points, expected.get(p.id), `round ${round}`);
    if (round < 3) {
      assert.equal(views[0].phase, "roundEnd");
      assert.equal((await nextRound(players[1].client)).ok, false, "host only");
      assert.equal((await nextRound(host)).ok, true);
      await wait(20);
    }
  }

  assert.equal(views[0].phase, "matchEnd");
  assert.ok(expected.get(loser)! <= 0);
  assert.equal((await nextRound(host)).ok, false, "no round 4");
  assert.equal((await again(players[1].client)).ok, false, "host only");
  assert.equal((await again(host)).ok, true);
  await wait(20);
  assert.equal(views[0].phase, "lobby");
  assert.deepEqual(views[0].players.map((p) => p.points), [0, 0, 0]);
});

test("the timer stops when the round ends", async () => {
  const { host, players, first, clientOf } = await startedRoom({ ...good, timerSeconds: 50 }, "Sam");
  const turn = first[0].turnPlayerId!;
  const card = first.find((v) => v.youId !== turn)!.players.find((p) => p.id === turn)!.card!;
  const ended = nextUpdate(host);
  assert.deepEqual(await guess(clientOf(turn), card), { ok: true, correct: true });
  const view = await ended;
  assert.equal(view.phase, "roundEnd");
  assert.equal(view.turnEndsAt, null);
  let extra = 0;
  players[0].client.on("room:update", () => extra++);
  await wait(700); // longer than a 500 ms turn
  assert.equal(extra, 0, "a leftover timer fired after the round");
});

// ---------- M6: chat ----------

const say = (c: Client, payload: unknown) =>
  new Promise<ActionResult>((resolve) => c.emit("chat:send", payload as { text: string }, resolve));
const nextChat = (c: Client) => new Promise<ChatMessage>((resolve) => c.once("chat:message", resolve));

test("a chat message reaches everyone as plain text, under the sender's real name", async () => {
  const { host, guest, code } = await twoPlayerRoom();
  const seen = Promise.all([nextChat(host), nextChat(guest)]);
  const html = "<img src=x onerror=alert(1)>";
  // the fake name must be ignored
  assert.equal((await say(guest, { text: html, name: "Host", playerId: "x" })).ok, true);
  const [a, b] = await seen;
  assert.deepEqual(a, b);
  assert.equal(a.text, html);
  assert.equal(a.name, "Guest");
  assert.notEqual(a.playerId, "x");
  // someone who joins later gets the earlier messages
  const late = await connect();
  const res = await join(late, code, "Late");
  assert.ok(res.ok);
  assert.deepEqual(res.chat, [a]);
});

test("chat stays inside its room", async () => {
  const one = await twoPlayerRoom();
  const two = await twoPlayerRoom();
  let leaked = false;
  two.host.on("chat:message", () => (leaked = true));
  const arrived = nextChat(one.host);
  await say(one.guest, { text: "secret" });
  await arrived;
  await wait(50);
  assert.equal(leaked, false);
});

test("the server refuses bad messages, outsiders and spam", async () => {
  const outsider = await connect();
  assert.equal((await say(outsider, { text: "hi" })).ok, false, "not in a room");
  const { host } = await twoPlayerRoom();
  for (const bad of [null, "hi", {}, { text: 5 }, { text: "  " }, { text: "x".repeat(201) }]) {
    assert.equal((await say(host, bad)).ok, false);
  }
  for (let i = 0; i < 5; i++) assert.equal((await say(host, { text: `m${i}` })).ok, true);
  assert.equal((await say(host, { text: "one too many" })).ok, false);
});
