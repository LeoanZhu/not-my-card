// Everything about rooms that lives ONLY on the server.
// Nothing in this file is sent to a browser directly: buildView() decides
// what each player is allowed to see.
import { randomUUID } from "node:crypto";
import {
  DEFAULT_SETTINGS,
  findCategory,
  type Phase,
  type PublicPlayer,
  type RoomView,
  type Settings,
} from "@card-guess/shared";

export const MIN_PLAYERS = 2; // Start needs at least this many
export const MAX_PLAYERS = 7;
export const MAX_SPECTATORS = 7; // so a room can't be flooded with watchers

export interface Player {
  id: string; // our own id, never changes (survives refresh in M7)
  socketId: string; // current connection, changes on refresh
  name: string;
  points: number; // starts at 0, changes in M5
  // M3: the secret card. null before the game starts and for spectators.
  // This is the ONE field that buildView must hide from its owner.
  card: string | null;
}

export interface Room {
  code: string;
  hostId: string; // a Player.id, NOT a socket id
  players: Player[]; // in join order, so players[0] joined earliest
  // M2
  phase: Phase;
  settings: Settings;
  spectators: Player[]; // joined after Start; they play from the next game
}

// All rooms, looked up by code. In memory: a server restart wipes them.
export const rooms = new Map<string, Room>();

// No 0/O or 1/I/L, so nobody mistypes a code they read off a friend's screen.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 4;

export function newPlayer(socketId: string, name: string): Player {
  return { id: randomUUID(), socketId, name, points: 0, card: null };
}

// A fresh room in the lobby with default settings. The creator is host.
export function newRoom(code: string, host: Player): Room {
  return {
    code,
    hostId: host.id,
    players: [host],
    phase: "lobby",
    settings: { ...DEFAULT_SETTINGS }, // a copy, so rooms never share one object
    spectators: [],
  };
}

// Building blocks:
//   Math.floor(Math.random() * CODE_ALPHABET.length)  -> a random index
//   CODE_ALPHABET[index]                              -> the character there
//   a for loop that adds one character at a time to a string
export function generateCode(): string {
  let result = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    const index = Math.floor(Math.random() * CODE_ALPHABET.length);
    result += CODE_ALPHABET[index];
  }
  return result;
}

export function uniqueCode(): string {
  let code = generateCode();
  while (rooms.has(code)) {
    code = generateCode();
  }
  return code;
}

// Decides what ONE player is allowed to see. This is the only way room data
// leaves the server, so it's the only place the hidden-card rule has to live.
export function buildView(room: Room, playerId: string): RoomView {
  return {
    code: room.code,
    hostId: room.hostId,
    players: room.players.map((p) => toPublic(p, playerId)),
    youId: playerId,
    phase: room.phase,
    settings: room.settings,
    spectators: room.spectators.map((p) => toPublic(p, playerId)),
  };
}

// The safe copy of a player, as seen by the player with id viewerId.
// No socketId, ever.
//
// TODO (Leona) 3: hide the viewer's own card. THIS is the hidden-card rule.
// Return { id, name, points, card } where card is:
//   - null if this player IS the viewer (p.id === viewerId)
//   - otherwise p.card (their real card, or null if none was dealt)
// Building block, the "ternary" (a one-line if/else that gives a value):
//   condition ? valueIfTrue : valueIfFalse
//   e.g.  age >= 18 ? "adult" : "kid"
export function toPublic(p: Player, viewerId: string): PublicPlayer {
  throw new Error("TODO (Leona) 3: toPublic");
}

// Everyone in the room, players and spectators, e.g. for sending views.
export function everyone(room: Room): Player[] {
  return [...room.players, ...room.spectators];
}

//returns string (error) or null (continue)
export function startProblem(room: Room): string | null {
  //room is either in lobby or playing
  if (room.phase !== "lobby") return "The game has already started"
  //If not enough players
  if (room.players.length < MIN_PLAYERS) return "Not enough players"
  //If full room
  if (room.players.length > MAX_PLAYERS) return "Room is full"
  //No category set
  if (room.settings.categoryId === null) return "Category is not set";
  //no timer set
  if (room.settings.timerSeconds === null) return "Timer is not set";
  //success, no problem detected, start the game
  return null;
}

// TODO (Leona) 1: return a shuffled COPY of the list.
// Don't change `items` itself: it's the category's own list, shared by every
// room. Fisher-Yates shuffle, in words:
//   1. make a copy:            const copy = [...items];
//   2. walk i from the LAST index down to 1 (for loop with i--)
//   3. pick a random j from 0 to i:   Math.floor(Math.random() * (i + 1))
//   4. swap copy[i] and copy[j]:      [copy[i], copy[j]] = [copy[j], copy[i]];
//   5. return copy
// <T> means "a list of anything": shuffle works on strings, numbers, etc.
export function shuffle<T>(items: T[]): T[] {
  throw new Error("TODO (Leona) 1: shuffle");
}

// TODO (Leona) 2: deal every player one card, no two the same.
// Your design: shuffle the deck, then deal from the top.
//   1. find the category: findCategory(room.settings.categoryId)
//      categoryId can be null, and findCategory can return undefined. If
//      there's no category, throw an Error (startProblem should have stopped
//      this, so reaching it is a bug).
//   2. const deck = shuffle(category.items)
//   3. player number i gets deck[i]. Hint:
//        room.players.forEach((player, i) => { ... })
//   Spectators don't get a card.
export function dealCards(room: Room): void {
  throw new Error("TODO (Leona) 2: dealCards");
}

// Take a player out of a room.
//   1. remove them from room.players (hint: .filter)
//   2. if nobody is left, delete the room from `rooms`
//   3. otherwise, if they were host, the earliest joiner (players[0]) is host
//   M2: the person leaving might be a spectator, so filter both lists.
//   If the last PLAYER leaves but spectators remain, the game can't go on:
//   the room goes back to the lobby and the spectators become players.
export function removePlayer(room: Room, playerId: string): void {
  room.players = room.players.filter((p) => p.id !== playerId);
  room.spectators = room.spectators.filter((p) => p.id !== playerId);
  if (room.players.length === 0 && room.spectators.length === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.players.length === 0) {
    room.players = room.spectators;
    room.spectators = [];
    room.phase = "lobby";
    // back in the lobby nobody holds a card (spectators never had one)
    for (const p of room.players) p.card = null;
  }
  if (room.hostId === playerId) {
    room.hostId = room.players[0].id;
  }
}
