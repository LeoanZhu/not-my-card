// Everything about rooms that lives ONLY on the server.
// Nothing in this file is sent to a browser directly: buildView() decides
// what each player is allowed to see.
import { randomUUID } from "node:crypto";
import {
  AVATARS,
  CHAT_HISTORY,
  DEFAULT_SETTINGS,
  FIRST_PLACE_POINTS,
  WRONG_GUESS_PENALTY,
  pickedCategory,
  type AccessoryId,
  type AvatarId,
  type Category,
  type ChatMessage,
  type LastGuess,
  type Phase,
  type PublicPlayer,
  type RoomView,
  type Settings,
} from "@card-guess/shared";

export const MIN_PLAYERS = 2; // Start needs at least this many
export const MAX_PLAYERS = 7;
export const MAX_SPECTATORS = 7; // so a room can't be flooded with watchers

export interface Player {
  id: string; // our own id, never changes, even after a refresh. PUBLIC: everyone gets it
  token: string; // M7: SECRET, proves a browser is this player. Never in a view
  socketId: string; // current connection, changes on refresh
  connected: boolean; // M7: false while we hold the seat of someone who dropped
  name: string;
  avatar: AvatarId;
  accessory: AccessoryId;
  points: number; // match total, can go below zero
  // M3: the secret card. null before the game starts and for spectators.
  // This is the ONE field that buildView must hide from its owner.
  card: string | null;
  // M4: cards flipped DOWN on this player's board. Public (everyone sees it).
  // Stored on the server, not in the browser, so a refresh can't lose it.
  flipped: string[];
  // M5: finishing place this round. null = hasn't guessed their card yet.
  place: number | null;
  roundPoints: number; // won and lost this round (already added to points)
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
  // M5
  round: number; // counts from 1, 0 in the lobby
  roundSize: number; // players dealt in this round, fixed even if someone leaves
  solvedCount: number; // correct guesses this round, including people who left
  lastGuess: LastGuess | null;
  // M6
  chat: ChatMessage[]; // the latest CHAT_HISTORY messages, oldest first
  customCategory: Category | null; // M8: the AI-made one, kept for later games
  chatCount: number; // messages ever sent here, used for message ids
}

// All rooms, looked up by code. In memory: a server restart wipes them.
export const rooms = new Map<string, Room>();

// No 0/O or 1/I/L, so nobody mistypes a code they read off a friend's screen.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 4;

export function newPlayer(
  socketId: string,
  name: string,
  avatar: AvatarId = AVATARS[0],
  accessory: AccessoryId = "none",
): Player {
  return {
    id: randomUUID(),
    token: randomUUID(),
    socketId,
    connected: true,
    name,
    avatar,
    accessory,
    points: 0,
    card: null,
    flipped: [],
    place: null,
    roundPoints: 0,
  };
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
    round: 0,
    roundSize: 0,
    solvedCount: 0,
    lastGuess: null,
    chat: [],
    chatCount: 0,
    customCategory: null,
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
  // M5: once the round is over nobody is guessing, so every card can be shown
  const roundOver = room.phase === "roundEnd" || room.phase === "matchEnd";
  return {
    code: room.code,
    hostId: room.hostId,
    players: room.players.map((p) => toPublic(p, playerId, roundOver)),
    youId: playerId,
    phase: room.phase,
    settings: room.settings,
    spectators: room.spectators.map((p) => toPublic(p, playerId)),
    turnPlayerId: room.turnPlayerId,
    turnEndsAt: room.turnEndsAt,
    round: room.round,
    lastGuess: room.lastGuess,
    customCategory: room.customCategory,
  };
}

