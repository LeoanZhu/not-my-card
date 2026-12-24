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
  // M4: cards flipped DOWN on this player's board. Public (everyone sees it).
  // Stored on the server, not in the browser, so a refresh can't lose it (M7).
  flipped: string[];
}

export interface Room {
  code: string;
  hostId: string; // a Player.id, NOT a socket id
  players: Player[]; // in join order, so players[0] joined earliest
  // M2
  phase: Phase;
  settings: Settings;
  spectators: Player[]; // joined after Start; they play from the next game
  // M4
  turnPlayerId: string | null; // whose turn it is (a Player.id), null in the lobby
  turnEndsAt: number | null; // ms timestamp the turn runs out; null = timer off
}

// All rooms, looked up by code. In memory: a server restart wipes them.
export const rooms = new Map<string, Room>();

// No 0/O or 1/I/L, so nobody mistypes a code they read off a friend's screen.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 4;

export function newPlayer(socketId: string, name: string): Player {
  return { id: randomUUID(), socketId, name, points: 0, card: null, flipped: [] };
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
    turnPlayerId: null,
    turnEndsAt: null,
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
    turnPlayerId: room.turnPlayerId,
    turnEndsAt: room.turnEndsAt,
  };
}

//takes a p (player) and the id of the person thats looking, and return the safe version of p
export function toPublic(p: Player, viewerId: string): PublicPlayer {
  //builds and hands back a new object
  return {
    //copues player's id, name, score
    id: p.id,
    name: p.name,
    points: p.points,
    //if player == person looking the card is hidden (null)
    card: p.id === viewerId ? null : p.card,
    // M4: flips are public, so everyone gets them. A copy, so a view can
    // never be used to change the server's list.
    flipped: [...p.flipped],
  };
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

//<T> is placeholder for any type
export function shuffle<T>(items: T[]): T[] {
  //speads items out into a new list
  const copy = [...items];
  //start at the end
  for (let i = copy.length - 1; i > 0; i--) {
    //pick random index from 0 to i
    const j = Math.floor(Math.random() * (i + 1));
    //swap the two cards
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  //hand back the shuffled copy
  return copy;
}

//function that deals cards to a room's players and returns nothing
export function dealCards(room: Room): void {
  //if the host picks a category, look it up, otherwise use undefined
  const category = room.settings.categoryId ? findCategory(room.settings.categoryId) : undefined;
  //throw error if no category
  if (!category) throw new Error("Needs to have a category selected")
  //make a shuffled copy of the category's 24 cards
  const deck = shuffle(category.items);
  //go through each player
  room.players.forEach((player, i) => {
    //give each player the card at their position in the deck, so no duplicates
    player.card = deck[i];
    //M4: a new deal means a fresh board with nothing flipped
    player.flipped = [];
  })
}

// Take a player out of a room.
//   1. remove them from room.players (hint: .filter)
//   2. if nobody is left, delete the room from `rooms`
//   3. otherwise, if they were host, the earliest joiner (players[0]) is host
//   M2: the person leaving might be a spectator, so filter both lists.
//   If the last PLAYER leaves but spectators remain, the game can't go on:
//   the room goes back to the lobby and the spectators become players.
export function removePlayer(room: Room, playerId: string): void {
  // M4: if the leaver has the turn, pass it on BEFORE removing them: passTurn
  // finds the next player from the leaver's seat, so they must still be seated.
  if (room.turnPlayerId === playerId) passTurn(room);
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
    room.turnPlayerId = null;
    room.turnEndsAt = null;
  }
  if (room.hostId === playerId) {
    room.hostId = room.players[0].id;
  }
}

// ---------------------------------------------------------------- M4: turns

// Pick a random player to go first.
export function startTurns(room: Room): void {
  const seat = Math.floor(Math.random() * room.players.length);
  room.turnPlayerId = room.players[seat].id;
}

// Give the turn to the next player in seat order (room.players order).
// We store the player's id, not their seat number: when someone leaves,
// everyone after them moves up a seat, so a saved number would point at the
// wrong person.
export function passTurn(room: Room): void {
  const seat = room.players.findIndex((p) => p.id === room.turnPlayerId);
  // % wraps the last seat back to the first: with 3 players, (2 + 1) % 3 = 0
  const nextSeat = (seat + 1) % room.players.length;
  room.turnPlayerId = room.players[nextSeat].id;
}

// Why this flip isn't allowed, or null if it is.
// `item` came from the browser, so it's `unknown` until we've checked it.
export function flipProblem(room: Room, playerId: string, item: unknown): string | null {
  if (room.phase !== "playing") return "The game hasn't started";
  // spectators aren't in room.players, so this refuses them too
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return "Only players can flip cards";
  // shape first, then the value
  if (typeof item !== "string") return "Bad request";
  const category = room.settings.categoryId ? findCategory(room.settings.categoryId) : undefined;
  if (!category || !category.items.includes(item)) return "That card isn't on the board";
  if (player.flipped.includes(item)) return "You already flipped that card";
  return null;
}
