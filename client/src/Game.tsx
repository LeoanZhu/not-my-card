import { useEffect, useRef, useState } from "react";
import { pickedCategory, WRONG_GUESS_PENALTY, type ActionResult, type GuessResult, type PublicPlayer, type RoomView } from "@card-guess/shared";
import { socket } from "./socket";
import { CardTile } from "./CardTile";
import { FlipCard } from "./FlipCard";
import { isMuted, playFlip, setMuted } from "./sound";

// The playing screen.
// M3: everyone's cards around the table, your board below.
// M4: whose turn it is + countdown + Next, and flipping cards on your board.
// M5: guessing your card. The results screens are in Results.tsx.
//
// Notice there's no "if it's me, hide it" here. The browser doesn't need to
// hide your card because it never received it: the server sent card: null
// in your spot. Hiding it here would be useless, since anyone can read the
// raw message in DevTools.
//
// The browser also doesn't decide whose turn it is or when time is up. It
// shows what the server says. The countdown is only a display: the server
// has its own timer and skips the turn itself.
export function Game({ view }: { view: RoomView }) {
  const [error, setError] = useState("");
  const category = pickedCategory(view.settings.categoryId, view.customCategory);
  const me = view.players.find((p) => p.id === view.youId); // undefined = spectator
  const turnPlayer = view.players.find((p) => p.id === view.turnPlayerId);
  const myTurn = me !== undefined && view.turnPlayerId === me.id;

  // M4 rule: everyone can see each player's flips. Tap a seat to peek.
  const [peekId, setPeekId] = useState<string | null>(null);
  const peek = view.players.find((p) => p.id === peekId);

  const handle = (res: ActionResult) => setError(res.ok ? "" : res.error);
  const pressNext = () => socket.emit("turn:next", handle);
  // right or wrong, the message everyone sees comes from view.lastGuess
  const guess = (item: string) =>
    socket.emit("turn:guess", { item }, (res: GuessResult) => setError(res.ok ? "" : res.error));
  const flip = (item: string) => socket.emit("card:flip", { item }, handle);

  // Play the flip sound when the SERVER confirms one of my flips, i.e. when
  // my flipped list gets longer.
  const myFlips = me?.flipped.length ?? 0;
  const lastFlips = useRef(myFlips);
  useEffect(() => {
    if (myFlips > lastFlips.current) playFlip();
    lastFlips.current = myFlips;
  }, [myFlips]);

  return (
    <div className="game">
      <TurnBar view={view} turnPlayer={turnPlayer} myTurn={myTurn} isPlayer={me !== undefined} onNext={pressNext} />

      {view.lastGuess && (
        <p className={`last-guess ${view.lastGuess.correct ? "right" : "wrong"}`} role="status">
          {view.lastGuess.correct
            ? `${view.lastGuess.name} guessed ${view.lastGuess.item}. Correct!`
            : `${view.lastGuess.name} guessed ${view.lastGuess.item}. Wrong, -${WRONG_GUESS_PENALTY} points.`}
        </p>
      )}

      {/* only on screen during your turn, so a half-made pick is forgotten when the turn ends */}
      {myTurn && category && <GuessBox items={category.items} flipped={me.flipped} onGuess={guess} />}

      <Table view={view} total={category?.items.length ?? 0} peekId={peekId} onPeek={setPeekId} />

      {peek && category && peek.id !== view.youId && (
        <div className="peek">
          <p className="label">
            {peek.name}'s board: {category.items.length - peek.flipped.length} cards still up
          </p>
          <div className="peek-board">
            {category.items.map((item) => (
              <span key={item} className={peek.flipped.includes(item) ? "peek-item down" : "peek-item"}>
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {category && (
        <>
          <p className="label">
            {me
              ? `Your board: ${category.name}. Tap a card to flip it down once it's ruled out. You can't flip it back.`
              : `The board: ${category.name}`}
          </p>
          <div className="flip-board">
            {category.items.map((item) => (
              <FlipCard
                key={item}
                item={item}
                flipped={me?.flipped.includes(item) ?? false}
                onFlip={me ? () => flip(item) : undefined}
              />
            ))}
          </div>
        </>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}

// Pick a card, then confirm. Two steps, because a wrong guess costs points.
// Flipped cards stay in the list: you can't flip a card back up, so if you
// flipped your own by mistake you must still be able to guess it.
function GuessBox({
  items,
  flipped,
  onGuess,
}: {
  items: readonly string[];
  flipped: string[];
  onGuess: (item: string) => void;
}) {
  const [pick, setPick] = useState("");
  return (
    <div className="guess-box">
      <label>
        Know your card?
        <select value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Pick a card</option>
          {items.map((item) => (
            <option key={item} value={item}>
              {flipped.includes(item) ? `${item} (flipped down)` : item}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => onGuess(pick)} disabled={pick === ""}>
        {pick === "" ? "Guess" : `Guess ${pick}`}
      </button>
      <span className="turn-hint">A wrong guess costs {WRONG_GUESS_PENALTY} points and ends your turn.</span>
    </div>
  );
}

// Whose turn, the countdown, Next and the mute button.
function TurnBar({
  view,
  turnPlayer,
  myTurn,
  isPlayer,
  onNext,
}: {
  view: RoomView;
  turnPlayer: PublicPlayer | undefined;
  myTurn: boolean;
  isPlayer: boolean;
  onNext: () => void;
}) {
  const secondsLeft = useSecondsLeft(view.turnEndsAt);
  const [muted, setMutedState] = useState(isMuted);
  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  return (
    <div className={`turn-bar${myTurn ? " mine" : ""}`}>
      <div className="turn-text">
        <span className="turn-who">{myTurn ? "Your turn!" : `${turnPlayer?.name ?? "Someone"}'s turn`}</span>
        <span className="turn-hint">
          {myTurn ? "Ask your question on the call, then press Next or guess your card." : "Answer their question on the call."}
        </span>
      </div>
      {secondsLeft !== null && (
        <span className={`countdown${secondsLeft <= 10 ? " low" : ""}`} aria-label={`${secondsLeft} seconds left`}>
          {formatTime(secondsLeft)}
        </span>
      )}
      {isPlayer && (
        <button onClick={onNext} disabled={!myTurn}>
          Next
        </button>
      )}
      <button className="secondary icon" onClick={toggleMute} aria-label={muted ? "Turn sound on" : "Mute sound"}>
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
}

// Everyone around an oval table. You sit at the bottom.
function Table({
  view,
  total,
  peekId,
  onPeek,
}: {
  view: RoomView;
  total: number;
  peekId: string | null;
  onPeek: (id: string | null) => void;
}) {
  // rotate the seats so "you" are first, then put seat 0 at the bottom
  const youAt = Math.max(0, view.players.findIndex((p) => p.id === view.youId));
  const seats = [...view.players.slice(youAt), ...view.players.slice(0, youAt)];

  return (
    <div className="oval-wrap">
      <div className="oval-table" aria-hidden="true" />
      {seats.map((p, i) => {
        // angle 90° = bottom of the oval; go round clockwise
        const angle = Math.PI / 2 + (i * 2 * Math.PI) / seats.length;
        const x = 50 + 40 * Math.cos(angle);
        const y = 46 + 34 * Math.sin(angle);
        const left = total - p.flipped.length;
        return (
          <button
            type="button"
            key={p.id}
            className={`seat${p.id === view.turnPlayerId ? " turn" : ""}${p.id === peekId ? " peeking" : ""}`}
            style={{ left: `${x}%`, top: `${y}%` }}
            onClick={() => onPeek(p.id === peekId ? null : p.id)}
            aria-label={`${p.name}: ${left} of ${total} cards left. Show their board.`}
          >
            {/* key: a new card starts fresh, even if the last one had no picture */}
            <CardTile key={p.card} item={p.card} size="small" />
            <div className="seat-name">
              {p.name}
              {p.id === view.youId && <span className="tag you">you</span>}
            </div>
            <div className="seat-left">
              {left} of {total} left
            </div>
            {!p.connected && <div className="seat-away">Reconnecting…</div>}
            {p.place !== null && <div className="seat-done">Guessed #{p.place}</div>}
          </button>
        );
      })}
    </div>
  );
}

// Seconds until the server's deadline, ticking 4 times a second.
// null when the timer is off. This only DISPLAYS time: if a cheater stops
// it, the server still skips their turn on time.
function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  if (endsAt === null) return null;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
