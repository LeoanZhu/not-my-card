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

### AI categories (optional)

Copy `server/.env.example` to `server/.env`, add a free [Gemini API key](https://aistudio.google.com/apikey), and restart. Without a key, everything else still works.

## Project layout

| Folder    | What it holds                                                    |
|-----------|------------------------------------------------------------------|
| `client/` | React + TypeScript app (Vite)                                    |
| `server/` | Node + Socket.IO server; the only place game state and rules live |
| `shared/` | TypeScript types for the events both sides send                  |

## Design decisions

### Why a persistent connection (Socket.IO) instead of HTTP requests

The server needs to push updates the moment they happen: the turn changes, someone flips a card, the timer expires. Plain HTTP only answers requests, so the client would be stuck polling (repeatedly asking whether anything changed).

### Why Socket.IO instead of raw WebSockets

Socket.IO adds automatic reconnection, rooms and broadcasting, and a fallback to HTTP long-polling on networks that block WebSockets. Reconnection alone does not handle a refresh, though: a reconnect gets a new socket id and loses its room membership, so restoring a player to their game is the app's job (see M7).

### How the client and server agree on messages

Two interfaces in `shared/` (`ClientToServerEvents` and `ServerToClientEvents`) are passed as generics to `new Server<...>()` on the server and `io<...>()` on the client, so a wrong event name or payload fails to compile on both sides.

These types do not stop a cheater. TypeScript only exists at build time, so a modified client can send any payload it wants. The server validates every incoming event at runtime.

## M1: rooms and lobby

### Room codes

Codes are 4 characters from an alphabet without look-alikes (no 0/O or 1/I/L), so a code read off a friend's screen is hard to mistype. That still allows about 900,000 codes. If a new code is already in use, the server generates another one.

### The full room stays on the server

`Room` and `Player` are defined in `server/`, not `shared/`. TypeScript types don't travel at runtime, so this isn't about leaking data through a type. It's about making the rule visible: `shared/` means "this goes over the wire," and the room will soon hold secret cards. The client only ever gets a `RoomView`.

### One view per player

`buildView(room, playerId)` is the only way room data leaves the server. Each player gets their own view (it says which player they are), so updates are sent to each player's socket one at a time instead of broadcast to the room. In M3 the same function is where each player's own card is left out.

### A player id that isn't the socket id

A refresh gives a new socket id. If the host were identified by socket id, they'd lose host status on every refresh. So each player gets their own id, and `hostId` points to it. In M1 the two are created together, so they look redundant. M7 (reconnects) is where they separate.

### Who becomes host

When the host leaves, the player who joined earliest becomes host. The room is deleted only when the last player leaves.

### Never trust the client

Every payload is checked in the same order: shape first (is it a string?), then clean it (trim, uppercase the code), then check the cleaned value (empty? too long?). Checking the shape first avoids the crash from M0, where calling a method on `null` took the server down. A join is refused if the room doesn't exist, it already has 7 players, the name is taken (ignoring case), or the socket is already in a room.

### Acknowledgements for errors

Create and join reply through a Socket.IO acknowledgement (a callback tied to that one request), not a separate error event. The client always knows which action failed, and errors arrive one way. The reply is a union type, so TypeScript won't let the client read the room until it has checked `ok`.

## M2: category, game settings, player limits

### Only the host can change the game, and the server decides who the host is

Every host-only event (`room:settings`, `room:start`) starts with the same check: the server reads the sender's player id from `socket.data` and compares it to `room.hostId`. It never reads a host id or an "I am host" flag from the payload, because the browser can put anything there. `socket.data` was written by the server when that socket created or joined the room, so it can't be faked. The client hides the host controls from other players, but that's only for tidiness: the server check is what stops a cheater.

### Settings are presets, so validation is "is it one of the options?"

The host can't type numbers. The turn timer is a slider with six stops (off, 50, 100, 150, 200, 250 seconds), and the number of rounds is 1, 3 or 5. The option lists live in `shared/`, so the slider and the server's check read the same list. Anything else (a timer of 99, a string, a missing field) is rejected, and the server builds the saved settings from only the known fields, so extra fields a cheater adds are dropped.

There's no target score. A game lasts the number of rounds the host picked, then everyone sees a leaderboard. Points are shown under each player's name.

### Scoring rule

Everyone who guesses correctly scores, except the last player to guess, who gets 0. First place always gets 15, and the places between are evenly spaced: with 2 players it's 15 and 0, with 4 it's 15, 10, 5, 0, and with 6 it's 15, 12, 9, 6, 3, 0. Uneven splits round up, so 7 players get 15, 13, 10, 8, 5, 3, 0. Keeping first place at 15 means winning a small game still feels worth it.

### Built-in categories

For now the host picks from built-in categories of 24 cards each. Custom lists and the AI generator come later (M8). Every player sees the chosen category, because every player's board shows all of its cards. What has to stay secret is which card each player was dealt, and that never leaves the server (M3).

### Starting and locking the room

Start works only when there are 2 to 7 players and the host has picked a category and a timer. Once the game starts, settings are locked and the room no longer adds players: anyone who joins with the code becomes a spectator, sees the game, and plays from the next game. Spectators don't count toward the 7-player limit (they have their own limit of 7). If every player leaves mid-game, the room goes back to the lobby and the spectators become players.

## M3: hidden cards and the picture board

### Dealing: shuffle the deck, deal from the top

Every player's card is random, and no two players get the same card. The server shuffles a copy of the category's 24 cards (Fisher-Yates) and hands card 1 to player 1, card 2 to player 2, and so on, like dealing from a real deck. Shuffling a copy matters: the category list is shared by every room, so shuffling it in place would scramble it for everyone. Spectators aren't dealt a card. Cards are dealt when the host presses Start, before anyone is sent the new view, so the first "playing" view already has everyone's cards in it.

### Where the card lives, and how it's hidden

Each `Player` on the server has a `card` field. When the server builds a view for a player, every other player's spot shows their card, and the viewer's own spot says `card: null`. That one line in `toPublic` is the hidden-card rule, and since `buildView` is the only way room data leaves the server, it's the only place the rule has to live. The browser doesn't hide anything: there's no "if it's me, don't show it" in the UI, because the card was never sent. Hiding it in the browser wouldn't help, since anyone can read the raw message in the Network tab.

### Spectators see every card

A late joiner sees every player's card. This is a casual game among friends, so it's a deliberate trade-off: a player could open a second tab, join as a spectator and see their own card, but stopping that would need accounts, which the game doesn't have.

### The test that proves no one gets their own card

`server/src/server.test.ts` starts the real server, connects four fake browsers, and presses Start. For the message each one receives, it checks three things: their own spot has `card: null`, every other spot has a card, and their own card's name appears nowhere in the raw message. That last check works because the message only carries the category id; the browser builds the 24-card board from the shared category list, so a card name in the message can only mean a leak. `rooms.test.ts` also checks `buildView` directly, for every player in the room.

### Pictures

Every card is a picture and its name together. The pictures are the same for every player, so they aren't secret: they're plain files in `client/public/cards/`, named after the card (`Ice cream` becomes `ice-cream.png`), and the browser finds the right one from the name. If a picture is missing, the card shows just the name, which matters for AI-made categories later (M8). The pictures are from Microsoft's Fluent Emoji (3D style, MIT license); `client/public/cards/README.md` lists which picture each card uses. Countries and a few jobs use a symbol, such as a maple leaf for Canada, because the set has no flags.

## M4: turns, Next, card flipping, the server timer

### Turns go round the table

When the host presses Start, the server picks a random player to go first, and turns then go round in seat order (the order players joined), wrapping from the last seat back to the first. Only the player whose turn it is can press Next: the server compares the sender's id from `socket.data` with `room.turnPlayerId`, the same way the host check works, so a browser can't end someone else's turn. In M5, Guess follows the same rule.

The room stores whose turn it is as a player id, not a seat number. When someone leaves, everyone after them moves up a seat, so a saved seat number would suddenly point at a different person. If the player whose turn it is leaves, the turn goes to the next seat, and that player gets a full timer.

### Flips are stored on the server, and they're public

Each player has a `flipped` list of the cards they've flipped down. You can flip a card at any time, not only on your turn, but you can't flip it back up. The server refuses a flip from a spectator, a card that isn't on the board, or a card that's already down.

Flips live on the server, not in the browser. The board in the browser only shows what the server's view says, so a refresh can't lose them (see M7). Flips are also public: everyone sees how many cards each player has left, and can tap a seat to see which cards that player has ruled out. That's safe because a player's flips are only their guesses about their own card, never the card itself.

### The server owns the timer

When a turn starts, the server sets a `setTimeout` for the turn length. If it fires, the server skips to the next player with no penalty. The countdown in the browser is only a display, so a cheater who stops it doesn't get more time.

The server sends the deadline (`turnEndsAt`, a timestamp) instead of "seconds left". Every browser counts down to the same moment, and a message that arrives late doesn't add time. The trade-off is that a device with a wrong clock shows the wrong countdown, but the turn still ends on time because the server decides.

Every new turn first cancels the old turn's timer. Without that, pressing Next early would leave the old timer running, and it would skip the next player partway through their turn. With the timer set to off, there's no timer and no deadline, and the turn lasts until Next.

### Flip animation and sound

Cards on your board stand up slightly and tip over onto their face when you flip them, using CSS 3D transforms (`perspective` and `rotateX`). The sound is made in the browser with the Web Audio API, so there's no sound file to license, and the mute button is remembered across refreshes.

## M5: guessing, scoring, round and match end

### Only the server can check a guess

You guess on your own turn by picking a card from the board. The browser sends only the name of the card, and the server compares it with the real one, because the browser was never told what that is. Right or wrong, a guess ends your turn. A wrong guess costs 3 points, scores can go below zero, and the reply says only that it was wrong, never what the card is. Everyone sees each guess, since the game is played out loud.

A card you've flipped down can still be guessed. Flips can't be undone, so otherwise flipping your own card by mistake would leave you unable to finish.

### When your own card stops being secret

`toPublic` hides your card only while you're still guessing it. Once you've guessed right, or the round is over, the server includes it in your view.

### Rounds and places

Players who have guessed their card are skipped when the turn passes. The round ends when only one player is still guessing, and that player gets 0 for last place. Points depend on how many players were dealt in, so someone leaving halfway through doesn't change what second place is worth.

### The phases of a match

A room is always in one phase: `lobby`, `playing`, `roundEnd` or `matchEnd`. Each event is allowed only in certain phases, so a browser can't start the next round early or guess after the round is over. The host starts each new round from the results screen. The match ends after the last round, or early if fewer than 2 players remain. Play again goes back to the lobby, resets the scores, and gives waiting spectators any free seats.

## M6: chat

### Messages are plain text

A chat message is the easiest way for one player to get their own content onto another player's screen. If it were inserted as HTML, a message could run code in everyone's browser (cross-site scripting, or XSS). The client renders messages as React text, so `<b>hi</b>` appears as exactly those characters.

### The server decides who sent it

The browser sends only the text. The server looks up the sender from `socket.data` and adds their name itself, so nobody can write as someone else. Messages are limited to 200 characters, and each connection to 5 messages in 5 seconds.

### Chat has its own event

Each message goes out as a small `chat:message` event instead of being part of `RoomView`, so chatting doesn't resend the whole game. Everyone gets the same message, so it can be broadcast to the room, unlike views, which differ for each player. The room keeps its latest 100 messages, and a new joiner gets them in the reply to their join.

Chat doesn't check for spoilers. Friends can type someone's card just as they could say it on the call.

## M7: reconnects

### A dropped connection isn't the same as leaving

A refresh, a weak signal and a closed tab all look the same to the server: the socket disconnects. So the server holds the seat for 60 seconds and shows the others "Reconnecting…". If the player returns in time, nothing about them has changed. If they don't, they're removed as if they had pressed Leave. Pressing Leave removes them straight away.

The game carries on meanwhile, so the turn timer can still skip a dropped player. With the timer off, their turn waits until they return or the 60 seconds run out.

### Proving who you are

Every player gets a secret random token when they create or join a room. The browser saves it and sends it back to reclaim the seat. The player id can't be used for this, because it's in every view and anyone could take someone else's seat. The token is sent only to its owner and never appears in a view.

### Where the token is saved

It's in `sessionStorage`, which survives a refresh but belongs to a single tab. With `localStorage`, two tabs in one browser would fight over the same seat. The trade-off is that closing the tab gives up the seat.

If a second connection arrives with the same token (a duplicated tab, say), the newest one wins and the old one is told it was replaced.

### What reconnecting can't survive

Rooms are kept in memory, so restarting the server ends every game.

## M8: AI categories

### The key stays on the server

The host types a topic, and the server asks Google's Gemini API for cards. The browser never talks to Gemini, because anything in the client, including a key, can be read by every visitor. The key is in `server/.env`, which git ignores.

### The AI's answer is checked like any other input

The request includes a schema, so the reply should be a list of names. The server still checks it: it drops repeats, blanks, long names and anything that isn't text, then needs 24 left. It asks for 30, so a few bad ones don't matter. The names are shown as plain text, like chat.

### Failing is normal

The service can be down, slow, or out of free requests. Each case gives the host a readable message, and the built-in categories keep working. A request is abandoned after 30 seconds.

### Things change while you wait

The server keeps handling other events while it waits for the AI. The host might start the game in the meantime, so the room is checked again when the answer arrives, and a late category is thrown away. Each room can have one request at a time, so pressing the button twice doesn't use two of the free requests.
