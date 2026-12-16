// Event contracts shared by the client and the server.
//
// Socket.IO lets you pass these interfaces as generics, e.g.
//   new Server<ClientToServerEvents, ServerToClientEvents>()
//   io<ServerToClientEvents, ClientToServerEvents>()
// so a typo in an event name or payload becomes a compile error on both sides.
//
// TODO (Leona): design these. Start with one event each way for M0,
// for example a "hello" from the client and a "welcome" from the server.

export interface ClientToServerEvents {}

export interface ServerToClientEvents {}
