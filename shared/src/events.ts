// Event contracts shared by the client and the server.
//
// Socket.IO lets you pass these interfaces as generics, e.g.
//   new Server<ClientToServerEvents, ServerToClientEvents>()
//   io<ServerToClientEvents, ClientToServerEvents>()
// so a typo in an event name or payload becomes a compile error on both sides.
//
// Only put things here that are SAFE to send to a browser. The full Room
// (with socket ids and everyone's secret card) lives in server/src/rooms.ts.

import type { Settings } from "./settings.js";


//a shape named PublicPlayer that other files can import
//safe version of player, no socket id because browser never gets it
export interface PublicPlayer {
    id: string;
    name: string;
    points: number; // shown under each name; scoring starts in M5
    // M3: the card this player was dealt. null in TWO cases:
    //   - it's YOUR card (the server never sends you your own card)
    //   - no card dealt yet (lobby) or you're a spectator
    card: string | null;
  // M4: the cards this player has flipped DOWN on their board (ruled out).
  // Public on purpose (Leona's rule): everyone sees each player's flips and
  // how many cards they have left. Cards left = category size - flipped.length.
  flipped: string[];
}

// M2: "lobby" = host is setting up, "playing" = Start was pressed.
// A room that is playing is locked: new joiners become spectators.
export type Phase = "lobby" | "playing";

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
}

//the sever's answer to create or join
//either it worked -> here is your room or it failed -> here is why
// | means or
// M2: the answer to a host action (change settings, start). Nothing to send
// back on success, because everyone gets a fresh room:update anyway.
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

export type RoomResult =
  | { ok: true; view: RoomView }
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

  "room:create": (payload: { name: string }, ack: (res: RoomResult) => void) => void;
  "room:join": (payload: { code: string; name: string }, ack: (res: RoomResult) => void) => void; 
  "room:leave": () => void;

  // M2, host only. The browser sends the WHOLE settings object every time;
  // the server checks every field and replaces the old settings.
  "room:settings": (settings: Settings, ack: (res: ActionResult) => void) => void;
  // M2, host only. Locks the room. M3: also deals every player a card.
  "room:start": (ack: (res: ActionResult) => void) => void;

  // M4: end your turn. Only works on your own turn.
  "turn:next": (ack: (res: ActionResult) => void) => void;
  // M4: flip one card on your board face down. Any time, but never back up.
  "card:flip": (payload: { item: string }, ack: (res: ActionResult) => void) => void;
}

//messages the server can send
export interface ServerToClientEvents {
  welcome: (payload: { message: string }) => void;
  "room:update": (view: RoomView) => void;
}
