import { useState, type FormEvent } from "react";
import type { RoomResult } from "@card-guess/shared";
import { Avatar } from "./Avatar";
import { AccessoryPicker, AvatarPicker } from "./AvatarPicker";
import { invitedCode } from "./invite";
import { startingAccessory, startingAvatar } from "./savedAvatar";
import { socket } from "./socket";

// The first screen: who you are, then create a room or join a friend's.
export function Home({
  connected,
  error,
  onResult,
}: {
  connected: boolean;
  error: string;
  onResult: (res: RoomResult) => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(invitedCode);
  const [avatar, setAvatar] = useState(startingAvatar);
  const [accessory, setAccessory] = useState(startingAccessory);

  const [invited] = useState(() => code !== "");

  const createRoom = () => {
    socket.emit("room:create", { name, avatar, accessory }, onResult);
  };

  const joinRoom = (e: FormEvent) => {
    e.preventDefault(); // a form normally reloads the page
    socket.emit("room:join", { code, name, avatar, accessory }, onResult);
  };

  return (
    <div className="home">
      <header className="hero">
        <h1>
          Not My{" "}
          <br />
          Card
        </h1>
        <p className="tagline">Ask. Guess. Win.</p>
        <p className="tagline small">Everyone can see your card… except you!</p>
      </header>

      <section className="card">
        <label>
          Your name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            placeholder="e.g. Leona"
          />
        </label>
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <AccessoryPicker avatar={avatar} value={accessory} onChange={setAccessory} />

        {invited ? (
          <p className="invited" role="status">
            You're invited! 💌 Add your name, then press Join.
          </p>
        ) : (
          <>
            <button onClick={createRoom} disabled={!connected}>
              Create a room
            </button>
            <div className="divider">or join a friend</div>
          </>
        )}

        {/* a form, so Enter works after typing the code */}
        <form className="row" onSubmit={joinRoom}>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={4}
            placeholder="CODE"
            aria-label="Room code"
            autoComplete="off"
            className="code-input"
          />
          <button disabled={!connected}>Join</button>
        </form>

        {invited && (
          <>
            <div className="divider">or start your own</div>
            <button className="secondary" onClick={createRoom} disabled={!connected}>
              Create a room
            </button>
          </>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="how">
        <h2>How to play</h2>
        <ol>
          <li>
            <span className="how-art how-card">?</span>
            Get a secret card. Everyone sees it but you.
          </li>
          <li>
            <span className="how-art how-talk">
              <i>Yes?</i>
              <i>No?</i>
            </span>
            Take turns asking yes or no questions on your call.
          </li>
          <li>
            <span className="how-art">🏆</span>
            Guess your card first to win the most points!
          </li>
        </ol>
      </section>

      <div className="peekers" aria-hidden="true">
        <Avatar id="cat" size={150} />
        <Avatar id="bunny" size={150} />
        <Avatar id="blueberry" size={150} />
        <Avatar id="bear" size={150} />
        <Avatar id="chick" size={150} />
      </div>
    </div>
  );
}
