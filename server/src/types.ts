import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, User } from '../../shared/types';

// The events shared with the client are in shared/types.ts; these types are only for the server
export type * from '../../shared/types';

// The logged-in user, plus the id of the session (one logged-in device)
export type JwtUser = User & { sid: string };

// One connected socket: its user and the trip it has open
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

// Everything the socket handlers need
export interface Ctx {
  io: IO;
  sessions: Sessions;
  userId: string;
  username: string;
  color: string;
}
