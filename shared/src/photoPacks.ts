import { fileSlug } from "./cards.js";
import type { Category } from "./categories.js";
import { APPS, FASTFOOD, GROUPS, IDOLS, NBA } from "./photoArt.js";

// Who's in these is decided in scripts/photo-packs.mjs, which also gets the
// photos and their credits.
const pack = (folder: string, name: string, emoji: string, rows: typeof IDOLS, more: Partial<Category> = {}): Category => ({
  id: folder,
  name,
  items: rows.map(([item]) => item),
  art: rows.map(([item, credit, page, type = "jpg"]) => ({
    item,
    emoji,
    photo: { url: `/cards/photos/${folder}/${fileSlug(item)}.${type}`, credit, page },
  })),
  ...more,
});

export const PHOTO_PACKS: Category[] = [
  pack("nba", "NBA players", "🏀", NBA),
  pack("idols", "K-pop female idols", "🎤", IDOLS, { group: "K-pop" }),
  pack("groups", "K-pop groups", "🎶", GROUPS, { group: "K-pop" }),
  pack("fastfood", "Fast food", "🍟", FASTFOOD),
  pack("apps", "Apps", "📱", APPS),
];
