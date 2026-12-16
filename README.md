# Card Guess

<!--
TODO (Leona): open with the hidden-card rule, in your own words.
Cover: what the rule is, why it has to be enforced on the server and not
just hidden in the UI, and what the server does instead of sending your card.
Keep it to one short paragraph. Interviewers will read this first.
-->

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

<!-- TODO (Leona): one short section per "why" question as you answer it,
e.g. why Socket.IO, why per-player views, why boards live on the server. -->
