import { useState, type CSSProperties } from "react";
import type { PublicPlayer, RoomView } from "@card-guess/shared";
import { Avatar } from "./Avatar";
import { CardTile } from "./CardTile";

// The other players along the far side of the table. You're on the near side,
// where your board is, so you aren't drawn here.
export function Table({ view, items, dealing }: { view: RoomView; items: string[]; dealing: boolean }) {
  // everyone can see each player's flips. Tap a player to look at their board
  const [peekId, setPeekId] = useState<string | null>(null);
  const peek = view.players.find((p) => p.id === peekId);

  // seat order, starting with the player after you
  const youAt = view.players.findIndex((p) => p.id === view.youId);
  const others = [...view.players.slice(youAt + 1), ...view.players.slice(0, Math.max(0, youAt))];

  const turnPlayer = view.players.find((p) => p.id === view.turnPlayerId);
  const myTurn = view.turnPlayerId === view.youId;
  const last = view.lastGuess;

  return (
    <div className={dealing ? "table dealing" : "table"}>
      <div className="cloth" aria-hidden="true" />
      <div className="seats">
        {others.map((p, i) => (
          <Seat
            key={p.id}
            player={p}
            total={items.length}
            isTurn={p.id === view.turnPlayerId}
            dip={dipFor(i, others.length)}
            onPeek={() => setPeekId(p.id === peekId ? null : p.id)}
          />
        ))}
      </div>

      <div className="centre">
        {/* the cards come from here (dealCards.ts). It only shows while they do */}
        <span className="deck" aria-hidden="true" />
        <h2>{myTurn ? "Your turn!" : `${turnPlayer?.name ?? "Someone"}'s turn`}</h2>
        <p className="hint">
          {myTurn ? "Ask a yes or no question out loud, or guess your card." : "Listen, then answer their question out loud."}
        </p>
        {last && (
          <p key={`${last.name}-${last.item}`} className={`last-guess ${last.correct ? "right" : "wrong"}`} role="status">
            {last.name} guessed {last.item}. {last.correct ? "Correct!" : "Wrong!"}
          </p>
        )}
      </div>

      {peek && (
        <div className="peek">
          <div className="peek-head">
            <strong>
              {peek.name}'s board: {items.length - peek.flipped.length} cards still up
            </strong>
            <button className="secondary small" onClick={() => setPeekId(null)}>
              Close
            </button>
          </div>
          <div className="peek-board">
            {items.map((item) => (
              <span key={item} className={peek.flipped.includes(item) ? "peek-item down" : "peek-item"}>
                {item}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// How far down a seat sits, so the row follows the table's edge: 0 in the
// middle, more towards the ends. The edge is an ellipse, hence the square root.
function dipFor(index: number, count: number): number {
  const across = (2 * (index + 1)) / (count + 1) - 1; // -1 left edge, 0 middle, 1 right edge
  return 1 - Math.sqrt(1 - across * across);
}

function Seat({
  player: p,
  total,
  isTurn,
  dip,
  onPeek,
}: {
  player: PublicPlayer;
  total: number;
  isTurn: boolean;
  dip: number;
  onPeek: () => void;
}) {
  const left = total - p.flipped.length;
  return (
    <button
      type="button"
      className={`seat${isTurn ? " turn" : ""}${p.place !== null ? " done" : ""}`}
      style={{ "--dip": dip } as CSSProperties}
      onClick={onPeek}
      aria-label={`${p.name}: ${p.card ?? "no card"}, ${p.points} points, ${left} of ${total} cards left. Show their board.`}
    >
      <SeatTag player={p} isTurn={isTurn} />
      <span className="seat-face">
        <Avatar id={p.avatar} accessory={p.accessory} size={50} mood={p.place === null ? "happy" : "yay"} />
      </span>
      <span className="seat-name">{p.name}</span>
      <span className="seat-points">{p.points} pts</span>
      {/* key: a new card starts fresh, even if the last one had no picture */}
      <CardTile key={p.card} item={p.card} />
      {/* one dot per card on their board, faded once it's flipped down */}
      <span className="dots">
        <span className="dot-grid">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i < left ? "" : "off"} />
          ))}
        </span>
        {left}
      </span>
    </button>
  );
}

function SeatTag({ player: p, isTurn }: { player: PublicPlayer; isTurn: boolean }) {
  if (!p.connected) return <span className="seat-tag away">Reconnecting…</span>;
  if (p.place !== null) {
    return (
      <span className="seat-tag won">
        Guessed it! {p.roundPoints > 0 && "+"}
        {p.roundPoints}
      </span>
    );
  }
  return <span className={isTurn ? "seat-tag" : "seat-tag empty"}>{isTurn && "Asking a question"}</span>;
}
