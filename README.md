# Card Guess

A real-time multiplayer guessing game for 2 to 7 friends on a voice call. Everyone sees every other player's secret card but not their own, and works out their card by asking questions out loud.

## The rule that matters most: the server never sends you your own card

Each player must see everyone else's card but never their own. This is enforced on the server, not in the UI, because anyone can bypass the UI with DevTools or the Network tab: if your card reaches your browser at all, even hidden with CSS, it has leaked. So the server builds a separate view of the game for each player that leaves out that player's card, and only the server checks guesses. A wrong guess does not reveal the answer.

## Run it locally

Requires Node 22 or newer.

```bash
npm install
npm run dev
```

This starts the server on http://localhost:3001 and the client on http://localhost:5173.

## Project layout

| Folder    | What it holds                                                    |
|-----------|------------------------------------------------------------------|
| `client/` | React + TypeScript app (Vite)                                    |
| `server/` | Node + Socket.IO server; the only place game state and rules live |
| `shared/` | TypeScript types for the events both sides send                  |
| `docs/`   | Dev log and design notes                                         |

## Design decisions

### Why a persistent connection (Socket.IO) instead of HTTP requests

The server needs to push updates the moment they happen: the turn changes, someone flips a card, the timer expires. Plain HTTP only answers requests, so the client would be stuck polling (repeatedly asking whether anything changed).

### Why Socket.IO instead of raw WebSockets

Socket.IO adds automatic reconnection, rooms and broadcasting, and a fallback to HTTP long-polling on networks that block WebSockets. Reconnection alone does not handle a refresh, though: a reconnect gets a new socket id and loses its room membership, so restoring a player to their game is the app's job (milestone M7).

### How the client and server agree on messages

Two interfaces in `shared/` (`ClientToServerEvents` and `ServerToClientEvents`) are passed as generics to `new Server<...>()` on the server and `io<...>()` on the client, so a wrong event name or payload fails to compile on both sides.

These types do not stop a cheater. TypeScript only exists at build time, so a modified client can send any payload it wants. The server validates every incoming event at runtime.
