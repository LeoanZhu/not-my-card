// End-to-end checks of the M2 "done when": the real server, real sockets.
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
