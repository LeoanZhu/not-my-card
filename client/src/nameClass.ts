// For cards without a picture: smaller text if a word is too long to fit,
// so "SquarePants" isn't split over two lines.
export function nameClass(item: string): string {
  return item.split(/[\s-]+/).some((word) => word.length > 9) ? "tile-noimg long" : "tile-noimg";
}
