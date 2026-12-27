import { useState } from "react";
import { cardImageUrl } from "@card-guess/shared";

// M4: one card on YOUR board, standing up in 3D. Flipping it tips it over
// onto its face (CSS rotateX, see .flip-card in index.css), so you see the
// Blueberry Milk card back. There's no flipping back up (Leona's rule), so
// a flipped card isn't a button any more.
//
// `flipped` comes from the server's view, never from local state: the card
// turns over when the server says so, which is what makes flips survive a
// refresh.
export function FlipCard({
  item,
  flipped,
  onFlip,
}: {
  item: string;
  flipped: boolean;
  onFlip?: () => void; // undefined = can't flip (spectators)
}) {
  const [broken, setBroken] = useState(false);
  const canFlip = !flipped && onFlip !== undefined;

  return (
    <button
      type="button"
      className={`flip-card${flipped ? " down" : ""}`}
      onClick={canFlip ? onFlip : undefined}
      disabled={!canFlip}
      aria-label={flipped ? `${item}, flipped down` : `Flip down ${item}`}
    >
      <span className="flip-inner">
        <span className="flip-face front">
          {broken ? (
            <span className="tile-noimg">{item}</span>
          ) : (
            <img src={cardImageUrl(item)} alt="" onError={() => setBroken(true)} />
          )}
          {!broken && <span className="tile-name">{item}</span>}
        </span>
        <span className="flip-face back" aria-hidden="true">
          <span className="back-cloud" />
        </span>
      </span>
    </button>
  );
}