//takes a p (player) and the id of the person thats looking, and return the safe version of p
export function toPublic(p: Player, viewerId: string, roundOver = false): PublicPlayer {
  // M5: your card stays secret only while you're still guessing it
  const hidden = p.id === viewerId && p.place === null && !roundOver;
  //builds and hands back a new object
  return {
    //copues player's id, name, score
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    accessory: p.accessory,
    points: p.points,
    //if player == person looking (and still guessing) the card is hidden (null)
    card: hidden ? null : p.card,
    // M4: flips are public, so everyone gets them. A copy, so a view can
    // never be used to change the server's list.
    flipped: [...p.flipped],
    place: p.place,
    roundPoints: p.roundPoints,
    connected: p.connected,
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
  const category = pickedCategory(room.settings.categoryId, room.customCategory);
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
    //M5: and nobody has guessed or scored in this round yet
    player.place = null;
    player.roundPoints = 0;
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
    resetToLobby(room);
  }
  if (room.hostId === playerId) {
    // M7: prefer someone who's actually here
    room.hostId = (room.players.find((p) => p.connected) ?? room.players[0]).id;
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
// M5: players who already guessed their card are done, so skip them.
export function passTurn(room: Room): void {
  const count = room.players.length;
  const seat = room.players.findIndex((p) => p.id === room.turnPlayerId);
  for (let step = 1; step <= count; step++) {
    // % wraps the last seat back to the first: with 3 players, (2 + 1) % 3 = 0
    const next = room.players[(seat + step) % count];
    if (next.place === null) {
      room.turnPlayerId = next.id;
      return;
    }
  }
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
  const category = pickedCategory(room.settings.categoryId, room.customCategory);
  if (!category || !category.items.includes(item)) return "That card isn't on the board";
  if (player.flipped.includes(item)) return "You already flipped that card";
  return null;
}

// ------------------------------------- M5: guessing, scoring, round and match

// Points for finishing in `place` (1 = first) out of `playerCount`.
// First gets 15, last gets 0, the rest are evenly spaced, rounded up.
export function placePoints(place: number, playerCount: number): number {
  return Math.ceil((FIRST_PLACE_POINTS * (playerCount - place)) / (playerCount - 1));
}

// Deal a fresh round and pick who goes first. Used for round 1 and later ones.
export function startRound(room: Room): void {
  dealCards(room);
  room.phase = "playing";
  room.round += 1;
  room.roundSize = room.players.length;
  room.solvedCount = 0;
  room.lastGuess = null;
  startTurns(room);
}

// Why this guess isn't allowed, or null if it is. A WRONG guess is allowed:
// this only refuses things that shouldn't count as a guess at all.
export function guessProblem(room: Room, playerId: string, item: unknown): string | null {
  if (room.phase !== "playing") return "No round in progress";
  if (room.turnPlayerId !== playerId) return "It's not your turn";
  if (typeof item !== "string") return "Bad request";
  const category = pickedCategory(room.settings.categoryId, room.customCategory);
  if (!category || !category.items.includes(item)) return "That card isn't on the board";
  return null;
}

// Score a guess that guessProblem allowed. Returns whether it was right.
export function applyGuess(room: Room, playerId: string, item: string): boolean {
  const player = room.players.find((p) => p.id === playerId)!;
  const correct = player.card === item;
  let change = -WRONG_GUESS_PENALTY;
  if (correct) {
    room.solvedCount += 1;
    player.place = room.solvedCount;
    change = placePoints(player.place, room.roundSize);
  }
  player.points += change;
  player.roundPoints += change;
  room.lastGuess = { name: player.name, item, correct };
  return correct;
}

// End the round or match if it's over. Called after a guess and after someone
// leaves. Returns true if the room is no longer playing.
//   - the round ends when only one player is still guessing (they get 0)
//   - the match ends after the last round, or if too few players remain
export function checkRoundOver(room: Room): boolean {
  if (room.phase === "playing") {
    const guessing = room.players.filter((p) => p.place === null).length;
    if (guessing > 1) return false;
    room.phase = room.round >= room.settings.rounds ? "matchEnd" : "roundEnd";
    room.turnPlayerId = null;
    room.turnEndsAt = null;
  }
  if (room.phase === "roundEnd" && room.players.length < MIN_PLAYERS) room.phase = "matchEnd";
  return true;
}

// Clear everything that belongs to one match. Settings stay, so the host can
// start again straight away or change them first.
function resetToLobby(room: Room): void {
  room.phase = "lobby";
  room.turnPlayerId = null;
  room.turnEndsAt = null;
  room.round = 0;
  room.roundSize = 0;
  room.solvedCount = 0;
  room.lastGuess = null;
  for (const p of everyone(room)) {
    p.points = 0;
    p.card = null;
    p.flipped = [];
    p.place = null;
    p.roundPoints = 0;
  }
}

// Play again: back to the lobby, and waiting spectators get seats while there
// are any free. Whoever doesn't fit keeps watching.
export function playAgain(room: Room): void {
  resetToLobby(room);
  const free = Math.max(0, MAX_PLAYERS - room.players.length);
  room.players.push(...room.spectators.splice(0, free));
}

// ---------------------------------------------------------------- M6: chat

// Save a message from someone in the room and return it. The name comes from
// the room, never from the browser, so nobody can write as someone else.
export function addChat(room: Room, sender: Player, text: string): ChatMessage {
  room.chatCount += 1;
  const message = { id: room.chatCount, playerId: sender.id, name: sender.name, text };
  room.chat.push(message);
  // a long game can't fill the server's memory
  if (room.chat.length > CHAT_HISTORY) room.chat.shift();
  return message;
}

// Spam limit: at most CHAT_BURST messages in any CHAT_WINDOW_MS.
export const CHAT_BURST = 5;
export const CHAT_WINDOW_MS = 5000;

// Given the times of someone's recent messages, returns the updated list if
// they may send another one at `now`, or null if they've hit the limit.
export function allowChat(times: number[], now: number): number[] | null {
  const recent = times.filter((t) => now - t < CHAT_WINDOW_MS);
  return recent.length >= CHAT_BURST ? null : [...recent, now];
}

// ---------------------------------------------------------------- M7: reconnects

// The player or spectator holding this token, if any. The public player id
// must never work here, because everyone in the room can see it.
export function findByToken(room: Room, token: unknown): Player | undefined {
  if (typeof token !== "string") return undefined;
  return everyone(room).find((p) => p.token === token);
}
