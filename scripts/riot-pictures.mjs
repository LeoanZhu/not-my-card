// Downloads the League of Legends, TFT and Valorant card pictures to this
// computer. Run it once: npm run riot-pictures
//
// League and TFT come from Riot's official Data Dragon. It has no Valorant, so
// those come from valorant-api.com, a fan site with the pictures from the game.
//
// Riot wants a project that uses these pictures to be registered
// (https://developer.riotgames.com/policies/general). To take them out, delete
// client/public/cards/riot: the cards then show emoji.
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { RIOT_PACKS, riotPicture } from "@card-guess/shared";

// Not "latest": a later patch may drop this TFT set's pictures.
const SITE = "https://ddragon.leagueoflegends.com/cdn/16.24.1";
const PUBLIC = new URL("../client/public/", import.meta.url);
const TWO_AKALIS = { DA_AkaliKDA19: "Akali (K/DA)", DA_Akali_TrueDamage19: "Akali (True Damage)" };

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}
const list = async (file) => Object.values((await (await get(`${SITE}/data/en_US/${file}.json`)).json()).data);

const [champions, tft, { data: agents }] = await Promise.all([
  list("champion"),
  list("tft-champion"),
  get("https://valorant-api.com/v1/agents?isPlayableCharacter=true").then((res) => res.json()),
]);
const sources = {
  league: new Map(champions.map((c) => [c.name, `${SITE}/img/champion/${c.image.full}`])),
  tft: new Map(tft.map((c) => [TWO_AKALIS[c.id] ?? c.name, `${SITE}/img/tft-champion/${c.image.icon}`])),
  valorant: new Map(agents.map((a) => [a.displayName, a.displayIconSmall])),
};

const seen = new Set();
const jobs = Object.entries(sources).flatMap(([folder, pictures]) =>
  RIOT_PACKS.filter((p) => p.id.startsWith(`${folder}-`)).flatMap((p) =>
    // some characters are in two packs, but one download is enough
    p.items
      .filter((name) => !seen.has(riotPicture(folder, name)) && seen.add(riotPicture(folder, name)))
      .map((name) => ({ name, from: pictures.get(name), to: new URL(`.${riotPicture(folder, name)}`, PUBLIC) })),
  ),
);
await Promise.all(Object.keys(sources).map((f) => mkdir(new URL(`cards/riot/${f}/`, PUBLIC), { recursive: true })));

// 12 at a time, to go easy on their servers
const total = jobs.length;
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      if (!job.from) throw new Error(`No picture for ${job.name}`);
      const picture = await get(job.from);
      await writeFile(job.to, Buffer.from(await picture.arrayBuffer()));
    }
  }),
);

// Valorant's are 1024 pixels wide, about half a megabyte each. Shrink them with
// the Mac's own picture tool; on other computers they just stay big.
const agentFiles = [...seen].filter((f) => f.includes("/valorant/")).map((f) => fileURLToPath(new URL(`.${f}`, PUBLIC)));
await promisify(execFile)("sips", ["-Z", "160", ...agentFiles]).catch(() => console.warn("Couldn't shrink the Valorant pictures"));

console.log(`Saved ${total} pictures`);
