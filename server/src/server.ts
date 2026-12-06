import 'dotenv/config';
import { PORT } from './config';
import { connectWithRetry } from './db';
// The app, its routes and its sockets are in app.ts, so the API tests can use them without this file
import { server } from './app';

// ── Database connection ───────────────────────────────
// Keeps trying until the database answers (see db.ts). The server starts listening right away,
// so /api/health and the 503 answers work while it is still connecting.
connectWithRetry();

// ── Global error handler ──────────────────────────────
// This catches any unhandled promise rejections anywhere in the code and logs them.
process.on('unhandledRejection', err => console.error('[unhandledRejection]', (err as Error)?.message || err));

server.listen(PORT, () => console.log(`\n✈️  TripPlanner  →  http://localhost:${PORT}\n`));
