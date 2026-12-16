import { useEffect, useState } from "react";
import { socket } from "./socket";

//flow: page appears -> listeners set up -> connect ->
//server logs it -> connect fires -> status is connected and hello is sent ->
//server logs message and send welcome -> message appears
function App() {
  //state: status starts as not connected yet and welcome starts empty
  //calling setStatus and setWelcome changes the value and makes React redraw the page
  const [status, setStatus] = useState("not connected yet");
  const [welcome, setWelcome] = useState("");

  //Setup: this runs once after the page first appears
  //the [] at the end makes it run only once
  useEffect(() => {
    //when connection happens, change status to connect
    //then send hello to the server 
    const onConnect = () => {
      setStatus("connected");
      socket.emit("hello", { message: "Hi from the browser!" });
    };
    socket.on("connect", onConnect)

    //if connection drops the status update to disconnect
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
      socket.disconnect();
    };
  }, []);

  return (
    <main>
      <h1>Card Guess</h1>
      <p>Status: {status}</p>
      {welcome && <p>Server says: {welcome}</p>}
    </main>
  );
}

export default App;