import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, User } from '../../shared/types';

// The events and the data sent between client and server live in shared/types.ts,
// so the React client and the server always use the same definitions.
// This file only adds the types that the server needs for itself.
export type * from '../../shared/types';

// The logged-in user of a request or socket, read from the database when the session is checked (session.ts):
// the same fields as the user the client gets, plus the id of the session (one logged-in device)
export type JwtUser = User & { sid: string };

// One connected socket — which user it belongs to and which group room it is in
export interface Session {
  userId: string;
  username: string;
  color: string;
  code: string;      // invite code of the open trip, also the name of its Socket.IO room
  groupId: string;   // _id of that trip, to find its chat messages
}

// All connected sockets, keyed by socket.id
export type Sessions = Record<string, Session>;

// Data stored on each socket by the socketAuth middleware
export interface SocketData {
  user: JwtUser;
}

export type IO        = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

// ctx bundles everything the socket handlers need
export interface Ctx {
  io: IO;
  sessions: Sessions;
  userId: string;
  username: string;
  color: string;
}
