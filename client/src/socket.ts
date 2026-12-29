import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@card-guess/shared";

// M10: the built page comes from the game server, so it connects back to
// wherever it was loaded from. Only `npm run dev` has two addresses.
const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ?? (import.meta.env.DEV ? "http://localhost:3001" : window.location.origin);

// One socket for the whole app. autoConnect is off so you decide when to connect.
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
  SERVER_URL,
  { autoConnect: false },
);
