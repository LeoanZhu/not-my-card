// Event contracts shared by the client and the server.
//
// Socket.IO lets you pass these interfaces as generics, e.g.
//   new Server<ClientToServerEvents, ServerToClientEvents>()
//   io<ServerToClientEvents, ClientToServerEvents>()
// so a typo in an event name or payload becomes a compile error on both sides.
//
// Only put things here that are SAFE to send to a browser. The full Room
// (with socket ids now, secret cards in M3) lives in server/src/rooms.ts.


//a shape named PublicPlayer that other files can import
//safe version of player, no socket id because browser never gets it
export interface PublicPlayer {
    id: string;
    name: string;
}

//each player has their own room view
//everything is identical other than youId (player that is YOU)
export interface RoomView {
    code: string;
    hostId: string;
    players: PublicPlayer[];
    youId: string;
}

//the sever's answer to create or join
//either it worked -> here is your room or it failed -> here is why
// | means or
export type RoomResult =
  | { ok: true; view: RoomView }
  | { ok: false; error: string };

//messages the browser can send
//server answers by calling ack with RoomResult
//ack (acknowledgement) is a function the client hands to the server
//along with its message, meaning "call this when you have an answer"
export interface ClientToServerEvents {
  //a event named hello that sends a piece of data called payload
  //the payload describes the data, an object with a message field
  //void meaning the sender doesn't get anything back
  //the client send a event names hello, carrying an object
  //  text message, and it expects nothing back.
  hello: (payload: { message: string }) => void;

  "room:create": (payload: { name: string }, ack: (res: RoomResult) => void) => void;
  "room:join": (payload: { code: string; name: string }, ack: (res: RoomResult) => void) => void; 
  "room:leave": () => void;
}

//messages the server can send
export interface ServerToClientEvents {
  welcome: (payload: { message: string }) => void;
  "room:update": (view: RoomView) => void;
}
