import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { staticHandler } from "./static.js";

let root: string;
let server: Server;
let base: string;

before(async () => {
  root = mkdtempSync(join(tmpdir(), "static-"));
  mkdirSync(join(root, "dist/assets"), { recursive: true });
  writeFileSync(join(root, "secret.json"), "secret");
  writeFileSync(join(root, "dist/index.html"), "<h1>game</h1>");
  writeFileSync(join(root, "dist/assets/app-abc.js"), "let a = 1;".repeat(50));
  writeFileSync(join(root, "dist/a photo.jpg"), "jpeg");
  server = createServer(staticHandler(join(root, "dist")));
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(root, { recursive: true });
});

test("the home page is served, also with an invite code in the address", async () => {
  for (const path of ["/", "/?room=ABCD"]) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "<h1>game</h1>");
    assert.equal(res.headers.get("cache-control"), "no-cache");
  }
});

test("scripts are compressed and cached", async () => {
  const res = await fetch(`${base}/assets/app-abc.js`);
  assert.equal(res.headers.get("content-encoding"), "gzip");
  assert.match(res.headers.get("cache-control")!, /immutable/);
  assert.equal(await res.text(), "let a = 1;".repeat(50));
});

test("file names with spaces work, and missing files are a 404", async () => {
  assert.equal((await fetch(`${base}/a%20photo.jpg`)).headers.get("content-type"), "image/jpeg");
  assert.equal((await fetch(`${base}/cards/riot/none.jpg`)).status, 404);
  assert.equal((await fetch(`${base}/%E0%A4%A`)).status, 400);
  assert.equal((await fetch(base, { method: "POST" })).status, 405);
});

test("addresses can't climb out of the folder", async () => {
  // fetch tidies up "..", so send the address exactly as written
  const status = (path: string) =>
    new Promise<number>((resolve) => request(base, { path }, (res) => resolve(res.resume().statusCode!)).end());
  for (const path of ["/../secret.json", "/%2e%2e/secret.json", "/..%2fsecret.json"]) {
    assert.equal(await status(path), 404, path);
  }
});

test("a missing folder isn't an error: the page just isn't built", () => {
  assert.doesNotThrow(() => staticHandler(join(root, "nope")));
});
