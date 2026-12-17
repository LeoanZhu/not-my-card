// Event contracts shared by the client and the server.
//
// Socket.IO lets you pass these interfaces as generics, e.g.
//   new Server<ClientToServerEvents, ServerToClientEvents>()
//   io<ServerToClientEvents, ClientToServerEvents>()
// so a typo in an event name or payload becomes a compile error on both sides.
//
// Only put things here that are SAFE to send to a browser. The full Room
// (with socket ids now, secret cards in M3) lives in server/src/rooms.ts.

// TODO (Leona) 1: write the types the browser is allowed to see.
//   PublicPlayer: id and name (no socketId!)
//   RoomView:     code, hostId, players (a list of PublicPlayer), youId
//   RoomResult:   the ack answer. A union, so the client must check ok first:
//     export type RoomResult =
//       | { ok: true; view: RoomView }
//       | { ok: false; error: string };
// Remember to `export` each one; the client and server import them.

export interface ClientToServerEvents {
  //a event named hello that sends a piece of data called payload
  //the payload describes the data, an object with a message field
  //void meaning the sender doesn't get anything back
  //the client send a event names hello, carrying an object
  //  text message, and it expects nothing back.
  hello: (payload: { message: string }) => void;

  // TODO (Leona) 1 (continued): add three events.
  //   "room:create" sends { name } and gets a RoomResult back through an ack.
  //   Here's that one, so you can copy the pattern:
  //     "room:create": (payload: { name: string }, ack: (res: RoomResult) => void) => void;
  //   "room:join" sends { code, name } and also gets a RoomResult back.
  //   "room:leave" sends nothing and gets nothing back.
}

export interface ServerToClientEvents {
  welcome: (payload: { message: string }) => void;
  // TODO (Leona) 1 (continued): "room:update" carries one RoomView.
}
