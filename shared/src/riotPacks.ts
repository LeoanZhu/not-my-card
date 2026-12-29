import { fileSlug } from "./cards.js";
import type { Category } from "./categories.js";

export const CARDS_PER_CATEGORY = 24;

// Every League of Legends champion (173, patch 16.24), every character in
// Teamfight Tactics Set 19, Prismatic Tour (94), and every Valorant agent (30,
// up to Hush). Below, everyone is listed once. The numbers don't divide into
// 24s, so fill() tops up the short packs. The packs are mixed on purpose: if a pack were all tanks,
// "am I a tank?" would be a wasted question.
//
// The pictures come from scripts/riot-pictures.mjs, which explains why they're
// only on some computers.
const LEAGUE = [
  [
    "Ahri", "Jinx", "Yasuo", "Teemo", "Lux", "Garen", "Ezreal", "Ashe", "Annie", "Blitzcrank", "Thresh",
    "Lee Sin", "Vi", "Caitlyn", "Ekko", "Miss Fortune", "Darius", "Amumu", "Akali", "Zed", "Master Yi",
    "Yuumi", "Jhin", "Veigar",
  ],
  [
    "Aatrox", "Aurora", "Camille", "Elise", "Gnar", "Illaoi", "K'Sante", "Kayle", "LeBlanc", "Malphite",
    "Naafiri", "Nocturne", "Pyke", "Renata Glasc", "Sejuani", "Singed", "Swain", "Tristana", "Varus",
    "Volibear", "Yorick", "Zoe",
  ],
  [
    "Akshan", "Azir", "Cassiopeia", "Evelynn", "Gragas", "Irelia", "Kai'Sa", "Kayn", "Leona",
    "Malzahar", "Nami", "Nunu & Willump", "Qiyana", "Renekton", "Senna", "Sion", "Sylas", "Trundle",
    "Vayne", "Warwick", "Yunara", "Zyra",
  ],
  [
    "Alistar", "Bard", "Cho'Gath", "Fiddlesticks", "Graves", "Ivern", "Kalista", "Kennen", "Lillia",
    "Maokai", "Nasus", "Olaf", "Quinn", "Rengar", "Seraphine", "Sivir", "Syndra", "Tryndamere",
    "Vel'Koz", "Wukong", "Zaahen",
  ],
  [
    "Ambessa", "Bel'Veth", "Corki", "Fiora", "Gwen", "Janna", "Karma", "Kha'Zix", "Lissandra", "Mel",
    "Nautilus", "Orianna", "Rakan", "Riven", "Sett", "Skarner", "Tahm Kench", "Twisted Fate", "Vex",
    "Xayah", "Zac",
  ],
  [
    "Anivia", "Brand", "Diana", "Fizz", "Hecarim", "Jarvan IV", "Karthus", "Kindred", "Locke", "Milio",
    "Neeko", "Ornn", "Rammus", "Rumble", "Shaco", "Smolder", "Taliyah", "Twitch", "Viego", "Xerath",
    "Zeri",
  ],
  [
    "Aphelios", "Braum", "Dr. Mundo", "Galio", "Heimerdinger", "Jax", "Kassadin", "Kled", "Lucian",
    "Mordekaiser", "Nidalee", "Pantheon", "Rek'Sai", "Ryze", "Shen", "Sona", "Talon", "Udyr", "Viktor",
    "Xin Zhao", "Ziggs",
  ],
  [
    "Aurelion Sol", "Briar", "Draven", "Gangplank", "Hwei", "Jayce", "Katarina", "Kog'Maw", "Lulu",
    "Morgana", "Nilah", "Poppy", "Rell", "Samira", "Shyvana", "Soraka", "Taric", "Urgot", "Vladimir",
    "Yone", "Zilean",
  ],
];

// Akali is in the set twice, with two different pictures.
const TFT = [
  [
    "Ahri", "Alune", "Ashe", "Braum", "Draven", "Ezreal", "Gragas", "Janna", "K'Sante", "Kayle",
    "Lee Sin", "Lucian", "Mel", "Neeko", "Pyke", "Renata Glasc", "Seraphine", "Sona", "Taric",
    "Tristana", "Vi", "Xayah", "Yunara", "Ziggs",
  ],
  [
    "Akali (K/DA)", "Amumu", "Aurora", "Briar", "Ekko", "Galio", "Graves", "Jax", "Kai'Sa", "Kayn",
    "Leona", "Lulu", "Miss Fortune", "Nidalee", "Qiyana", "Renekton", "Sett", "Swain", "Teemo",
    "Twisted Fate", "Viego", "Yasuo", "Yuumi", "Zoe",
  ],
  [
    "Akali (True Damage)", "Annie", "Bard", "Camille", "Elise", "Garen", "Gwen", "Jhin", "Karthus",
    "Kennen", "Lillia", "Lux", "Mordekaiser", "Nunu & Willump", "Rakan", "Samira", "Shyvana", "Syndra",
    "Thresh", "Varus", "Vladimir", "Yone", "Zac",
  ],
  [
    "Alistar", "Aphelios", "Baron Nashor", "Dr. Mundo", "Evelynn", "Gnar", "Illaoi", "Jinx", "Katarina",
    "Kobuko", "Locke", "Malzahar", "Nasus", "Olaf", "Rell", "Senna", "Smeech", "Taliyah", "Tibbers",
    "Vayne", "Wukong", "Yorick", "Zeri",
  ],
];

// The newest agents are in the second pack.
const VALORANT = [
  [
    "Jett", "Sage", "Phoenix", "Reyna", "Omen", "Viper", "Sova", "Killjoy", "Raze", "Cypher", "Brimstone",
    "Breach", "Skye", "Yoru", "Astra", "KAY/O", "Chamber", "Neon", "Fade", "Harbor", "Gekko", "Deadlock",
    "Iso", "Clove",
  ],
  ["Vyse", "Tejo", "Waylay", "Veto", "Miks", "Hush"],
];

// Tops up every pack to 24 with cards from the first (full) one, taking each
// of those once before using any of them again.
function fill(lists: string[][]): string[][] {
  const spare = lists[0];
  let next = 0;
  return lists.map((list) => {
    const extra = Array.from({ length: CARDS_PER_CATEGORY - list.length }, () => spare[next++ % spare.length]);
    return [...list, ...extra];
  });
}

export function riotPicture(folder: string, name: string): string {
  return `/cards/riot/${folder}/${fileSlug(name)}.png`;
}

const packs = (folder: string, group: string, emoji: string, lists: string[][]): Category[] =>
  fill(lists).map((items, i) => ({
    id: `${folder}-${i + 1}`,
    name: `${group}: pack ${i + 1}`,
    group,
    items,
    art: items.map((item) => ({
      item,
      emoji, // for when the pictures aren't there
      photo: { url: riotPicture(folder, item), credit: "Riot Games", page: "https://developer.riotgames.com" },
    })),
    // the wording Riot asks for
    artCredit:
      "Not My Card isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone " +
      "officially involved in producing or managing Riot Games properties. Riot Games, and all associated " +
      "properties are trademarks or registered trademarks of Riot Games, Inc.",
  }));

export const RIOT_PACKS: Category[] = [
  ...packs("league", "League of Legends", "⚔️", LEAGUE),
  ...packs("tft", "TFT Set 19", "♟️", TFT),
  ...packs("valorant", "Valorant", "🎯", VALORANT),
];
