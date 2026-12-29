import { useState } from "react";
import { pickedCategory, type ChatMessage, type RoomView } from "@card-guess/shared";
import { CardArtContext } from "./cardArt";
import { Chat } from "./Chat";
import { Game } from "./Game";
import { Lobby } from "./Lobby";
import { PhotoCredits } from "./PhotoCredits";
import { Results } from "./Results";
import { TopBar } from "./TopBar";

// Everything you see once you're in a room. The server's phase decides which
// screen it is, so every player is always on the same one.
export function Room({
  view,
  chat,
  onLeave,
}: {
  view: RoomView;
  chat: ChatMessage[];
  onLeave: () => void;
}) {
  const isSpectator = view.spectators.some((p) => p.id === view.youId);

  const category = pickedCategory(view.settings.categoryId, view.customCategory);

  // Deal the cards out only when a round starts in front of you. After a refresh
  // mid-round, the game is the first thing this page shows, so nothing is dealt.
  const [sawStart, setSawStart] = useState(false);
  if (!sawStart && view.phase !== "playing") setSawStart(true);

  return (
    <CardArtContext value={category?.art ?? null}>
      <TopBar view={view} />
      {isSpectator && view.phase !== "lobby" && (
        <p className="banner">You're spectating and will play in the next game.</p>
      )}

      {view.phase === "lobby" && <Lobby view={view} />}
      {view.phase === "playing" && <Game view={view} deal={sawStart} />}
      {(view.phase === "roundEnd" || view.phase === "matchEnd") && <Results view={view} />}

      <footer className="room-footer">
        {view.spectators.length > 0 && (
          <span className="label">Watching: {view.spectators.map((p) => p.name).join(", ")}</span>
        )}
        {category && <PhotoCredits category={category} />}
        <button onClick={onLeave} className="secondary small">
          Leave room
        </button>
      </footer>

      <Chat messages={chat} youId={view.youId} />
    </CardArtContext>
  );
}
