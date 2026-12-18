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
  dealCards,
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

//create room
function hostRoom(socket: GameSocket): Room | null {
  //read and assign roomCode and playerId to variables
  const roomCode = socket.data.roomCode;
  const playerId = socket.data.playerId;
  //if either is missing return null
  if (!roomCode || !playerId) return null;
  //read and assign roomCode to variable
  const room = rooms.get(roomCode)
  //if room doen't exist return null
  if (!room) return null;
  //if the hostId doesn't match the playerId return null
  if (room.hostId !== playerId) return null;
  //creates room 
  return room;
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
    const player = newPlayer(socket.id, name)
    if (room.phase === "lobby") {
      if (room.players.length >= MAX_PLAYERS) return ack({ ok: false, error: "max players reached"});
      room.players.push(player);
    }
    else {
      if (room.spectators.length >= MAX_SPECTATORS) return ack({ ok: false, error: "max spectators reached"})
      room.spectators.push(player)
    }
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

  //checks room settings
  socket.on("room:settings", (payload, ack) => {
    if (typeof ack !== "function") return;
    //uses scoket.data that reutns this player's room if they are the host
    const room = hostRoom(socket);
    //if not host or not room, reject
    if (room === null) return ack({ ok: false, error: "Only the host can change settings"}) 
    //setting lock once the game starts
    if (room.phase !== "lobby") return ack({ ok: false, error: "game in process"})
    //runs a setting field check
    const settings = cleanSettings(payload);
    //if setting is null reject
    if (settings === null) return ack({ ok: false, error: "Invalid settings"})
    //saves the clean settings
    room.settings = settings;
    //tell host the change worked
    ack({ ok: true });
    //update everyone's view
    sendViews(room);
  });

  //run this when the browser presses start
  socket.on("room:start", (ack) => {
    if (typeof ack !== "function") return;
    //reads the room
    const room = hostRoom(socket)
    //if not the host or not in a room, reject
    if (room === null) return ack({ ok: false, error: "only the host can start the game"})
    //returns the reason the game couldn't start
    const problem = startProblem(room);
    //send the reason to the host if there is a reason
    if (problem) return ack({ ok: false, error: problem})
    //start the game, settings are locked
    room.phase = "playing"
    // TODO (Leona) 4: deal every player a secret card here (one line).
    // Why here, after the phase change and BEFORE sendViews()? Think about
    // what each player's first "playing" view would show if you dealt after.
    //tell the host it worked
    ack({ ok: true })
    //update everyone's view
    sendViews(room)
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
