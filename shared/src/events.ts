// Event contracts shared by the client and the server.
//
// Socket.IO lets you pass these interfaces as generics, e.g.
//   new Server<ClientToServerEvents, ServerToClientEvents>()
//   io<ServerToClientEvents, ClientToServerEvents>()
// so a typo in an event name or payload becomes a compile error on both sides.
//


export interface ClientToServerEvents {
    //a event named hello that sends a piece of data called payload
    //the payload describes the data, an object with a message field
    //void meaning the sender doesn't get anything back
    //the client send a event names hello, carrying an object
    //  text message, and it expects nothing back.

    hello : (payload: { message: string }) => void;
}
export interface ServerToClientEvents {
    welcome: (payload: { message: string }) => void;
}



