// M10: serves the built web page (client/dist), so the page and the game
// server share one address.
import { readFileSync, readdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
// pictures and fonts are already compressed
const SQUEEZE = new Set([".html", ".js", ".css", ".svg", ".json"]);

interface StaticFile {
  path: string;
  type: string;
  cache: string;
  gzipped?: Buffer;
}

function cacheRule(url: string): string {
  // Vite puts a hash of the contents in these names, so they never change
  if (url.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  // the page names the current assets, so always ask for the latest one
  if (url === "/index.html") return "no-cache";
  return "public, max-age=86400";
}

// The list of files is made once, at startup. A request can only pick from
// the list, so an address like /../server/.env can't reach anything else.
function listFiles(dir: string): Map<string, StaticFile> {
  const files = new Map<string, StaticFile>();
  let entries;
  try {
    entries = readdirSync(dir, { recursive: true, withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return files; // not built: normal with `npm run dev`
    throw err;
  }
  for (const entry of entries) {
    const type = TYPES[extname(entry.name)];
    if (!entry.isFile() || !type) continue;
    const path = join(entry.parentPath, entry.name);
    const url = "/" + relative(dir, path).split(sep).join("/");
    files.set(url, {
      path,
      type,
      cache: cacheRule(url),
      gzipped: SQUEEZE.has(extname(entry.name)) ? gzipSync(readFileSync(path)) : undefined,
    });
  }
  return files;
}

export function staticHandler(dir: string) {
  const files = listFiles(dir);

  return (req: IncomingMessage, res: ServerResponse) => {
    const fail = (status: number, message: string) =>
      res.writeHead(status, { "Content-Type": "text/plain" }).end(message);

    if (req.method !== "GET" && req.method !== "HEAD") return fail(405, "Method not allowed");
    let url: string;
    try {
      url = decodeURIComponent((req.url ?? "/").split("?")[0]);
    } catch {
      return fail(400, "Bad request"); // e.g. a stray % in the address
    }
    const file = files.get(url === "/" ? "/index.html" : url);
    if (!file) return fail(404, "Not found");

    const zip = file.gzipped && /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
    let body: Buffer;
    try {
      body = zip ? file.gzipped! : readFileSync(file.path);
    } catch {
      return fail(404, "Not found"); // deleted since startup, e.g. by a rebuild
    }
    res.writeHead(200, {
      "Content-Type": file.type,
      "Content-Length": body.length,
      "Cache-Control": file.cache,
      "X-Content-Type-Options": "nosniff",
      ...(file.gzipped && { Vary: "Accept-Encoding" }),
      ...(zip && { "Content-Encoding": "gzip" }),
    });
    res.end(req.method === "HEAD" ? undefined : body);
  };
}
