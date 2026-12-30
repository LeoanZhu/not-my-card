import { CardFace } from "./CardFace";

// One card on YOUR board, standing up in 3D. Flipping it tips it over onto
// its face (CSS rotateX, see .flip-card in index.css), so you see the card
// back. Only the Reset button turns cards up again, all at once.
//
// `flipped` comes from the server's view, never from local state: the card
// turns over when the server says so, which is what makes flips survive a
// refresh.
//
// While you're choosing a guess (`picking`), every card shows its face, even
// ruled-out ones: you may have flipped your own card by mistake.
export function FlipCard({
  item,
  flipped,
  picking,
  picked,
  onClick,
}: {
  item: string;
  flipped: boolean;
  picking: boolean;
  picked: boolean;
  onClick?: () => void; // undefined = just watching
}) {
  const down = flipped && !picking;
  const label = picking ? `Pick ${item}` : flipped ? `${item}, flipped down` : `Flip down ${item}`;
  const looks = [down && "down", picking && flipped && "ruled-out", picked && "picked"].filter(Boolean);

  return (
    <button
      type="button"
      className={["flip-card", ...looks].join(" ")}
      onClick={onClick}
      disabled={down || onClick === undefined}
      aria-label={label}
      aria-pressed={picking ? picked : undefined}
    >
      <span className="flip-inner">
        <span className="flip-face front">
          <CardFace item={item} />
        </span>
        <span className="flip-face back" aria-hidden="true" />
      </span>
    </button>
  );
}
