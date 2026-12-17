// Everything about rooms that lives ONLY on the server.
// Nothing in this file is sent to a browser directly: buildView() decides
// what each player is allowed to see.
import { randomUUID } from "node:crypto";
import type { RoomView } from "@card-guess/shared";

export const MIN_PLAYERS = 2; // used in M2 when the host starts the game
export const MAX_PLAYERS = 7;

export interface Player {
  id: string; // our own id, never changes (survives refresh in M7)
  socketId: string; // current connection, changes on refresh
  name: string;
}

export interface Room {
  code: string;
  hostId: string; // a Player.id, NOT a socket id
  players: Player[]; // in join order, so players[0] joined earliest
}

// All rooms, looked up by code. In memory: a server restart wipes them.
export const rooms = new Map<string, Room>();

// No 0/O or 1/I/L, so nobody mistypes a code they read off a friend's screen.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 4;

export function newPlayer(socketId: string, name: string): Player {
  return { id: randomUUID(), socketId, name };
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
    players: room.players.map((p) => ({ id: p.id, name: p.name })),
    youId: playerId,
  };
}

// Take a player out of a room.
//   1. remove them from room.players (hint: .filter)
//   2. if nobody is left, delete the room from `rooms`
//   3. otherwise, if they were host, the earliest joiner (players[0]) is host
export function removePlayer(room: Room, playerId: string): void {
  room.players = room.players.filter((p) => p.id !== playerId);
  if (room.players.length === 0) {
    rooms.delete(room.code);
  }
  else if (room.hostId === playerId) {
    room.hostId = room.players[0].id;
  }
}
