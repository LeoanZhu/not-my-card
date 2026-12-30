import { useState } from "react";
import type { ActionResult, RoomView } from "@card-guess/shared";
import { socket } from "./socket";
import { Avatar } from "./Avatar";
import { CardTile } from "./CardTile";
import { Confetti } from "./Confetti";
import { Dancer } from "./Dancer";
import { Podium } from "./Podium";
import { rankOf } from "./rank";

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
    <section className="card results">
      {final && <Confetti />}
      {final ? (
        <Podium players={ranked} />
      ) : (
        // whoever is ahead does a little dance (several, if they're tied)
        <div className="winners">
          {ranked
            .filter((p) => rankOf(p, ranked) === 1)
            .map((p) => (
              <Dancer key={p.id} id={p.avatar} accessory={p.accessory} />
            ))}
        </div>
      )}
      <h2>{final ? "Final leaderboard" : `Round ${view.round} of ${view.settings.rounds} results`}</h2>
      <ol className="ranking">
        {ranked.map((p) => (
          <li key={p.id} className={rankOf(p, ranked) === 1 ? "winner" : ""}>
            <span className="rank">{final && rankOf(p, ranked) === 1 ? <span role="img" aria-label="1, winner">👑</span> : rankOf(p, ranked)}</span>
            <Avatar id={p.avatar} accessory={p.accessory} size={48} mood={p.place === null ? "happy" : "yay"} />
            <CardTile item={p.card} />
            <div className="ranking-who">
              <strong>
                {p.name}
                {p.id === view.youId && <span className="tag you">you</span>}
                {!p.connected && <span className="tag away">reconnecting…</span>}
              </strong>
              <span className="hint">{p.place === null ? "Didn't guess it" : `Guessed #${p.place}`}</span>
            </div>
            <div className="ranking-points">
              <strong>{p.points}</strong>
              <span className="hint">{signed(p.roundPoints)} this round</span>
            </div>
          </li>
        ))}
      </ol>
      {isHost ? (
        <>
          <button onClick={next}>{final ? "Play again" : "Next round"}</button>
          {final && <p className="hint">You can pick a new category before the next game starts.</p>}
        </>
      ) : (
        <p className="label">Waiting for the host to {final ? "start a new game" : "start the next round"}…</p>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function signed(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}
