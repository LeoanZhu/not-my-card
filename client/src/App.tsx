import { useEffect, useState } from "react";
import { CHAT_HISTORY, type ChatMessage, type RoomResult, type RoomView } from "@card-guess/shared";
import { socket } from "./socket";
import { Room } from "./Room";
import { clearSession, loadSession, saveSession } from "./session";

//flow: page appears -> listeners set up -> connect ->
//server logs it -> connect fires -> status is connected and hello is sent ->
//server logs message and send welcome -> message appears
//
//M1 lobby: no room yet -> type a name -> Create room OR type a code and Join ->
//server answers through the ack -> we save the RoomView -> the room screen shows.
//After that, every "room:update" from the server replaces the saved view.
function App() {
  //state: status starts as not connected yet and welcome starts empty
  //calling setStatus and setWelcome changes the value and makes React redraw the page
  const [status, setStatus] = useState("not connected yet");
  const [welcome, setWelcome] = useState("");

  //the room I'm in, exactly as the server sent it. null = in the lobby
  const [view, setView] = useState<RoomView | null>(null);
  //M7: true while we have a saved seat and are waiting to get it back, so the
  //lobby form doesn't flash up on every refresh
  const [rejoining, setRejoining] = useState(() => loadSession() !== null);
  //M6: the room's chat, oldest first
  const [chat, setChat] = useState<ChatMessage[]>([]);
  //what's typed in the two boxes
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  //last error the server sent back, shown under the form
  const [error, setError] = useState("");

  //Setup: this runs once after the page first appears
  //the [] at the end makes it run only once
  useEffect(() => {
    //when connection happens, change status to connect
    //then send hello to the server
    const onConnect = () => {
      setStatus("connected");
      socket.emit("hello", { message: "Hi from the browser!" });
      //M7: runs after a refresh AND after a dropped connection comes back.
      //Either way the server sees a brand new socket, so ask for our seat
      const session = loadSession();
      if (!session) return;
      socket.emit("room:rejoin", session, (res) => {
        setRejoining(false);
        if (res.ok) {
          setView(res.view);
          setChat(res.chat);
          setError("");
        } else {
          clearSession();
          setView(null);
          setError(res.error);
        }
      });
    };
    socket.on("connect", onConnect)

    //if connection drops the status update to disconnect
    //M7: stay on the game screen. The server holds our seat for a while, and
    //onConnect asks for it back
    const onDisconnect = () => {
      setStatus("disconnected");
    };
    socket.on("disconnect", onDisconnect)

    //when the server sends welcome, save its message into state to appear on screen
    const onWelcome = (payload: { message: string }) => {
      setWelcome(payload.message);
    }
    socket.on("welcome", onWelcome);

    //retrying when there is a connection error
    const onConnectError = () => {
      setStatus("can't reach server, retrying...")
    }
    socket.on("connect_error", onConnectError)

    //someone joined or left: the server sends my updated view
    const onRoomUpdate = (next: RoomView) => {
      setView(next);
    };
    socket.on("room:update", onRoomUpdate);

    //M6: someone said something. Add it, keeping only the latest messages
    const onChatMessage = (message: ChatMessage) => {
      setChat((old) => [...old, message].slice(-CHAT_HISTORY));
    };
    socket.on("chat:message", onChatMessage);

    //M7: this seat was opened somewhere else, so this tab lets go of it
    const onReplaced = () => {
      clearSession();
      setView(null);
      setError("Your game was opened in another tab");
    };
    socket.on("session:replaced", onReplaced);

    //opens the connection, comes after the listeners so events cannot be missed
    socket.connect();

    //function returned from useEffect, runs when component goes away
    //removes every listener it added and closes connection
    //listeners pile up without this and each event would fire multiple times
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("welcome", onWelcome);
      socket.off('connect_error', onConnectError)
      socket.off("room:update", onRoomUpdate);
      socket.off("chat:message", onChatMessage);
      socket.off("session:replaced", onReplaced);
      socket.disconnect();
    };
  }, []);

  //the server's answer to create or join. TypeScript makes us check ok first:
  //res.view only exists when ok is true
  const handleResult = (res: RoomResult) => {
    if (res.ok) {
      setView(res.view);
      setChat(res.chat);
      saveSession({ code: res.view.code, token: res.token });
      setError("");
    } else {
      setError(res.error);
    }
  };

  const createRoom = () => {
    socket.emit("room:create", { name }, handleResult);
  };

  const joinRoom = () => {
    socket.emit("room:join", { code, name }, handleResult);
  };

  const leaveRoom = () => {
    socket.emit("room:leave");
    clearSession();
    setView(null);
  };

  const connected = status === "connected";

  return (
    <main>
      <h1>Card Guess</h1>
      <p className="status">Status: {status}</p>
      {welcome && <p className="status">Server says: {welcome}</p>}

      {view === null && rejoining ? (
        <p className="banner">Getting you back into your game…</p>
      ) : view === null ? (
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

          <button onClick={createRoom} disabled={!connected}>
            Create a room
          </button>

          <div className="divider">or join a friend</div>

          <div className="row">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={4}
              placeholder="CODE"
              className="code-input"
            />
            <button onClick={joinRoom} disabled={!connected}>
              Join
            </button>
          </div>

          {error && <p className="error">{error}</p>}
        </section>
      ) : (
        <>
          {!connected && (
            <p className="banner offline" role="status">
              Connection lost. Reconnecting…
            </p>
          )}
          {/* inert = nothing inside can be clicked. Socket.IO would otherwise
              save up clicks made offline and send them all later */}
          <div inert={!connected} className={connected ? "" : "faded"}>
            <Room view={view} chat={chat} onLeave={leaveRoom} />
          </div>
        </>
      )}
    </main>
  );
}

export default App;
