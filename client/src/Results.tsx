import { useState } from "react";
import type { ActionResult, PublicPlayer, RoomView } from "@card-guess/shared";
import { socket } from "./socket";
import { CardTile } from "./CardTile";

// M5: shown after each round, and after the last one as the final leaderboard.
// Everyone's card is visible here, including yours: the round is over, so the
// server sends it.
export function Results({ view }: { view: RoomView }) {
  const [error, setError] = useState("");
  const final = view.phase === "matchEnd";
  const isHost = view.youId === view.hostId;
  const ranked = [...view.players].sort((a, b) => b.points - a.points);

  const handle = (res: ActionResult) => setError(res.ok ? "" : res.error);
  const next = () => (final ? socket.emit("room:again", handle) : socket.emit("round:next", handle));

  return (
    <div className="results">
      <h2>{final ? "Final leaderboard" : `Round ${view.round} of ${view.settings.rounds} results`}</h2>
      <ol className="ranking">
        {ranked.map((p) => (
          <li key={p.id}>
            <span className="rank">{rankOf(p, ranked)}</span>
            <CardTile item={p.card} size="small" />
            <div className="ranking-who">
              <strong>
                {p.name}
                {p.id === view.youId && <span className="tag you">you</span>}
              </strong>
              <span className="turn-hint">{p.place === null ? "Didn't guess it" : `Guessed #${p.place}`}</span>
            </div>
            <div className="ranking-points">
              <strong>{p.points}</strong>
              <span className="turn-hint">{signed(p.roundPoints)} this round</span>
            </div>
          </li>
        ))}
      </ol>
      {isHost ? (
        <button onClick={next}>{final ? "Play again" : "Next round"}</button>
      ) : (
        <p className="label">Waiting for the host to {final ? "start a new game" : "start the next round"}…</p>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

// 1 + how many players have more points, so a tie shares the same rank.
function rankOf(player: PublicPlayer, all: PublicPlayer[]): number {
  return 1 + all.filter((p) => p.points > player.points).length;
}

function signed(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}
