import { useState, type FormEvent } from "react";
import {
  CATEGORIES,
  MAX_TOPIC_LENGTH,
  ROUND_OPTIONS,
  TIMER_OPTIONS,
  pickedCategory,
  type ActionResult,
  type Category,
  type RoomView,
  type Settings,
} from "@card-guess/shared";
import { Avatar } from "./Avatar";
import { CardTile } from "./CardTile";
import { inviteLink } from "./invite";
import { socket } from "./socket";

// the headings in the category list, each once
const GROUPS = [...new Set(CATEGORIES.flatMap((c) => c.group ?? []))];

const categoryOption = (c: Category) => (
  <option key={c.id} value={c.id}>
    {c.name}
  </option>
);

// Waiting for everyone, while the host sets up the game.
//
// The browser never decides who is host. It only hides controls for
// non-hosts to keep the page tidy. A cheater could show them again with
// DevTools, which is why the SERVER checks the host on every change.
export function Lobby({ view }: { view: RoomView }) {
  const [error, setError] = useState("");

  const isHost = view.youId === view.hostId;
  const { settings } = view;
  const category = pickedCategory(settings.categoryId, view.customCategory);

  // The server answers every host action with ok or an error.
  const handleAction = (res: ActionResult) => setError(res.ok ? "" : res.error);

  // Send only the field that changed. Sending all of them would include old
  // values: online, a second change made before the first one's reply arrives
  // would undo it.
  const changeSettings = (change: Partial<Settings>) => {
    socket.emit("room:settings", change, handleAction);
  };

  const startGame = () => socket.emit("room:start", handleAction);

  const timerIndex = settings.timerSeconds === null ? 0 : TIMER_OPTIONS.indexOf(settings.timerSeconds);
  const pickTimer = (index: number) => changeSettings({ timerSeconds: TIMER_OPTIONS[index] });

  return (
    <section className="card lobby">
      <div className="lobby-side">
        <h2>Game lobby</h2>
        <RoomCode code={view.code} />
        <p className="label">Players ({view.players.length}/7)</p>
        <ul className="players">
          {view.players.map((p) => (
            <li key={p.id}>
              <Avatar id={p.avatar} accessory={p.accessory} size={42} />
              <span className="player-name">{p.name}</span>
              {p.id === view.hostId && <span className="tag">host</span>}
              {p.id === view.youId && <span className="tag you">you</span>}
              {!p.connected && <span className="tag away">reconnecting…</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="settings">
        <p className="label">Category</p>
        {isHost ? (
          <select
            aria-label="Category"
            value={settings.categoryId ?? ""}
            onChange={(e) => changeSettings({ categoryId: e.target.value })}
          >
            <option value="" disabled>
              Pick a category
            </option>
            {CATEGORIES.filter((c) => !c.group).map(categoryOption)}
            {GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {CATEGORIES.filter((c) => c.group === group).map(categoryOption)}
              </optgroup>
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
          <div className="board">
            {category.items.map((item) => (
              <CardTile key={item} item={item} />
            ))}
          </div>
        )}

        <p className="label">Turn timer</p>
        <p className="value">
          {settings.timerSeconds === null
            ? "Not picked yet"
            : settings.timerSeconds === 0
              ? "Off"
              : `${settings.timerSeconds} seconds`}
        </p>
        {isHost && (
          <>
            <input
              type="range"
              aria-label="Turn timer"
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
        {isHost ? (
          <div className="row">
            {ROUND_OPTIONS.map((r) => (
              <button
                key={r}
                className={r === settings.rounds ? "" : "secondary"}
                aria-pressed={r === settings.rounds}
                onClick={() => changeSettings({ rounds: r })}
              >
                {r}
              </button>
            ))}
          </div>
        ) : (
          <p className="value">{settings.rounds}</p>
        )}

        {isHost ? (
          <button className="start" onClick={startGame}>
            Start game
          </button>
        ) : (
          <p className="label">Waiting for the host to start…</p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function RoomCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // the browser said no: the code is on screen to read out anyway
    }
  };
  return (
    <div className="code-box">
      <span className="label">Room code</span>
      <span className="room-code">{code}</span>
      <button className="secondary small" onClick={copy}>
        {copied ? "Copied!" : "Copy invite link"}
      </button>
    </div>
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
