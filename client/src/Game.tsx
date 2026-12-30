import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  WRONG_GUESS_PENALTY,
  pickedCategory,
  type ActionResult,
  type GuessResult,
  type RoomView,
} from "@card-guess/shared";
import { Avatar } from "./Avatar";
import { CardTile } from "./CardTile";
import { dealCards } from "./dealCards";
import { FlipCard } from "./FlipCard";
import { playFlip } from "./sound";
import { socket } from "./socket";
import { Table } from "./Table";

// The playing screen: the other players around the table, and your own board
// docked below it.
//
// Notice there's no "if it's me, hide it" here. The browser doesn't need to
// hide your card because it never received it: the server sent card: null
// in your spot. Hiding it here would be useless, since anyone can read the
// raw message in DevTools.
//
// The browser also doesn't decide whose turn it is or when time is up. It
// shows what the server says.
export function Game({ view, deal }: { view: RoomView; deal: boolean }) {
  const [error, setError] = useState("");
  const [guessing, setGuessing] = useState(false); // choosing a card to guess
  const [pick, setPick] = useState<string | null>(null);

  const category = pickedCategory(view.settings.categoryId, view.customCategory);
  const items = category?.items ?? [];
  const me = view.players.find((p) => p.id === view.youId); // undefined = spectator
  const myTurn = me !== undefined && view.turnPlayerId === me.id;

  // When your turn starts or ends, forget a half-made guess. (React's way to
  // reset state when something changes: compare with last time while drawing.)
  const [wasMyTurn, setWasMyTurn] = useState(myTurn);
  if (wasMyTurn !== myTurn) {
    setWasMyTurn(myTurn);
    setGuessing(false);
    setPick(null);
  }

  const handle = (res: ActionResult | GuessResult) => setError(res.ok ? "" : res.error);
  const pressNext = () => socket.emit("turn:next", handle);
  const flip = (item: string) => socket.emit("card:flip", { item }, handle);
  const reset = () => socket.emit("cards:reset", handle);
  // right or wrong, the message everyone sees comes from view.lastGuess
  const guess = (item: string) => socket.emit("turn:guess", { item }, handle);
  const stopGuessing = () => {
    setGuessing(false);
    setPick(null);
  };

  // Play the flip sound when the SERVER confirms one of my flips, i.e. when
  // my flipped list changes.
  const myFlips = me?.flipped.length ?? 0;
  const lastFlips = useRef(myFlips);
  useEffect(() => {
    if (myFlips !== lastFlips.current) playFlip();
    lastFlips.current = myFlips;
  }, [myFlips]);

  // This screen appears fresh each round, so "once" here means once a round.
  // A layout effect runs before the browser draws, so the cards are never seen
  // in their places first.
  const game = useRef<HTMLDivElement>(null);
  const [dealing] = useState(deal);
  useLayoutEffect(() => {
    if (dealing && game.current) return dealCards(game.current);
  }, [dealing]);

  return (
    <div className="game" ref={game}>
      <Table view={view} items={items} dealing={dealing} />

      <section className={`panel${myTurn ? " mine" : ""}`} aria-label="Your board">
        <div className="panel-head">
          <div>
            <h2>{guessing ? "Which card are you?" : me ? "Your board" : "The board"}</h2>
            <p className="hint">
              {guessing
                ? `A wrong guess costs ${WRONG_GUESS_PENALTY} points and ends your turn.`
                : me
                  ? `${category?.name} · ${items.length - myFlips} of ${items.length} still face up · tap a card to flip it down`
                  : category?.name}
            </p>
          </div>
          {me && (
            <div className="panel-actions">
              {/* on the far side from Guess, so it isn't pressed by mistake */}
              {!guessing && (
                <button className="secondary reset" onClick={reset} disabled={myFlips === 0} title="Flip all your cards back up">
                  Reset
                </button>
              )}
              {guessing ? (
                <>
                  <button className="secondary" onClick={stopGuessing}>
                    Cancel
                  </button>
                  <button onClick={() => pick && guess(pick)} disabled={pick === null}>
                    {pick === null ? "Pick a card" : `Guess ${pick}`}
                  </button>
                </>
              ) : (
                <>
                  <button className="secondary" onClick={pressNext} disabled={!myTurn}>
                    Next
                  </button>
                  <button onClick={() => setGuessing(true)} disabled={!myTurn}>
                    Guess
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="panel-body">
          {me && (
            <div className="my-card">
              <CardTile key={me.card} item={me.card} />
              <div className="me">
                <Avatar id={me.avatar} accessory={me.accessory} size={34} mood={me.place === null ? "happy" : "yay"} />
                <span>
                  <strong>{me.name}</strong>
                  {me.points} pts
                </span>
              </div>
            </div>
          )}
          <div className="flip-board">
            {items.map((item) => (
              <FlipCard
                key={item}
                item={item}
                flipped={me?.flipped.includes(item) ?? false}
                picking={guessing}
                picked={pick === item}
                onClick={!me ? undefined : guessing ? () => setPick(item) : () => flip(item)}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
