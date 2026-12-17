// Everything about rooms that lives ONLY on the server.
// Nothing in this file is sent to a browser directly: buildView() decides
// what each player is allowed to see.
import { randomUUID } from "node:crypto";
import {
  DEFAULT_SETTINGS,
  type Phase,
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
  return { id: randomUUID(), socketId, name, points: 0 };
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

// Decides what ONE player is allowed to see. Return a RoomView with the
// room's code and hostId, the players as { id, name } only (use .map), and
// youId = playerId. In M3, hiding your own card becomes one more line here.
export function buildView(room: Room, playerId: string): RoomView {
  return {
    code: room.code,
    hostId: room.hostId,
    players: room.players.map(toPublic),
    youId: playerId,
    phase: room.phase,
    settings: room.settings,
    spectators: room.spectators.map(toPublic),
  };
}

// The safe copy of a player: no socketId.
function toPublic(p: Player) {
  return { id: p.id, name: p.name, points: p.points };
}

// Everyone in the room, players and spectators, e.g. for sending views.
export function everyone(room: Room): Player[] {
  return [...room.players, ...room.spectators];
}

// TODO (Leona) 2: startProblem
// Says why the game can't start yet, or null if it can. The returned string
// is shown to the host, so make it helpful ("Pick a category first").
// Return a reason when:
//   - the room isn't in the "lobby" phase (already started)
//   - fewer than MIN_PLAYERS players
//   - more than MAX_PLAYERS players
//   - no category picked (settings.categoryId is null)
//   - no timer picked (settings.timerSeconds is null). Careful: 0 means "off"
//     and IS a valid pick, so check for null, not "falsy".
// Spectators don't count as players.
// Tests: server/src/rooms.test.ts (the "startProblem" ones).
export function startProblem(room: Room): string | null {
  throw new Error("TODO (Leona) 2: startProblem");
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
  }
  if (room.hostId === playerId) {
    room.hostId = room.players[0].id;
  }
}
