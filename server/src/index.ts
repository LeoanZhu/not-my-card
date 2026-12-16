import { createServer } from "node:http";
import { Server } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@card-guess/shared";

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";

const httpServer = createServer();

//socket io server
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: CLIENT_ORIGIN },
});

//server listens for new connections
io.on("connection", (socket) => {
  console.log(`player ${socket.id} connected`);

  //listen to this specific browser
  socket.on("hello", (payload) => {
    //checks if the structure of the message is correct
    if (payload === null || typeof payload !== "object" || typeof payload.message !== "string") {
      console.warn(`player ${socket.id} sent a bad hello`);
      return;
    }
    console.log(`player ${socket.id} said: ${payload.message}`);
    //send this event to whoever is on the other end of this socket
    socket.emit("welcome", { message: "Welcome to Card Guess!" });
  });
  
  socket.on("disconnect", (reason) => {
    console.log(`player ${socket.id} disconnected (${reason})`);
  });
});


httpServer.listen(PORT, () => {
  console.log(`server listening on http://localhost:${PORT}`);
});
