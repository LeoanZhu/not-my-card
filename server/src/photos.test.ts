import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { findPhotos, type WikiConfig } from "./photos.js";

// A pretend Wikipedia: `articles` answers the first request, `files` the second.
let fake: Server;
let config: WikiConfig;
let articles: unknown;
let files: unknown;
let status: number;
let requests: URLSearchParams[];

const thumb = (name: string) => `https://thumb.wikimedia.org/${name}`;
const article = (title: string, file = `${title}.jpg`) => ({ title, thumbnail: { source: thumb(file) }, pageimage: file.replaceAll(" ", "_") });
const file = (name: string, meta: Record<string, string>, descriptionurl = `https://commons.wikimedia.org/${name}`) => ({
  title: `File:${name}`,
  imageinfo: [{ descriptionurl, extmetadata: Object.fromEntries(Object.entries(meta).map(([k, value]) => [k, { value }])) }],
});
const CC = { Artist: "Ann", LicenseShortName: "CC BY 2.0" };

before(async () => {
  fake = createServer((req, res) => {
    const params = new URL(req.url!, "http://x").searchParams;
    requests.push(params);
    res.writeHead(status).end(JSON.stringify(params.get("prop") === "pageimages" ? articles : files));
  });
  await new Promise<void>((r) => fake.listen(0, r));
  config = { url: `http://localhost:${(fake.address() as AddressInfo).port}`, timeoutMs: 2000 };
});
beforeEach(() => {
  status = 200;
  requests = [];
});
after(() => {
  fake.close();
});

test("finds a photo and its credit, following tidied titles and redirects", async () => {
  articles = {
    query: {
      normalized: [{ from: "pop star", to: "Pop star" }],
      redirects: [{ from: "Pop star", to: "Ann Star" }],
      pages: [article("Ann Star"), { title: "No picture" }],
    },
  };
  files = { query: { pages: [file("Ann Star.jpg", { Artist: '<a href="x">Bo &amp; Co</a>', LicenseShortName: "CC BY 2.0" })] } };
  const photos = await findPhotos(["pop star", "No picture"], config);
  assert.deepEqual([...photos], [
    ["pop star", { url: thumb("Ann Star.jpg"), credit: "Bo & Co, CC BY 2.0", page: "https://commons.wikimedia.org/Ann Star.jpg" }],
  ]);
  assert.equal(requests[0].get("pilicense"), "free");
});

test("skips pictures that would be wrong", async () => {
  articles = {
    query: {
      redirects: [
        { from: "Olaf", to: "List of characters", tofragment: "Olaf" },
        { from: "Ed", to: "Ed and Eddy" },
        { from: "Eddy", to: "Ed and Eddy" },
      ],
      pages: [article("List of characters"), article("Ed and Eddy")],
    },
  };
  assert.equal((await findPhotos(["Olaf", "Ed", "Eddy"], config)).size, 0);
  assert.equal(requests.length, 1, "no need to ask for credits");
});

test("skips pictures without a licence, or from another site", async () => {
  articles = { query: { pages: [article("A"), article("B"), { ...article("C"), thumbnail: { source: "https://evil.example/c.jpg" } }] } };
  files = { query: { pages: [file("A.jpg", { Artist: "Ann" }), file("B.jpg", CC, "javascript:alert(1)"), file("C.jpg", CC)] } };
  assert.equal((await findPhotos(["A", "B", "C"], config)).size, 0);
});

test("never throws: outages, nonsense and no connection mean no photos", async () => {
  status = 503;
  assert.equal((await findPhotos(["A"], config)).size, 0);
  status = 200;
  articles = null;
  assert.equal((await findPhotos(["A"], config)).size, 0);
  assert.equal((await findPhotos(["A"], { ...config, url: "http://localhost:1" })).size, 0);
});
