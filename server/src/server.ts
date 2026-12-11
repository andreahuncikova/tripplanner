import 'dotenv/config';
import { PORT } from './config';
import { connectWithRetry } from './db';
import { server } from './app';

// Keeps trying until the database answers (db.ts); until then the API answers 503
connectWithRetry();

// A failed promise without a catch is only logged, so it does not stop the server
process.on('unhandledRejection', err => console.error('[unhandledRejection]', (err as Error)?.message || err));

server.listen(PORT, () => console.log(`\n✈️  TripPlanner  →  http://localhost:${PORT}\n`));
