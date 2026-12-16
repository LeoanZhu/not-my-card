import { createServer } from "node:http";
import { Server } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@card-guess/shared";

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";

const httpServer = createServer();

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: CLIENT_ORIGIN },
});

// TODO (Leona): handle new connections here.
// Done for M0 when the server logs each socket that connects and disconnects,
// and sends the client one event you defined in shared/src/events.ts.
void io;

httpServer.listen(PORT, () => {
  console.log(`server listening on http://localhost:${PORT}`);
});
