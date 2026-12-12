import registerJoin from './join';
import registerChat from './chat';
import registerDestinations from './destinations';
import registerAvailability from './availability';
import registerDatevote from './datevote';
import registerActivities from './activities';
import registerExpenses from './expenses';
import registerPayments from './payments';
import registerTransport from './transport';
import registerStays from './stays';
import registerGroup from './group';
import rateLimit from './rateLimit';
import type { Ctx, IO, Sessions } from '../types';

// Every new socket gets all the event handlers
export default function registerAllHandlers(io: IO, sessions: Sessions) {
  io.on('connection', socket => {
    // Set by socketAuth
    const { _id: userId, username, color } = socket.data.user;

    const ctx: Ctx = { io, sessions, userId, username, color };

    // Too many events from one person are dropped
    rateLimit(socket);

    registerJoin(socket, ctx);
    registerChat(socket, ctx);
    registerDestinations(socket, ctx);
    registerAvailability(socket, ctx);
    registerDatevote(socket, ctx);
    registerActivities(socket, ctx);
    registerExpenses(socket, ctx);
    registerPayments(socket, ctx);   // Settle up
    registerTransport(socket, ctx);
    registerGroup(socket, ctx);      // leave or delete a trip (old app)
    registerStays(socket, ctx);
  });
}
