// Card pictures. They are NOT secret: every player's board shows all 24
// cards of the category. Only WHICH card you were dealt is secret, and that
// never leaves the server.
//
// Each picture is a file in client/public/cards/, named after the card:
// lowercase, spaces become dashes. "Ice cream" -> /cards/ice-cream.png.
// The browser shows just the name if a picture is missing. AI-made
// categories don't use these files: see CardArt in categories.ts.

export function cardSlug(item: string): string {
  return item.trim().toLowerCase().replace(/\s+/g, "-");
}

export function cardImageUrl(item: string): string {
  // encoded, because an AI-made card can contain characters like / or ?
  return `/cards/${encodeURIComponent(cardSlug(item))}.png`;
}

// For names with more than letters and spaces in them: "Kai'Sa" -> "kai-sa",
// "KAY/O" -> "kay-o", "Rosé" -> "rose".
export function fileSlug(name: string): string {
  return name
    .normalize("NFD") // é becomes e + an accent, and the accent is dropped
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
