import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { GenerateError, cleanCards, generateCategory, type GeminiConfig } from "./generate.js";

// A pretend Gemini, so tests are free, quick and work offline.
let fake: Server;
let config: GeminiConfig;
const noWiki = { url: "http://localhost:1", timeoutMs: 500 }; // photos have their own tests
let reply: { status: number; body: string; hang?: boolean };
let lastRequest: { key: unknown; body: Record<string, unknown> };

const names = (n: number) => Array.from({ length: n }, (_, i) => `Card ${i + 1}`);
const cards = (n: number) => names(n).map((name) => ({ name, emoji: "🪐", wiki: name }));
const gemini = (text: string) =>
  JSON.stringify({ status: "completed", steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text }] }] });

before(async () => {
  fake = createServer((req, res) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      lastRequest = { key: req.headers["x-goog-api-key"], body: JSON.parse(data) };
      if (!reply.hang) res.writeHead(reply.status).end(reply.body);
    });
  });
  await new Promise<void>((r) => fake.listen(0, r));
  const { port } = fake.address() as AddressInfo;
  config = { apiKey: "test-key", url: `http://localhost:${port}`, model: "m", timeoutMs: 2000 };
});
after(() => {
  fake.closeAllConnections();
  fake.close();
});

const fails = (pattern: RegExp, cfg = config) =>
  assert.rejects(generateCategory("Space", cfg, noWiki), (err) => err instanceof GenerateError && pattern.test(err.message));

test("a good answer becomes a 24-card category named after the topic", async () => {
  reply = { status: 200, body: gemini(JSON.stringify({ items: cards(30) })) };
  const c = await generateCategory("Space", config, noWiki);
  const art = names(24).map((item) => ({ item, emoji: "🪐", photo: null }));
  assert.deepEqual(c, { id: "custom", name: "Space", items: names(24), art }, "still works with Wikipedia down");
  assert.equal(lastRequest.key, "test-key");
  assert.equal(lastRequest.body.input, "Space");
  assert.equal(lastRequest.body.store, false);
});

test("outages, limits and nonsense all become a readable message", async () => {
  reply = { status: 503, body: "secret internal details" };
  await fails(/isn't available/);
  reply = { status: 429, body: "{}" };
  await fails(/limit/);
  reply = { status: 200, body: "<html>" };
  await fails(/isn't available/);
  for (const body of ["null", "{}", gemini("not json"), gemini('{"items":"x"}'), gemini(JSON.stringify({ items: cards(5) }))]) {
    reply = { status: 200, body };
    await fails(/enough cards/);
  }
});

test("a stuck request times out", async () => {
  reply = { status: 200, body: "", hang: true };
  await fails(/isn't available/, { ...config, timeoutMs: 100 });
});

test("an unreachable service and a missing key are handled", async () => {
  await fails(/isn't available/, { ...config, url: "http://localhost:1" });
  await fails(/set up/, { ...config, apiKey: undefined });
  await fails(/set up/, { ...config, apiKey: "" });
});

test("cleanCards drops repeats, blanks, long names and anything without a name", () => {
  const raw = ["Mars", " mars ", "", 5, null, "x".repeat(25), "Milky\n Way"].map((name) => ({ name, emoji: "🪐", wiki: "W" }));
  assert.deepEqual(cleanCards([...raw, "Venus", null]).map((c) => c.name), ["Mars", "Milky Way"]);
  assert.deepEqual(cleanCards("Mars"), []);
});

test("cleanCards keeps a card whose emoji or article title is bad", () => {
  const emojiOf = (emoji: unknown) => cleanCards([{ name: "Mars", emoji }])[0].emoji;
  for (const good of ["🪐", "❤️", "🇯🇵", "👩‍🚀", "👍🏽"]) assert.equal(emojiOf(good), good);
  for (const bad of ["Mars", "<b>", "7", "", "🪐".repeat(9), null, undefined]) assert.equal(emojiOf(bad), "✨");
  const wikiOf = (wiki: unknown) => cleanCards([{ name: "Mars", wiki }])[0].wiki;
  assert.equal(wikiOf("Mars_(planet)"), "Mars (planet)");
  for (const bad of ["Mars|Venus", "", 5, undefined]) assert.equal(wikiOf(bad), "Mars");
});
