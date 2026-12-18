// End-to-end checks of the M2 and M3 "done when": the real server, real sockets.
// Starts `src/index.ts` on its own port, connects fake browsers with
// socket.io-client, and tries to cheat.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { io, type Socket } from "socket.io-client";
import type {
  ActionResult,
  ClientToServerEvents,
  RoomResult,
  RoomView,
  ServerToClientEvents,
  Settings,
} from "@card-guess/shared";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const PORT = 3000 + Math.floor(Math.random() * 1000) + 1000;
let server: ChildProcess;
const clients: Client[] = [];

before(async () => {
  server = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    env: { ...process.env, PORT: String(PORT) },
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
    // TODO (Leona) 5: the "done when" checks. `view` is exactly what this
    // player's browser received. Write three asserts:
    //   1. my own spot has no card:  me.card should be null
    //        assert.equal(actual, expected, "message if it fails")
    //   2. every OTHER player's spot has a card (loop over view.players,
    //      skip p.id === view.youId):   assert.ok(p.card, "...")
    //   3. belt and braces: my card's name is nowhere in the raw message.
    //        const myCard = cardOf.get(me.id)!;
    //        JSON.stringify(view) turns the message into one long string;
    //        .includes(`"${myCard}"`) should be false.
    //      (This works because the message only carries the category id;
    //      the browser builds the 24-card board itself from shared/.)
    assert.fail("TODO (Leona) 5: write the checks");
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
