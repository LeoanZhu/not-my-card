// Photos for AI-made cards, from Wikipedia. Free and needs no key.
//
// Photos are a bonus: findPhotos never throws. If Wikipedia is down or slow,
// the cards show their emoji instead.
import type { CardPhoto } from "@card-guess/shared";

export interface WikiConfig {
  url: string;
  timeoutMs: number; // for each of the two requests
}

const PHOTO_WIDTH = 250; // one of Wikimedia's standard sizes, so it's already made
const MAX_CREDIT_LENGTH = 80;

interface Renamed {
  from: string;
  to: string;
  tofragment?: string;
}
interface Page {
  title: string;
  thumbnail?: { source: string };
  pageimage?: string;
  imageinfo?: { descriptionurl: string; extmetadata?: Record<string, { value: unknown }> }[];
}
interface Answer {
  query: { normalized?: Renamed[]; redirects?: Renamed[]; pages: Page[] };
}

// Takes article titles, returns the photo for each title that has a usable one.
export async function findPhotos(titles: string[], config: WikiConfig): Promise<Map<string, CardPhoto>> {
  const photos = new Map<string, CardPhoto>();
  try {
    // 1. each article's main picture, only if its licence is free
    const { query } = await ask(config, titles, {
      prop: "pageimages",
      piprop: "thumbnail|name",
      pithumbsize: String(PHOTO_WIDTH),
      pilimit: "50",
      pilicense: "free",
      redirects: "1",
    });
    const pages = new Map(query.pages.map((p) => [p.title, p]));
    const found = new Map<string, Page>();
    for (const title of titles) {
      const page = pages.get(finalTitle(title, query) ?? "");
      if (page?.thumbnail && page.pageimage && isWikimedia(page.thumbnail.source)) found.set(title, page);
    }

    // Two cards on one article means it isn't really about either of them
    const uses = new Map<string, number>();
    for (const page of found.values()) uses.set(page.title, (uses.get(page.title) ?? 0) + 1);
    for (const [title, page] of found) if (uses.get(page.title)! > 1) found.delete(title);
    if (found.size === 0) return photos;

    // 2. who made each picture. Most free licences ask for credit, so a
    // picture we can't credit isn't used
    const fileOf = (page: Page) => `File:${page.pageimage!.replaceAll("_", " ")}`;
    const files = await ask(config, [...new Set([...found.values()].map(fileOf))], {
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiextmetadatafilter: "Artist|LicenseShortName",
    });
    const infos = new Map(files.query.pages.map((p) => [p.title, p.imageinfo?.[0]]));
    for (const [title, page] of found) {
      const info = infos.get(fileOf(page));
      const license = plainText(info?.extmetadata?.LicenseShortName?.value);
      if (!info || !license || !isWikimedia(info.descriptionurl)) continue;
      const author = authorName(info.extmetadata?.Artist?.value);
      photos.set(title, { url: page.thumbnail!.source, credit: `${author}, ${license}`, page: info.descriptionurl });
    }
  } catch (err) {
    console.warn("Wikipedia photos failed:", err instanceof Error ? err.message : err);
  }
  return photos;
}

async function ask(config: WikiConfig, titles: string[], params: Record<string, string>): Promise<Answer> {
  const search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    titles: titles.join("|"), // up to 50 at once
    ...params,
  });
  const res = await fetch(`${config.url}?${search}`, {
    headers: { "User-Agent": "party-game-server/1.0" }, // Wikipedia refuses requests without one
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
  return (await res.json()) as Answer;
}

// Wikipedia tidies titles ("taylor swift" to "Taylor Swift") and follows
// redirects, and lists what it changed. null = it led to a section inside
// another article, e.g. a list of characters, whose picture would be wrong.
function finalTitle(title: string, query: Answer["query"]): string | null {
  const tidy = query.normalized?.find((n) => n.from === title)?.to ?? title;
  const redirect = query.redirects?.find((r) => r.from === tidy);
  if (redirect?.tofragment) return null;
  return redirect?.to ?? tidy;
}

// These addresses go into players' pages, so only accept the ones we expect.
function isWikimedia(address: string): boolean {
  try {
    const { protocol, hostname } = new URL(address);
    return protocol === "https:" && /\.(wikimedia|wikipedia)\.org$/.test(hostname);
  } catch {
    return false;
  }
}

// Commons writes "Unknown author" twice, once for screen readers.
export function authorName(html: unknown): string {
  const name = plainText(html);
  return name === "" || name.startsWith("Unknown author") ? "Unknown author" : name;
}

// The author arrives as HTML, often a link. Keep only the words.
export function plainText(html: unknown): string {
  if (typeof html !== "string") return "";
  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > MAX_CREDIT_LENGTH ? `${text.slice(0, MAX_CREDIT_LENGTH - 1)}…` : text;
}
