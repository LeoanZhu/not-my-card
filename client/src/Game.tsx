import { findCategory, type RoomView } from "@card-guess/shared";
import { CardTile } from "./CardTile";

// The playing screen (M3): everyone's cards on top, your board below.
//
// Notice there's no "if it's me, hide it" here. The browser doesn't need to
// hide your card because it never received it: the server sent card: null
// in your spot. Hiding it here would be useless, since anyone can read the
// raw message in DevTools.
//
// The 24-card board isn't in the message either. The view only says which
// category (categoryId), and the browser looks the cards up in shared/.
export function Game({ view }: { view: RoomView }) {
  const category = view.settings.categoryId ? findCategory(view.settings.categoryId) : undefined;
  const isSpectator = view.spectators.some((p) => p.id === view.youId);

  return (
    <div className="game">
      <p className="label">{isSpectator ? "Everyone's cards" : "Everyone's cards (yours is hidden)"}</p>
      <div className="table">
        {view.players.map((p) => (
          <div key={p.id} className="seat">
            <CardTile item={p.card} />
            <div className="seat-name">
              {p.name}
              {p.id === view.youId && <span className="tag you">you</span>}
            </div>
          </div>
        ))}
      </div>

      {category && (
        <>
          <p className="label">
            {isSpectator ? `The board: ${category.name}` : `Your board: ${category.name}. One of these is your card.`}
          </p>
          <div className="board">
            {category.items.map((item) => (
              <CardTile key={item} item={item} size="small" />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
