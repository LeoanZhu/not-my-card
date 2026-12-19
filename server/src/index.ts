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
  flipProblem,
  newPlayer,
  newRoom,
  passTurn,
  removePlayer,
  rooms,
  startProblem,
  startTurns,
  uniqueCode,
  type Room,
} from "./rooms.js";
import { cleanCode, cleanName, cleanSettings } from "./validate.js";

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
// M4: tests set this to e.g. 0.01 so a 50-second turn lasts half a second.
// Always 1 when you play.
const TIMER_SCALE = Number(process.env.TIMER_SCALE ?? 1);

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

// ---------------------------------------------------------------- M4: timer
// One running turn timer per room, by room code. Kept here and not on the
// Room because a timer handle is server plumbing: it can't be sent to a
// browser and has nothing to do with the game's rules.
const turnTimers = new Map<string, ReturnType<typeof setTimeout>>();

// Stop a room's turn timer, if it has one.
function stopTurnTimer(roomCode: string) {
  clearTimeout(turnTimers.get(roomCode));
  turnTimers.delete(roomCode);
}

// TODO (Leona) 7: start the clock for whoever's turn it is now.
// Called at Start, after Next, and when the current player leaves.
// Steps:
//   1. stopTurnTimer(room.code), so the OLD turn's timer can never fire and
//      skip the NEW player
//   2. read room.settings.timerSeconds. If it's 0 (off): set room.turnEndsAt
//      to null and return. No timer, the turn lasts until Next.
//   3. const ms = seconds * 1000 * TIMER_SCALE
//   4. set room.turnEndsAt = Date.now() + ms   (the deadline every browser
//      counts down to)
//   5. const timer = setTimeout(() => { ... }, ms). Inside, when time's up:
//        - turnTimers.delete(room.code)
//        - if the room is gone (rooms.get(room.code) !== room) or not
//          "playing" any more, return
//        - passTurn(room), startTurnTimer(room) for the next player, then
//          sendViews(room)
//   6. turnTimers.set(room.code, timer), so step 1 can find it next time
function startTurnTimer(room: Room) {
  throw new Error("TODO (Leona) 7: startTurnTimer");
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
  //M4: remember whose turn it was, to see if the leaver had it
  const turnBefore = room.turnPlayerId;
  //remove the player from the list
  removePlayer(room, playerId);
  //M4: room deleted or back in the lobby, so no turns: stop the clock
  if (!rooms.has(roomCode) || room.phase !== "playing") {
    stopTurnTimer(roomCode);
  } else if (room.turnPlayerId !== turnBefore) {
    //the leaver had the turn, so the next player gets a full timer
    startTurnTimer(room);
  }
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
    //deal every player a secret card.
    dealCards(room)
    // TODO (Leona) 7 (part 2): pick who goes first and start their clock.
    // Two calls, from rooms.ts and from above.
    ack({ ok: true })
    //update everyone's view
    sendViews(room)
  });

  // TODO (Leona) 5: end your turn (your rule: only on your own turn)
  // Steps:
  //   1. no ack function? return
  //   2. find the room from socket.data.roomCode. Refuse if there isn't one
  //      or it isn't "playing"
  //   3. refuse unless room.turnPlayerId === socket.data.playerId. The id
  //      comes from socket.data (the server wrote it), never the payload,
  //      same as your host check in M2
  //   4. passTurn(room), then startTurnTimer(room) so the next player gets
  //      a full timer
  //   5. ack({ ok: true }), then sendViews(room)
  socket.on("turn:next", (ack) => {
    throw new Error("TODO (Leona) 5: turn:next");
  });

  // TODO (Leona) 6: flip one of your cards face down (any time, your rule)
  // Steps:
  //   1. no ack function? return
  //   2. find the room and playerId from socket.data. Refuse if missing
  //   3. check the payload is an object (it came from the browser)
  //   4. const problem = flipProblem(room, playerId, payload.item). If there
  //      is one, ack it back as the error
  //   5. find the player in room.players and push payload.item onto their
  //      flipped list
  //   6. ack({ ok: true }), then sendViews(room) so everyone sees the flip
  socket.on("card:flip", (payload, ack) => {
    throw new Error("TODO (Leona) 6: card:flip");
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
