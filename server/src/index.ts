import { createServer } from "node:http";
import { Server, type DefaultEventsMap, type Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@card-guess/shared";
import {
  MAX_PLAYERS,
  buildView,
  newPlayer,
  removePlayer,
  rooms,
  uniqueCode,
  type Room,
} from "./rooms.js";
import { cleanCode, cleanName } from "./validate.js";

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";

// socket.data: a small storage box Socket.IO keeps on each socket.
// We remember which room and player this socket is, so "already in a room"
// and "disconnect" can find them without searching every room.
interface SocketData {
  roomCode?: string;
  playerId?: string;
}

type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

const httpServer = createServer();

//socket io server
const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>(httpServer, {
  cors: { origin: CLIENT_ORIGIN },
});

// Send every player in the room THEIR OWN view, one socket at a time.
// We can't use io.to(code).emit(...) because each view has a different youId
// (and in M3, a different hidden card).
function sendViews(room: Room) {
  for (const player of room.players) {
    io.to(player.socketId).emit("room:update", buildView(room, player.id));
  }
}

// Used by both "room:leave" and "disconnect".
// TODO (Leona) 8:
//   1. read roomCode and playerId from socket.data. If either is missing,
//      this socket isn't in a room: return.
//   2. clear both from socket.data, and socket.leave(roomCode)
//   3. find the room in `rooms` and call removePlayer
//   4. if the room still exists, sendViews so everyone left sees the new list
function leaveRoom(socket: GameSocket) {
  void socket;
}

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

  // TODO (Leona) 6: create a room. Steps, in this order:
  //   1. if ack isn't a function, return (a bad client may not send one)
  //   2. if socket.data.roomCode is set: ack an "already in a room" error
  //   3. check payload is a non-null object, then name = cleanName(payload.name)
  //      if it's null: ack an error
  //   4. player = newPlayer(socket.id, name)
  //      room = { code: uniqueCode(), hostId: player.id, players: [player] }
  //      rooms.set(room.code, room)
  //   5. save room.code and player.id on socket.data, socket.join(room.code)
  //   6. ack({ ok: true, view: buildView(room, player.id) })
  // Tip: `return ack({ ok: false, error: "..." })` answers and stops in one line.
  socket.on("room:create", (payload, ack) => {
    void payload;
    void ack;
  });

  // TODO (Leona) 7: join a room. Same start as create (steps 1 to 3), then:
  //   - code = cleanCode(payload.code), then look up the room. Not found: error
  //   - room has MAX_PLAYERS already: error
  //   - name already used in this room, ignoring case: error
  //     (hint: room.players.some(...) and .toLowerCase())
  //   - make the player, push them into room.players, save socket.data,
  //     socket.join, ack the view
  //   - sendViews(room) so everyone already there sees the new player
  socket.on("room:join", (payload, ack) => {
    void payload;
    void ack;
  });

  socket.on("room:leave", () => {
    leaveRoom(socket);
  });

  socket.on("disconnect", (reason) => {
    console.log(`player ${socket.id} disconnected (${reason})`);
    leaveRoom(socket);
  });
});


httpServer.listen(PORT, () => {
  console.log(`server listening on http://localhost:${PORT}`);
});
