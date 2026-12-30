import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { Server, type DefaultEventsMap, type Socket } from "socket.io";
import {
  MAX_CHAT_LENGTH,
  MAX_TOPIC_LENGTH,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "@card-guess/shared";
import {
  MAX_PLAYERS,
  MAX_SPECTATORS,
  MIN_PLAYERS,
  addChat,
  allowChat,
  applyGuess,
  buildView,
  checkRoundOver,
  everyone,
  findByToken,
  flipProblem,
  guessProblem,
  newPlayer,
  newRoom,
  passTurn,
  playAgain,
  removePlayer,
  rooms,
  startProblem,
  startRound,
  uniqueCode,
  type Room,
} from "./rooms.js";
import { GenerateError, generateCategory, type GeminiConfig } from "./generate.js";
import type { WikiConfig } from "./photos.js";
import { staticHandler } from "./static.js";
import { cleanAccessory, cleanAvatar, cleanChat, cleanCode, cleanName, cleanSettings, cleanTopic } from "./validate.js";

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
// M4: tests set this to e.g. 0.01 so a 50-second turn lasts half a second.
// Always 1 when you play.
const TIMER_SCALE = Number(process.env.TIMER_SCALE ?? 1);
// M7: how long a dropped player's seat is held. Tests make it shorter.
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS ?? 60_000);

// M8: the key comes from server/.env, which git ignores. It stays on the
// server: anything in client/ is readable by every visitor.
const GEMINI: GeminiConfig = {
  apiKey: process.env.GEMINI_API_KEY,
  url: process.env.GEMINI_URL ?? "https://generativelanguage.googleapis.com/v1beta/interactions",
  model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
  timeoutMs: 30_000,
};
// Where photos for AI cards come from. Tests use a pretend one.
const WIKI: WikiConfig = {
  url: process.env.WIKI_URL ?? "https://en.wikipedia.org/w/api.php",
  timeoutMs: 5_000,
};
// Rooms waiting for the AI, so pressing the button twice makes one request.
const generating = new Set<string>();

// socket.data: a small storage box Socket.IO keeps on each socket.
// We remember which room and player this socket is, so "already in a room"
// and "disconnect" can find them without searching every room.
interface SocketData {
  roomCode?: string;
  playerId?: string;
  chatTimes?: number[]; // M6: when this socket sent its latest messages
}

type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

// M10: the built page. Socket.IO answers /socket.io itself; the rest is files.
const CLIENT_DIR = process.env.CLIENT_DIR ?? fileURLToPath(new URL("../../client/dist", import.meta.url));
const httpServer = createServer(staticHandler(CLIENT_DIR));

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

// Start the clock for whoever's turn it is now.
// Called at Start, after Next, after a timeout, and when the current player leaves.
function startTurnTimer(room: Room) {
  // Cancel the OLD turn's timer first, or it would fire later and skip the
  // NEW player partway through their turn.
  stopTurnTimer(room.code);

  const seconds = room.settings.timerSeconds;
  // 0 = timer off: the turn lasts until Next. (null can't happen once the
  // game has started, but the type allows it.)
  if (!seconds) {
    room.turnEndsAt = null;
    return;
  }

  const ms = seconds * 1000 * TIMER_SCALE;
  // the deadline every browser counts down to
  room.turnEndsAt = Date.now() + ms;
  const timer = setTimeout(() => {
    turnTimers.delete(room.code);
    // the room may have closed or gone back to the lobby in the meantime
    if (rooms.get(room.code) !== room || room.phase !== "playing") return;
    // time's up: skip to the next player and give them a full timer
    passTurn(room);
    startTurnTimer(room);
    sendViews(room);
  }, ms);
  turnTimers.set(room.code, timer);
}

// ---------------------------------------------------------------- M7: holding seats
// One countdown per dropped player, by player id.
const graceTimers = new Map<string, ReturnType<typeof setTimeout>>();

// The connection dropped, but the person may be back in a second (a refresh
// looks exactly like this). Keep the seat, tell the others, and only remove
// them if they don't return in time. The game and turn timer carry on.
function holdSeat(socket: GameSocket) {
  const { roomCode, playerId } = socket.data;
  const room = roomCode ? rooms.get(roomCode) : undefined;
  const player = room && everyone(room).find((p) => p.id === playerId);
  if (!room || !player) return;
  player.connected = false;
  graceTimers.set(
    player.id,
    setTimeout(() => {
      graceTimers.delete(player.id);
      removeFromRoom(room, player.id);
    }, RECONNECT_GRACE_MS),
  );
  sendViews(room);
}

//take the socket (connection) of the person who's leaving on purpose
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
  removeFromRoom(room, playerId);
}

