import { createServer } from "node:http";
import { Server, type DefaultEventsMap, type Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@card-guess/shared";
import {
  MAX_PLAYERS,
  MAX_SPECTATORS,
  buildView,
  everyone,
  newPlayer,
  newRoom,
  removePlayer,
  rooms,
  startProblem,
  uniqueCode,
  type Room,
} from "./rooms.js";
import { cleanCode, cleanName, cleanSettings } from "./validate.js";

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
// M2: spectators get a view too, so loop over everyone().
function sendViews(room: Room) {
  for (const player of everyone(room)) {
    io.to(player.socketId).emit("room:update", buildView(room, player.id));
  }
}

//take the socket (connection) of the person who's leaving
function leaveRoom(socket: GameSocket) {
  //read the notes saved on the socket room and player
  const roomCode = socket.data.roomCode
  const playerId = socket.data.playerId
  //if either note is missing, the connection was never in the room
  if (!roomCode || !playerId) return 
  //wipe the notes so the socket counts as not in room
  socket.data.roomCode = undefined
  socket.data.playerId = undefined
  //find the room in the rooms map, if its gone, stop
  const room = rooms.get(roomCode);
  if (!room) return;
  //take the socket out of the broadcast group
  socket.leave(roomCode)
  //remove the player from the list
  removePlayer(room, playerId);
  //if room still exist, send everyone their updated view
  if (rooms.has(roomCode)) sendViews(room);
}

// TODO (Leona) 3: hostRoom
// Every host-only event calls this first. Return the sender's room if the
// sender is its host, otherwise null.
//   1. read roomCode and playerId from socket.data (like leaveRoom does).
//      NEVER from the payload: the browser can type anything there, but
//      socket.data was written by the server when they created or joined.
//   2. if either is missing, return null (not in a room)
//   3. look the room up in `rooms`; if it's gone, return null
//   4. if room.hostId isn't this playerId, return null
//   5. return the room
function hostRoom(socket: GameSocket): Room | null {
  throw new Error("TODO (Leona) 3: hostRoom");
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

  //create a room: when browser sends room:create run this function
  //payload is what the browser sent and ack is the callback 
  socket.on("room:create", (payload, ack) => {
    if (typeof ack !== "function") {
      return;
    }
    //if socket has a room saved, refuse
    if (socket.data.roomCode) {
      return ack({ ok: false, error: "already in a room" })
    }
    //check if payload is an object
    if (payload === null || typeof payload !== "object") {
      return ack({ ok: false, error: "Bad request" })
    }
    //trims name and check length
    const name = cleanName(payload.name)
    //check if name is null
    if (!name) return ack({ ok: false, error: "Name must be 1 to 20 characters" })
    //make the player: new permanent id, current socketId and clean name
    const player = newPlayer(socket.id, name)
    //build the room with the code, creater is the host and the only player
    const room = newRoom(uniqueCode(), player)
    //save the room into rooms map, so others can find it by code
    rooms.set(room.code, room)
    //write on socket, you're this player, in this room
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    //add the socket to broadcast group for this room
    socket.join(room.code);
    //answers scuess with this player's view of the room
    //browser switches to this screen
    ack({ ok:true, view: buildView(room, player.id) });

  });

  //join a room: payload is code, name and ack is callback
  socket.on("room:join", (payload, ack) => {
    //no callback, return
    if (typeof ack !== "function") {
      return;
    }
    //already in a room, return error
    if (socket.data.roomCode) {
      return ack({ ok: false, error: "Already in a room"});
    }
    //check the shape of the payload
    if (payload === null || typeof payload !== "object") {
      return ack({ ok: false, error: "Bad Request" })
    }
    //trim and check length of name, answer with error if bad
    const name = cleanName(payload.name);
    if (!name) return ack({ ok: false, error: "Name must be 1 to 20 characters" });
    //trim and uppercase the code and check length
    const code = cleanCode(payload.code)
    if (!code) return ack({ ok: false, error: "incorrect code"})
    //lookup room in the rooms map by code
    const room = rooms.get(code);
    if (!room) return ack({ ok: false, error: "Room not found" });
    //.some ask "does any player match" case is included 
    //M2: check spectators too, so everyone() has unique names
    if (everyone(room).some((p) => p.name.toLowerCase() === name.toLowerCase())) return ack({ ok: false, error: "name taken"}); 
    // TODO (Leona) 4: join as a player OR a spectator
    // This is still your M1 code. Change it so that:
    //   - in the "lobby" phase: same as M1 (max-players check, push to players)
    //   - once the game is "playing": the room is locked, so push the new
    //     person to room.spectators instead, refusing if there are already
    //     MAX_SPECTATORS of them
    // Hint: an if/else on room.phase. The 7-player limit only applies to the
    // lobby branch.
    if (room.players.length >= MAX_PLAYERS) return ack({ ok: false, error: "max player reached"});
    const player = newPlayer(socket.id, name)
    room.players.push(player);
    //remember on the socket, roomCode and playerId and then join broadcast group
    socket.data.roomCode =room.code;
    socket.data.playerId = player.id;
    socket.join(room.code)
    //answer sucess, with the view
    ack({ ok: true, view: buildView(room, player.id)})
    //send everyone in the room their updated view, so the players
    //already in sees the new player
    sendViews(room);
  });

  // TODO (Leona) 5: the host changes the settings
  // payload is the WHOLE settings object. Steps, each refusal with ack({ ok: false, error }):
  //   1. no ack function -> just return (same as M1)
  //   2. hostRoom(socket) is null -> refuse ("Only the host can change settings")
  //   3. room.phase isn't "lobby" -> refuse (settings lock at Start)
  //   4. cleanSettings(payload) is null -> refuse ("Invalid settings")
  //   5. save the clean settings on the room, ack({ ok: true }),
  //      and sendViews(room) so everyone sees the change
  // This is the M2 "done when": a non-host edit and a bad setting are both rejected.
  socket.on("room:settings", (payload, ack) => {
    if (typeof ack !== "function") return;
    ack({ ok: false, error: "TODO (Leona) 5: room:settings" });
  });

  // TODO (Leona) 6: the host presses Start
  // No payload, only ack. Steps:
  //   1. no ack function -> return
  //   2. hostRoom(socket) is null -> refuse
  //   3. startProblem(room) returns a reason -> refuse with that reason
  //   4. set room.phase to "playing", ack({ ok: true }), sendViews(room)
  socket.on("room:start", (ack) => {
    if (typeof ack !== "function") return;
    ack({ ok: false, error: "TODO (Leona) 6: room:start" });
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
