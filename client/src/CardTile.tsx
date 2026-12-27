import { useState } from "react";
import { cardImageUrl } from "@card-guess/shared";

// One card: a picture with the name under it. If the picture is missing
// (e.g. a custom category later), it shows just the name.
// `item = null` draws a face-down "?" card: that's how YOUR card looks,
// because the server never told your browser what it is.
export function CardTile({ item, size = "normal" }: { item: string | null; size?: "normal" | "small" }) {
  const [broken, setBroken] = useState(false);

  if (item === null) {
    return (
      <div className={`tile ${size} hidden-card`}>
        <div className="tile-mystery">?</div>
        <div className="tile-name">Your card</div>
      </div>
    );
  }

  return (
    <div className={`tile ${size}`}>
      {broken ? (
        <div className="tile-noimg">{item}</div>
      ) : (
        <img src={cardImageUrl(item)} alt="" onError={() => setBroken(true)} />
      )}
      {!broken && <div className="tile-name">{item}</div>}
    </div>
  );
}
