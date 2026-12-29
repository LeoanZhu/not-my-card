import { useState } from "react";
import type { RoomView } from "@card-guess/shared";
import { Avatar } from "./Avatar";
import { isMuted, setMuted } from "./sound";
import { formatTime, useSecondsLeft } from "./useSecondsLeft";

// The logo, plus the facts you check during a game: room, round, whose turn
// and how long they have.
export function TopBar({ view }: { view: RoomView }) {
  const [muted, setMutedState] = useState(isMuted);
  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  return (
    <header className="topbar">
      <h1>
        <Avatar id="blueberry" size={44} />
        Not My Card
      </h1>
      {view.phase !== "lobby" && (
        <div className="pills">
          <span className="pill">Room {view.code}</span>
          <span className="pill">
            Round {view.round} of {view.settings.rounds}
          </span>
          {view.phase === "playing" && <TurnPill view={view} />}
          <button className="pill" onClick={toggleMute} aria-label={muted ? "Turn sound on" : "Mute sound"}>
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      )}
    </header>
  );
}

function TurnPill({ view }: { view: RoomView }) {
  const secondsLeft = useSecondsLeft(view.turnEndsAt);
  const name = view.players.find((p) => p.id === view.turnPlayerId)?.name ?? "Someone";
  const who = view.turnPlayerId === view.youId ? "Your turn" : `${name}'s turn`;
  const low = secondsLeft !== null && secondsLeft <= 10;
  return (
    <span className={`pill turn-pill${low ? " low" : ""}`}>
      {who}
      {secondsLeft !== null && ` · ${formatTime(secondsLeft)}`}
    </span>
  );
}
