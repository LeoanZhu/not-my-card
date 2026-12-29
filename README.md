# Not My Card

A real-time multiplayer card guessing game for 2 to 7 friends on a voice call. Everyone can see your secret card except you. Take turns asking yes or no questions, and guess your card before the others guess theirs.

**[Play it live](https://not-my-card.onrender.com)** (runs on a free server, so the first load can take about a minute)

![A game in progress: other players' cards around a table, with your own card hidden](docs/screenshot.png)

## Features

- **Private rooms:** create a room and share an invite link, no account needed
- **Live gameplay:** turns, a shared timer, guesses, scoring and chat update for everyone as they happen
- **AI categories:** type any topic and get a deck of 24 illustrated cards
- **Reconnection:** refresh or lose signal, and your seat is held for 60 seconds
- **Works on any screen:** separate layouts for phones and computers
- **Characters:** pick an animal, dress it up, and watch the winners dance on the podium

## Tech stack

| Area | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, CSS |
| Backend | Node.js, TypeScript, Socket.IO |
| AI and data | Google Gemini API, Wikipedia API |
| Testing | Node test runner, Playwright |
| Hosting | Render |

## Engineering highlights

**Hidden information stays on the server.** Hiding a card with CSS would still let a player find it in their browser's developer tools. Instead, the server builds a separate view of the game for each player and leaves out their own card. Tests over real socket connections check that it never leaks.

**The server makes every decision.** It runs the timer, checks guesses, keeps score and validates every message, so changing the page in your browser doesn't let you cheat.

**Reconnecting is secure.** Each player gets a secret token to reclaim their seat after a refresh or dropped connection. It is never shown to other players.

**AI output is treated as untrusted input.** The server asks Gemini for structured JSON, then checks and cleans it before use. If a photo can't be found, the card shows an emoji instead.

**Both sides share one set of types.** The client and server use the same TypeScript definitions for every event, so a mismatch is caught before the code runs.

## Testing

More than 120 automated tests cover the game rules, input validation and live socket connections. A Playwright test also opens three separate browsers, one of them phone-sized, and plays a full match from the lobby to the podium.

## Run it locally

Requires Node.js 22 to 26.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

To turn on AI categories, copy `server/.env.example` to `server/.env` and add a free [Gemini API key](https://aistudio.google.com/apikey). Everything else works without it.

```bash
npm test            # server tests
npm run test:e2e    # full match in three browsers (needs Google Chrome)
```

## Project structure

```
client/   React app
server/   Game rules, rooms and Socket.IO server
shared/   Types and card categories used by both
e2e/      Playwright test
```

## Credits

Card art includes [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT license) and photos from Wikimedia Commons, credited in the game.

Not My Card isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
