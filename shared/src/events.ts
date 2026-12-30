// Event contracts shared by the client and the server.
//
// Socket.IO lets you pass these interfaces as generics, e.g.
//   new Server<ClientToServerEvents, ServerToClientEvents>()
//   io<ServerToClientEvents, ClientToServerEvents>()
// so a typo in an event name or payload becomes a compile error on both sides.
//
// Only put things here that are SAFE to send to a browser. The full Room
// (with socket ids and everyone's secret card) lives in server/src/rooms.ts.

import type { AccessoryId, AvatarId } from "./avatars.js";
import type { Category } from "./categories.js";
import type { Settings } from "./settings.js";


//a shape named PublicPlayer that other files can import
//safe version of player, no socket id because browser never gets it
export interface PublicPlayer {
    id: string;
    name: string;
    avatar: AvatarId; // the character they picked
    accessory: AccessoryId; // and what it's wearing
    points: number; // shown under each name; the total for the whole match
    // M3: the card this player was dealt. null in TWO cases:
    //   - it's YOUR card and you're still guessing (the server never sends it).
    //     M5: you do get it once you've guessed it or the round is over.
    //   - no card dealt yet (lobby) or you're a spectator
    card: string | null;
  // M4: the cards this player has flipped DOWN on their board (ruled out).
  // Public on purpose (Leona's rule): everyone sees each player's flips and
  // how many cards they have left. Cards left = category size - flipped.length.
  flipped: string[];
  // M5: 1 = guessed first this round, 2 = second... null = hasn't guessed it.
  place: number | null;
  // M5: points won and lost in this round only (already included in points).
  roundPoints: number;
  // M7: false = their connection dropped and the server is holding their seat.
  connected: boolean;
}

// M5: the most recent guess, so everyone sees what happened. A name and not an
// id, so it still reads right if that player leaves.
export interface LastGuess {
  name: string;
  item: string;
  correct: boolean;
}

// M2: "lobby" = host is setting up, "playing" = Start was pressed.
// A room that is playing is locked: new joiners become spectators.
// M5: "roundEnd" = round results, waiting for the host to press Next round.
//     "matchEnd" = final leaderboard, waiting for the host to press Play again.
export type Phase = "lobby" | "playing" | "roundEnd" | "matchEnd";

//each player has their own room view
//everything is identical other than youId (player that is YOU)
export interface RoomView {
    code: string;
    hostId: string;
    players: PublicPlayer[];
    youId: string;
    // M2
    phase: Phase;
    settings: Settings; // everyone sees them, only the host can change them
    spectators: PublicPlayer[]; // joined after Start, play from the next game
  // M4: whose turn it is (a player id), null in the lobby.
  turnPlayerId: string | null;
  // M4: when the current turn runs out, as a timestamp in milliseconds
  // (Date.now() style). null when the timer is off or in the lobby.
  // An END TIME instead of "seconds left", so every browser counts down to
  // the same moment and a message that arrives late doesn't add time.
  turnEndsAt: number | null;
  // M5: which round this is, counting from 1. 0 in the lobby.
  round: number;
  lastGuess: LastGuess | null; // null until someone guesses this round
  // M8: this room's AI-made category, if the host made one.
  customCategory: Category | null;
}

//the sever's answer to create or join
//either it worked -> here is your room or it failed -> here is why
// | means or
// M2: the answer to a host action (change settings, start). Nothing to send
// back on success, because everyone gets a fresh room:update anyway.
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

// M5: ok = the guess was allowed. correct = it was right.
// A wrong guess never says what the card really is.
export type GuessResult =
  | { ok: true; correct: boolean }
  | { ok: false; error: string };

// M6: one chat message. `text` is plain text: never put it in the page as HTML.
export interface ChatMessage {
  id: number; // counts up from 1 in each room
  playerId: string;
  name: string; // the sender's name, so it still reads right after they leave
  text: string;
}

export const MAX_CHAT_LENGTH = 200; // characters in one message
export const CHAT_HISTORY = 100; // messages kept per room, oldest dropped first

// M6: chat = the messages sent before you arrived.
// M7: token = proof that you are this player. It's sent only to you, here, and
// never appears in a RoomView. Whoever has it can take your seat.
export type RoomResult =
  | { ok: true; view: RoomView; chat: ChatMessage[]; token: string }
  | { ok: false; error: string };

//messages the browser can send
//server answers by calling ack with RoomResult
//ack (acknowledgement) is a function the client hands to the server
//along with its message, meaning "call this when you have an answer"
export interface ClientToServerEvents {
  //a event named hello that sends a piece of data called payload
  //the payload describes the data, an object with a message field
  //void meaning the sender doesn't get anything back
  //the client send a event names hello, carrying an object
  //  text message, and it expects nothing back.
  hello: (payload: { message: string }) => void;

  "room:create": (payload: { name: string; avatar?: AvatarId; accessory?: AccessoryId }, ack: (res: RoomResult) => void) => void;
  "room:join": (payload: { code: string; name: string; avatar?: AvatarId; accessory?: AccessoryId }, ack: (res: RoomResult) => void) => void; 
  "room:leave": () => void;
  // M7: take your seat back after a refresh or a dropped connection.
  "room:rejoin": (payload: { code: string; token: string }, ack: (res: RoomResult) => void) => void;

  // M2, host only. The browser sends only what changed (M10); the server adds
  // it to the current settings and checks every field.
  "room:settings": (change: Partial<Settings>, ack: (res: ActionResult) => void) => void;
  // M2, host only. Locks the room. M3: also deals every player a card.
  "room:start": (ack: (res: ActionResult) => void) => void;

  // M4: end your turn. Only works on your own turn.
  "turn:next": (ack: (res: ActionResult) => void) => void;
  // M4: flip one card on your board face down. Any time.
  "card:flip": (payload: { item: string }, ack: (res: ActionResult) => void) => void;

  // Turn all your cards face up again. Any time, only your own board.
  "cards:reset": (ack: (res: ActionResult) => void) => void;

  // M5: guess your own card. Only on your turn, and it ends your turn.
  "turn:guess": (payload: { item: string }, ack: (res: GuessResult) => void) => void;
  // M5, host only. Start the next round from the round results.
  "round:next": (ack: (res: ActionResult) => void) => void;
  // M5, host only. From the final leaderboard back to the lobby, scores reset.
  "room:again": (ack: (res: ActionResult) => void) => void;

  // M8, host only, in the lobby. Ask the AI for a category about this topic.
  // Can take several seconds. On success it's also picked in the settings.
  "category:generate": (payload: { topic: string }, ack: (res: ActionResult) => void) => void;

  // M6: say something. Players and spectators, in any phase.
  "chat:send": (payload: { text: string }, ack: (res: ActionResult) => void) => void;
}

//messages the server can send
export interface ServerToClientEvents {
  welcome: (payload: { message: string }) => void;
  "room:update": (view: RoomView) => void;
  // M6: one new message. Sent on its own, so chatting doesn't resend the game.
  "chat:message": (message: ChatMessage) => void;
  // M7: your seat was taken over by a newer connection, e.g. a duplicated tab.
  "session:replaced": () => void;
}
