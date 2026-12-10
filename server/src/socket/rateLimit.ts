import type { AppSocket } from '../types';

// A limit on socket events, like the rate limits on the REST routes. Counted per person (all their open tabs
// together), in a window of 10 seconds: at most 60 events of any kind, and at most 10 chat messages.
// An event over the limit is dropped; when it waits for an answer, the answer says why.
// The end-to-end tests send many messages at once on purpose, so their server sets SOCKET_RATE_LIMIT higher.
const WINDOW_MS = 10_000;
const raise = Number(process.env.SOCKET_RATE_LIMIT) || 1;
const LIMITS: Record<string, number> = { all: 60 * raise, msg: 10 * raise };
const ERROR = 'Too many actions at once — please wait a few seconds';

const counts = new Map<string, { start: number; all: number; msg: number }>();

// Old windows are removed now and then, so the map does not grow forever
setInterval(() => {
  const now = Date.now();
  for (const [key, c] of counts) if (now - c.start > WINDOW_MS) counts.delete(key);
}, 60_000).unref();

export function overLimit(userId: string, event: string, now = Date.now()): boolean {
  let c = counts.get(userId);
  if (!c || now - c.start > WINDOW_MS) { c = { start: now, all: 0, msg: 0 }; counts.set(userId, c); }
  c.all += 1;
  if (event === 'msg') c.msg += 1;
  return c.all > LIMITS.all || c.msg > LIMITS.msg;
}

// For tests: forget every count
export const resetLimits = () => counts.clear();

export default function rateLimit(socket: AppSocket) {
  const userId = String(socket.data.user._id);
  socket.use(([event, ...args], next) => {
    if (!overLimit(userId, String(event))) return next();
    const ack = args[args.length - 1];
    if (typeof ack === 'function') ack({ error: ERROR });
    else socket.emit('err', ERROR);
  });
}
