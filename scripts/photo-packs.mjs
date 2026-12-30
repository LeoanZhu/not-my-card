// Downloads the pictures for the photo packs from Wikimedia and writes down who
// made each one, in shared/src/photoArt.ts. Only needed again when the lists
// below change: npm run photo-packs, or for some of them: npm run photo-packs -- fastfood
//
// The pictures are freely licensed, as long as the game shows the credits (it
// does, under "Photo credits").
import { execFile } from "node:child_process";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fileSlug } from "../shared/src/cards.ts"; // not the whole package: it needs the file this makes
import * as saved from "../shared/src/photoArt.ts";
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
  fastfood: {
    "McDonald's": "File:McDonald's Golden Arches.svg", "Burger King": "File:Burger King 2020.svg",
    KFC: "File:KFC 2026 (wordmark).svg", Subway: "File:Subway 2016 logo.svg", Starbucks: "File:Starbucks-wordmark-green.svg",
    "Pizza Hut": "File:Pizza Hut (2019).svg", "Domino's": "File:Dominos pizza logo.svg", "Taco Bell": "File:Taco Bell restaurant in Clemmons, NC, at night.jpg",
    "Wendy's": "File:Wendy's logo 2012.svg", "Chick-fil-A": "File:Chick-fil-A Logo.svg", "Dunkin'": "File:Dunkin' 2022.svg",
    Popeyes: "File:Logo Popeyes en letras.png", "Five Guys": "File:Five Guys logo.svg",
    "In-N-Out": "File:InNOut 2021 logo.svg", "Shake Shack": "File:Shake Shack logo.svg",
    Chipotle: "Chipotle Mexican Grill", "Panda Express": "Panda Express", "Dairy Queen": "File:Dairy Queen logo.svg",
    "Arby's": "File:Arby's logo.svg", Sonic: "File:SONIC New Logo 2020.svg",
    "Jack in the Box": "File:Jack in the Box 2022 logo.svg", "Little Caesars": "File:Little Caesars wordmark.svg",
    "Papa Johns": "File:Papa John's Logo 2019.svg", "Krispy Kreme": "File:Krispy Kreme logo.svg",
  },
  apps: {
    Instagram: "File:Instagram logo 2022.svg", TikTok: "File:Tiktok icon.svg",
    YouTube: "File:YouTube full-color icon (2024).svg", WhatsApp: "File:WhatsApp.svg",
    Facebook: "File:2023 Facebook icon.svg", X: "File:X logo 2023.svg",
    Messenger: "File:Facebook Messenger logo 2020.svg", "Apple Music": "File:Apple Music icon.svg",
    Spotify: "File:Spotify icon.svg", Netflix: "File:Netflix 2015 N logo.svg", Uber: "File:Uber logo 2018.svg",
    "Google Maps": "File:Google Maps icon (2020).svg", Gmail: "File:Gmail icon (2020).svg",
    Pinterest: "File:Pinterest-logo.png", Reddit: "File:Reddit logo.svg",
    Twitch: "File:Twitch Glitch Logo Purple.svg", Amazon: "File:Amazon icon.svg",
    Airbnb: "File:Airbnb Logo Bélo.svg", Duolingo: "File:Duolingo logo (2019).svg",
    Tinder: "File:TinderIcon-2017.svg", ChatGPT: "File:ChatGPT-Logo.svg",
    Zoom: "File:Zoom Communications Logo.svg", PayPal: "File:PayPal.svg", "Cash App": "File:Square Cash app logo.svg",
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

let source = "// Made by scripts/photo-packs.mjs. Don't edit by hand.\n// [card, credit, page, file type if not jpg]\ntype Row = [string, string, string, string?];\n";
const only = process.argv.slice(2);
for (const [list, cards] of Object.entries(LISTS)) {
  if (only.length > 0 && !only.includes(list)) {
    // keep what we have for this one
    const rows = saved[list.toUpperCase()].map((row) => `  ${JSON.stringify(row)},\n`);
    source += `export const ${list.toUpperCase()}: Row[] = [\n${rows.join("")}];\n`;
    continue;
  }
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
    // logos stay PNG: they have see-through backgrounds and are shown whole
    const logo = /\.svg$|logo/i.test(fileFor(title));
    const file = new URL(`${fileSlug(card)}.${logo ? "png" : "jpg"}`, folder);
    await writeFile(file, Buffer.from(await (await get(info.thumburl)).arrayBuffer()));
    // About half arrive as PNG, which is several times bigger. This is the Mac's
    // own picture tool; without it they stay PNG inside, which browsers still show
    if (!logo) await promisify(execFile)("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "80", fileURLToPath(file)]).catch(() => {});
    rows.push(`  ${JSON.stringify([card, `${author}, ${license}`, info.descriptionurl.split("?")[0], ...(logo ? ["png"] : [])])},\n`);
    await wait(300); // Wikimedia asks scripts not to rush
  }
  source += `export const ${list.toUpperCase()}: Row[] = [\n${rows.join("")}];\n`;
  console.log(`${list}: ${rows.length} photos`);
}
await writeFile(new URL("../shared/src/photoArt.ts", import.meta.url), source);
