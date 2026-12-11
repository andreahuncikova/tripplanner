// The Express app and Socket.IO. server.ts starts them; the API tests start them with a database in memory.
import express, { Request, Response, NextFunction } from 'express';
import http         from 'http';
import { Server }   from 'socket.io';
import cors         from 'cors';

import { CLIENT_URLS }  from './config';
import { isDbReady } from './db';
import { socketAuth }      from './middleware/auth';
import { fxRates }        from './fx';
import registerAllHandlers from './socket';
import authRoutes          from './routes/auth';
import groupRoutes         from './routes/groups';
import previewRoutes       from './routes/preview';
import placesRoutes        from './routes/places';
import fileRoutes          from './routes/files';
import type { ClientToServerEvents, ServerToClientEvents, SocketData, Sessions } from './types';

// Socket.IO needs the plain HTTP server, so Express and Socket.IO share one
export const app    = express();
export const server = http.createServer(app);
// The client is on another domain (Vercel), so only the addresses in CLIENT_URL may call the server (CORS)
export const io     = new Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>(server, {
  cors: { origin: CLIENT_URLS },
});

// Which user and which trip each connected socket belongs to
const sessions: Sessions = {};
// The REST routes need them too, so a change in Trip settings reaches everyone who has the trip open
app.locals.live = { io, sessions };

// Requests pass two proxies (Vercel and Render), so the visitor's real IP for the rate limits
// is the second address from the end of X-Forwarded-For
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 2));
app.use(cors({ origin: CLIENT_URLS }));
app.use(express.json());

// Without a database the API answers 503 at once, instead of waiting and failing with a server error
function requireDb(_req: Request, res: Response, next: NextFunction) {
  if (isDbReady()) return next();
  res.status(503).json({ error: 'The database is not available right now — please try again in a moment' });
}

// Shows if the server and the database are working, e.g. https://<server>/api/health
app.get('/api/health', (_req, res) => {
  const db = isDbReady();
  res.status(db ? 200 : 503).json({ ok: db, database: db ? 'connected' : 'not connected' });
});

app.use('/api/auth',   requireDb, authRoutes);
app.use('/api/groups', requireDb, groupRoutes);
app.use('/api/preview', requireDb, previewRoutes);   // reads photo, title, price and location from a stay link
app.use('/api/places',  requireDb, placesRoutes);    // photos from Google Maps for stays without one
app.use('/api/files',   requireDb, fileRoutes);      // chat photos and files, profile photos (files.ts)

// Exchange rates for the budget (fx.ts)
app.get('/api/fx-rates', async (_req, res) => {
  res.json(await fxRates.get());
});

// Checks who the socket belongs to before it can send any event
io.use(socketAuth);

registerAllHandlers(io, sessions);

