import { fileSlug } from "./cards.js";
import type { Category } from "./categories.js";
import { GROUPS, IDOLS, NBA } from "./photoArt.js";

// Who's in these is decided in scripts/photo-packs.mjs, which also gets the
// photos and their credits.
const pack = (folder: string, name: string, emoji: string, rows: typeof IDOLS, group?: string): Category => ({
  id: folder,
  name,
  group,
  items: rows.map(([item]) => item),
  art: rows.map(([item, credit, page]) => ({
    item,
    emoji,
    photo: { url: `/cards/photos/${folder}/${fileSlug(item)}.jpg`, credit, page },
  })),
});

export const PHOTO_PACKS: Category[] = [
  pack("nba", "NBA players", "🏀", NBA),
  pack("idols", "K-pop female idols", "🎤", IDOLS, "K-pop"),
  pack("groups", "K-pop groups", "🎶", GROUPS, "K-pop"),
];
