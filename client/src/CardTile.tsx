import { CardFace } from "./CardFace";

// One card, face up. `item = null` draws the back of a card with a "?": that's
// how YOUR card looks, because the server never told your browser what it is.
export function CardTile({ item }: { item: string | null }) {
  if (item === null) {
    return (
      <span className="tile hidden-card">
        <span className="tile-mystery">?</span>
        <span className="tile-name">Your card</span>
      </span>
    );
  }
  return (
    <span className="tile">
      <CardFace item={item} />
    </span>
  );
}