// Take a player out for good: they pressed Leave, or their held seat ran out.
function removeFromRoom(room: Room, playerId: string) {
  const roomCode = room.code;
  //M4: remember whose turn it was, to see if the leaver had it
  const turnBefore = room.turnPlayerId;
  //remove the player from the list
  removePlayer(room, playerId);
  //M4: room deleted or no round in progress, so no turns: stop the clock
  //M5: them leaving can also end the round (only one player still guessing)
  if (!rooms.has(roomCode) || room.phase === "lobby" || checkRoundOver(room)) {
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
    socket.emit("welcome", { message: "Welcome to Not My Card!" });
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
    const player = newPlayer(socket.id, name, cleanAvatar(payload.avatar), cleanAccessory(payload.accessory))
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
    ack({ ok:true, view: buildView(room, player.id), chat: room.chat, token: player.token });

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
    // M2: in the lobby you join as a player. Once the game is playing the
    // room is locked, so you join as a spectator instead.
    const player = newPlayer(socket.id, name, cleanAvatar(payload.avatar), cleanAccessory(payload.accessory))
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
    ack({ ok: true, view: buildView(room, player.id), chat: room.chat, token: player.token })
    //send everyone in the room their updated view, so the players
    //already in sees the new player
    sendViews(room);
  });

  // M7: a browser that was here before wants its seat back
  socket.on("room:rejoin", (payload, ack) => {
    if (typeof ack !== "function") return;
    if (socket.data.roomCode) return ack({ ok: false, error: "Already in a room" });
    if (payload === null || typeof payload !== "object") return ack({ ok: false, error: "Bad request" });
    const code = cleanCode(payload.code);
    const room = code ? rooms.get(code) : undefined;
    const player = room && findByToken(room, payload.token);
    // one message for both cases, so guessing tokens teaches nothing
    if (!room || !player) return ack({ ok: false, error: "That game has ended or your seat was given up" });

    // cancel the countdown that would have removed them
    clearTimeout(graceTimers.get(player.id));
    graceTimers.delete(player.id);

    // Is the old connection still open? (A duplicated tab, or a refresh we
    // hear about before the old page's disconnect.) Newest wins. Wiping its
    // notes means its later disconnect can't affect this seat.
    const old = io.sockets.sockets.get(player.socketId);
    if (old) {
      old.data.roomCode = undefined;
      old.data.playerId = undefined;
      old.leave(room.code);
      old.emit("session:replaced");
    }

    // same player, new connection: card, points, flips and turn are untouched
    player.socketId = socket.id;
    player.connected = true;
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    socket.join(room.code);
    ack({ ok: true, view: buildView(room, player.id), chat: room.chat, token: player.token });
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
    //M10: the browser sends only what changed, so add it to the current settings
    if (payload === null || typeof payload !== "object") return ack({ ok: false, error: "Invalid settings"})
    const settings = cleanSettings({ ...room.settings, ...payload }, room.customCategory);
    //if setting is null reject
    if (settings === null) return ack({ ok: false, error: "Invalid settings"})
    //saves the clean settings
    room.settings = settings;
    //tell host the change worked
    ack({ ok: true });
    //update everyone's view
    sendViews(room);
  });

  // M8, host only: ask the AI for a category. The only handler that waits for
  // something outside this server.
  socket.on("category:generate", async (payload, ack) => {
    if (typeof ack !== "function") return;
    const room = hostRoom(socket);
    if (room === null) return ack({ ok: false, error: "Only the host can make a category" });
    if (room.phase !== "lobby") return ack({ ok: false, error: "The game has already started" });
    if (payload === null || typeof payload !== "object") return ack({ ok: false, error: "Bad request" });
    const topic = cleanTopic(payload.topic);
    if (!topic) return ack({ ok: false, error: `Topics must be 1 to ${MAX_TOPIC_LENGTH} characters` });
    if (generating.has(room.code)) return ack({ ok: false, error: "Already making a category" });

    generating.add(room.code);
    try {
      const category = await generateCategory(topic, GEMINI, WIKI);
      // Other events ran while we waited, so check again: the room may have
      // closed, or the game may have started with a different category.
      if (rooms.get(room.code) !== room || room.phase !== "lobby") {
        return ack({ ok: false, error: "The game started before the category was ready" });
      }
      room.customCategory = category;
      room.settings = { ...room.settings, categoryId: category.id };
      ack({ ok: true });
      sendViews(room);
    } catch (err) {
      if (!(err instanceof GenerateError)) console.error(err);
      ack({ ok: false, error: err instanceof GenerateError ? err.message : "Something went wrong" });
    } finally {
      generating.delete(room.code); // runs whether it worked or not
    }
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
    //start round 1: settings are locked, everyone gets a secret card, and
    //a random player goes first
    startRound(room)
    startTurnTimer(room)
    ack({ ok: true })
    //update everyone's view
    sendViews(room)
  });

  // M4: end your turn. Only works on your own turn.
  socket.on("turn:next", (ack) => {
    if (typeof ack !== "function") return;
    const { roomCode, playerId } = socket.data;
    const room = roomCode ? rooms.get(roomCode) : undefined;
    if (!room || room.phase !== "playing") return ack({ ok: false, error: "No game in progress" });
    // playerId comes from socket.data (the server wrote it), never from the
    // browser, so nobody can end someone else's turn
    if (room.turnPlayerId !== playerId) return ack({ ok: false, error: "It's not your turn" });
    passTurn(room);
    startTurnTimer(room);
    ack({ ok: true });
    sendViews(room);
  });

  // M4: flip one of your cards face down. Any time, not only on your turn.
  socket.on("card:flip", (payload, ack) => {
    if (typeof ack !== "function") return;
    const { roomCode, playerId } = socket.data;
    const room = roomCode ? rooms.get(roomCode) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: "You're not in a room" });
    if (payload === null || typeof payload !== "object") return ack({ ok: false, error: "Bad request" });
    const problem = flipProblem(room, playerId, payload.item);
    if (problem) return ack({ ok: false, error: problem });
    // flipProblem already made sure this player exists
    room.players.find((p) => p.id === playerId)!.flipped.push(payload.item);
    ack({ ok: true });
    // flips are public, so everyone gets an update
    sendViews(room);
  });

  // Turn all of your own cards face up again.
  socket.on("cards:reset", (ack) => {
    if (typeof ack !== "function") return;
    const { roomCode, playerId } = socket.data;
    const room = roomCode ? rooms.get(roomCode) : undefined;
    if (!room || room.phase !== "playing") return ack({ ok: false, error: "No game in progress" });
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return ack({ ok: false, error: "Only players can flip cards" });
    player.flipped = [];
    ack({ ok: true });
    sendViews(room);
  });

  // M5: guess your own card. Right or wrong, it ends your turn.
  socket.on("turn:guess", (payload, ack) => {
    if (typeof ack !== "function") return;
    const { roomCode, playerId } = socket.data;
    const room = roomCode ? rooms.get(roomCode) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: "You're not in a room" });
    if (payload === null || typeof payload !== "object") return ack({ ok: false, error: "Bad request" });
    const problem = guessProblem(room, playerId, payload.item);
    if (problem) return ack({ ok: false, error: problem });
    // the server compares the guess with the card; the browser can't, because
    // it doesn't know the card
    const correct = applyGuess(room, playerId, payload.item);
    if (checkRoundOver(room)) {
      stopTurnTimer(room.code);
    } else {
      passTurn(room);
      startTurnTimer(room);
    }
    ack({ ok: true, correct });
    sendViews(room);
  });

  // M5, host only: from the round results to the next round
  socket.on("round:next", (ack) => {
    if (typeof ack !== "function") return;
    const room = hostRoom(socket);
    if (room === null) return ack({ ok: false, error: "Only the host can start the next round" });
    if (room.phase !== "roundEnd") return ack({ ok: false, error: "The round isn't over" });
    if (room.players.length < MIN_PLAYERS) return ack({ ok: false, error: "Not enough players" });
    startRound(room);
    startTurnTimer(room);
    ack({ ok: true });
    sendViews(room);
  });

  // M5, host only: from the final leaderboard back to the lobby
  socket.on("room:again", (ack) => {
    if (typeof ack !== "function") return;
    const room = hostRoom(socket);
    if (room === null) return ack({ ok: false, error: "Only the host can start a new game" });
    if (room.phase !== "matchEnd") return ack({ ok: false, error: "The game isn't over" });
    playAgain(room);
    ack({ ok: true });
    sendViews(room);
  });

  // M6: chat, for players and spectators in any phase
  socket.on("chat:send", (payload, ack) => {
    if (typeof ack !== "function") return;
    const { roomCode, playerId } = socket.data;
    const room = roomCode ? rooms.get(roomCode) : undefined;
    const sender = room && everyone(room).find((p) => p.id === playerId);
    if (!room || !sender) return ack({ ok: false, error: "You're not in a room" });
    if (payload === null || typeof payload !== "object") return ack({ ok: false, error: "Bad request" });
    const text = cleanChat(payload.text);
    if (!text) return ack({ ok: false, error: `Messages must be 1 to ${MAX_CHAT_LENGTH} characters` });
    const times = allowChat(socket.data.chatTimes ?? [], Date.now());
    if (!times) return ack({ ok: false, error: "Too many messages. Wait a few seconds." });
    socket.data.chatTimes = times;
    ack({ ok: true });
    // Everyone gets the same message, so unlike sendViews this can go to the
    // whole room at once.
    io.to(room.code).emit("chat:message", addChat(room, sender, text));
  });

  socket.on("room:leave", () => {
    leaveRoom(socket);
  });

  socket.on("disconnect", (reason) => {
    console.log(`player ${socket.id} disconnected (${reason})`);
    holdSeat(socket);
  });
});


httpServer.listen(PORT, () => {
  console.log(`server listening on http://localhost:${PORT}`);
});
