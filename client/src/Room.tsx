import { useState, type FormEvent } from "react";
import {
  CATEGORIES,
  MAX_TOPIC_LENGTH,
  ROUND_OPTIONS,
  TIMER_OPTIONS,
  pickedCategory,
  type ActionResult,
  type ChatMessage,
  type PublicPlayer,
  type RoomView,
  type Settings,
} from "@card-guess/shared";
import { socket } from "./socket";
import { CardTile } from "./CardTile";
import { Chat } from "./Chat";
import { Game } from "./Game";
import { Results } from "./Results";

// The screen you see once you're in a room: lobby (host sets up the game)
// or playing (M3: everyone's cards and your board, in Game.tsx).
//
// The browser never decides who is host. It only hides controls for
// non-hosts to keep the page tidy. A cheater could show them again with
// DevTools, which is why the SERVER checks the host on every change.
export function Room({
  view,
  chat,
  onLeave,
}: {
  view: RoomView;
  chat: ChatMessage[];
  onLeave: () => void;
}) {
  const [error, setError] = useState("");

  const isHost = view.youId === view.hostId;
  const isSpectator = view.spectators.some((p) => p.id === view.youId);
  const category = pickedCategory(view.settings.categoryId, view.customCategory);

  // The server answers every host action with ok or an error.
  const handleAction = (res: ActionResult) => setError(res.ok ? "" : res.error);

  // Send the WHOLE settings object with one field changed. The server
  // checks every field and sends everyone the new view.
  const changeSettings = (change: Partial<Settings>) => {
    socket.emit("room:settings", { ...view.settings, ...change }, handleAction);
  };

  const startGame = () => socket.emit("room:start", handleAction);

  const timerIndex = view.settings.timerSeconds === null ? 0 : TIMER_OPTIONS.indexOf(view.settings.timerSeconds);
  const pickTimer = (index: number) => changeSettings({ timerSeconds: TIMER_OPTIONS[index] });

  return (
    <section className={view.phase === "lobby" ? "card wide" : "card wide game-card"}>
      <p className="label">Room code</p>
      <p className="room-code">{view.code}</p>

      {(view.phase === "playing" || (isSpectator && view.phase !== "lobby")) && (
        <p className="banner">
          Round {view.round} of {view.settings.rounds}.{" "}
          {isSpectator
            ? "You're spectating and will play in the next game."
            : "Ask questions on the call to work out your card."}
        </p>
      )}

      {view.phase === "playing" && <Game view={view} />}
      {(view.phase === "roundEnd" || view.phase === "matchEnd") && <Results view={view} />}

      <p className="label">Players ({view.players.length}/7)</p>
      <PlayerList players={view.players} view={view} />

      {view.spectators.length > 0 && (
        <>
          <p className="label">Spectators</p>
          <PlayerList players={view.spectators} view={view} />
        </>
      )}

      {view.phase === "lobby" && (
        <div className="settings">
          <p className="label">Category</p>
          {isHost && view.phase === "lobby" ? (
            <select
              value={view.settings.categoryId ?? ""}
              onChange={(e) => changeSettings({ categoryId: e.target.value })}
            >
              <option value="" disabled>
                Pick a category
              </option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {view.customCategory && (
                <option value={view.customCategory.id}>{view.customCategory.name} (AI)</option>
              )}
            </select>
          ) : (
            <p className="value">{category ? category.name : "Host hasn't picked yet"}</p>
          )}
          {isHost && <TopicForm />}
          {category && (
            <div className="board preview">
              {category.items.map((item) => (
                <CardTile key={item} item={item} size="small" />
              ))}
            </div>
          )}

          <p className="label">Turn timer</p>
          <p className="value">
            {view.settings.timerSeconds === null
              ? "Not picked yet"
              : view.settings.timerSeconds === 0
                ? "Off"
                : `${view.settings.timerSeconds} seconds`}
          </p>
          {isHost && view.phase === "lobby" && (
            <>
              <input
                type="range"
                min={0}
                max={TIMER_OPTIONS.length - 1}
                step={1}
                value={timerIndex}
                onChange={(e) => pickTimer(Number(e.target.value))}
                // so tapping without moving still picks "Off" the first time
                onPointerUp={(e) => pickTimer(Number(e.currentTarget.value))}
              />
              <div className="ticks">
                {TIMER_OPTIONS.map((t) => (
                  <span key={t}>{t === 0 ? "Off" : t}</span>
                ))}
              </div>
            </>
          )}

          <p className="label">Rounds</p>
          {isHost && view.phase === "lobby" ? (
            <div className="row">
              {ROUND_OPTIONS.map((r) => (
                <button
                  key={r}
                  className={r === view.settings.rounds ? "" : "secondary"}
                  onClick={() => changeSettings({ rounds: r })}
                >
                  {r}
                </button>
              ))}
            </div>
          ) : (
            <p className="value">{view.settings.rounds}</p>
          )}
        </div>
      )}

      {isHost && view.phase === "lobby" && <button onClick={startGame}>Start game</button>}
      {!isHost && view.phase === "lobby" && <p className="label">Waiting for the host to start…</p>}

      {error && <p className="error">{error}</p>}

      <button onClick={onLeave} className="secondary">
        Leave room
      </button>

      <Chat messages={chat} youId={view.youId} />
    </section>
  );
}

// M8: type a topic and the server asks the AI for 24 cards about it.
function TopicForm() {
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const generate = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    socket.emit("category:generate", { topic }, (res) => {
      setBusy(false);
      if (res.ok) setTopic("");
      else setError(res.error);
    });
  };

  return (
    <form className="topic-form" onSubmit={generate}>
      <label>
        Or make one with AI
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={MAX_TOPIC_LENGTH}
          placeholder="e.g. 90s cartoons"
          disabled={busy}
        />
      </label>
      <button disabled={busy || topic.trim() === ""}>{busy ? "Making cards…" : "Make cards"}</button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function PlayerList({ players, view }: { players: PublicPlayer[]; view: RoomView }) {
  return (
    <ul className="players">
      {players.map((p) => (
        <li key={p.id}>
          <div>
            {p.name}
            {p.id === view.hostId && <span className="tag">host</span>}
            {p.id === view.youId && <span className="tag you">you</span>}
            {!p.connected && <span className="tag away">reconnecting…</span>}
          </div>
          <div className="points">{p.points} points</div>
        </li>
      ))}
    </ul>
  );
}
