import registerJoin from './join';
import registerChat from './chat';
import registerDestinations from './destinations';
import registerAvailability from './availability';
import registerDatevote from './datevote';
import registerActivities from './activities';
import registerExpenses from './expenses';
import registerPayments from './payments';
import registerTransport from './transport';
import registerGroup from './group';
import registerStays from './stays';
import rateLimit from './rateLimit';
import type { Ctx, IO, Sessions } from '../types';

// This function is called once when the server starts.
// It listens for new WebSocket connections and registers all event handlers
// for each connected client. Every time a user opens the app, a new socket
// connection is created and all handlers are attached to it.
export default function registerAllHandlers(io: IO, sessions: Sessions) {
  io.on('connection', socket => {
    // The user data was verified and attached to socket.data.user by socketAuth middleware
    const { _id: userId, username, color } = socket.data.user;

    // ctx bundles everything the handlers need — we pass it instead of
    // repeating the same parameters in every single handler file
    const ctx: Ctx = { io, sessions, userId, username, color };

    // Too many events from one person (for example a flood of chat messages) are dropped
    rateLimit(socket);

    // Register handlers grouped by feature area
    registerJoin(socket, ctx);           // joining/leaving rooms, disconnect
    registerChat(socket, ctx);           // chat messages, typing indicator
    registerDestinations(socket, ctx);   // suggest, vote, approve, edit destinations
    registerAvailability(socket, ctx);   // mark unavailable days, compute date ranges
    registerDatevote(socket, ctx);       // vote on date windows, confirm trip date
    registerActivities(socket, ctx);     // add/edit/remove itinerary activities
    registerExpenses(socket, ctx);       // add/edit/remove shared expenses
    registerPayments(socket, ctx);       // settle up: mark paid, confirm, undo
    registerTransport(socket, ctx);      // flights, trains, buses and cars on the Stays tab
    registerGroup(socket, ctx);          // leave/delete group
    registerStays(socket, ctx);          // stays tab: save links, like, areas
  });
}
