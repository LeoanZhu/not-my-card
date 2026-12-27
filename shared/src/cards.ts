// Card pictures. They are NOT secret: every player's board shows all 24
// cards of the category. Only WHICH card you were dealt is secret, and that
// never leaves the server.
//
// Each picture is a file in client/public/cards/, named after the card:
// lowercase, spaces become dashes. "Ice cream" -> /cards/ice-cream.png.
// The browser shows just the name if a picture is missing (e.g. a custom
// AI category in M8).

export function cardSlug(item: string): string {
  return item.trim().toLowerCase().replace(/\s+/g, "-");
}

export function cardImageUrl(item: string): string {
  // encoded, because an AI-made card can contain characters like / or ?
  return `/cards/${encodeURIComponent(cardSlug(item))}.png`;
}
