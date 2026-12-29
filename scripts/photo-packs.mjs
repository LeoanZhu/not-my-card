// Downloads the photos for the K-pop and NBA cards from Wikimedia and writes
// down who took each one, in shared/src/photoArt.ts. Only needed again when the
// lists below change: npm run photo-packs
//
// The photos are freely licensed, so unlike Riot's they're part of the project,
// as long as the game shows the credits (it does, under "Photo credits").
import { execFile } from "node:child_process";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fileSlug } from "@card-guess/shared";
import { authorName, plainText } from "../server/src/photos.ts";

// Card name -> English Wikipedia article, or "File:..." for one exact photo.
// Popular in December 2026: K-pop by that month's brand reputation ranking and
// Spotify's monthly listeners, NBA by the MVP ladder and jersey sales.
const LISTS = {
  idols: {
    Jennie: "Jennie (singer)", Rosé: "Rosé (singer)", Lisa: "Lisa (rapper)", Jisoo: "Jisoo",
    Wonyoung: "Jang Won-young", Yujin: "An Yu-jin", Karina: "Karina (South Korean singer)", Winter: "Winter (singer)",
    Woni: "File:RESCENE Woni 261103.jpg", Wonhee: "Wonhee", Nayeon: "Nayeon", Sana: "Sana (singer)",
    Momo: "Momo Hirai", Chaewon: "Kim Chae-won", Sakura: "Sakura Miyawaki", Yuna: "Yuna (singer, born 2003)",
    Hanni: "Hanni (singer)", Sullyoon: "Sullyoon", Taeyeon: "Taeyeon", IU: "IU (singer)",
    Soyeon: "Jeon So-yeon", Joy: "Joy (singer)", Yena: "Choi Ye-na", Hwasa: "Hwasa",
  },
  groups: {
    BTS: "BTS", BLACKPINK: "Blackpink", TWICE: "Twice", "Stray Kids": "Stray Kids",
    SEVENTEEN: "Seventeen (South Korean band)", NewJeans: "NewJeans", aespa: "Aespa", IVE: "Ive (group)",
    "LE SSERAFIM": "Le Sserafim", KATSEYE: "Katseye", ILLIT: "Illit", CORTIS: "Cortis",
    ENHYPEN: "Enhypen", ATEEZ: "Ateez", TXT: "Tomorrow X Together", BABYMONSTER: "Babymonster",
    Hearts2Hearts: "Hearts2Hearts", RESCENE: "Rescene", "i-dle": "I-dle", "Red Velvet": "Red Velvet (group)",
    EXO: "Exo", BIGBANG: "Big Bang (South Korean band)", ITZY: "Itzy", NMIXX: "Nmixx",
  },
  nba: {
    "LeBron James": "LeBron James", "Stephen Curry": "Stephen Curry", "Kevin Durant": "Kevin Durant",
    Giannis: "Giannis Antetokounmpo", "Luka Dončić": "Luka Dončić", "Nikola Jokić": "Nikola Jokić",
    SGA: "Shai Gilgeous-Alexander", Wembanyama: "Victor Wembanyama", "Jayson Tatum": "Jayson Tatum",
    "Anthony Edwards": "Anthony Edwards (basketball)", "Joel Embiid": "Joel Embiid", "Ja Morant": "Ja Morant",
    "Kawhi Leonard": "Kawhi Leonard", "James Harden": "James Harden", "Kyrie Irving": "Kyrie Irving",
    "Devin Booker": "Devin Booker", "Donovan Mitchell": "Donovan Mitchell", "Jalen Brunson": "Jalen Brunson",
    "Tyrese Haliburton": "Tyrese Haliburton", "Cooper Flagg": "Cooper Flagg", "LaMelo Ball": "LaMelo Ball",
    "Anthony Davis": "Anthony Davis", "Jaylen Brown": "Jaylen Brown", "Cade Cunningham": "Cade Cunningham",
  },
};
const WIDTH = 330; // one of Wikimedia's standard sizes

const HEADERS = { "User-Agent": "party-game/1.0" };
async function get(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}
async function ask(titles, params) {
  const search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", titles: titles.join("|"), ...params });
  return (await (await get(`https://en.wikipedia.org/w/api.php?${search}`)).json()).query;
}

let source = "// Made by scripts/photo-packs.mjs. Don't edit by hand.\n// [card, credit, page]\n";
for (const [list, cards] of Object.entries(LISTS)) {
  const titles = Object.values(cards);
  const articles = await ask(titles.filter((t) => !t.startsWith("File:")), {
    prop: "pageimages", piprop: "name", pilimit: "50", pilicense: "free", redirects: "1",
  });
  const fileFor = (title) => {
    if (title.startsWith("File:")) return title;
    const to = articles.redirects?.find((r) => r.from === title)?.to ?? title;
    const name = articles.pages.find((p) => p.title === to)?.pageimage;
    if (!name) throw new Error(`No free photo for ${title}`);
    return `File:${name.replaceAll("_", " ")}`;
  };
  const infos = await ask(titles.map(fileFor), {
    prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: String(WIDTH), iiextmetadatafilter: "Artist|LicenseShortName",
  });

  const folder = new URL(`../client/public/cards/photos/${list}/`, import.meta.url);
  await mkdir(folder, { recursive: true });
  for (const old of await readdir(folder)) await rm(new URL(old, folder)); // someone who left the list
  const rows = [];
  for (const [card, title] of Object.entries(cards)) {
    const info = infos.pages.find((p) => p.title === fileFor(title)).imageinfo[0];
    const license = plainText(info.extmetadata.LicenseShortName?.value);
    if (!license) throw new Error(`No licence for ${card}`);
    const author = authorName(info.extmetadata.Artist?.value);
    const file = new URL(`${fileSlug(card)}.jpg`, folder);
    await writeFile(file, Buffer.from(await (await get(info.thumburl)).arrayBuffer()));
    // About half arrive as PNG, which is several times bigger. This is the Mac's
    // own picture tool; without it they stay PNG inside, which browsers still show
    await promisify(execFile)("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "80", fileURLToPath(file)]).catch(() => {});
    rows.push(`  ${JSON.stringify([card, `${author}, ${license}`, info.descriptionurl.split("?")[0]])},\n`);
    await wait(300); // Wikimedia asks scripts not to rush
  }
  source += `export const ${list.toUpperCase()}: [string, string, string][] = [\n${rows.join("")}];\n`;
  console.log(`${list}: ${rows.length} photos`);
}
await writeFile(new URL("../shared/src/photoArt.ts", import.meta.url), source);
