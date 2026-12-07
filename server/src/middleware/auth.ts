import { Request, Response, NextFunction } from 'express';
import { CLIENT_URLS } from '../config';
import { readCookie, sessionRoom, sessionUser, verifyToken } from '../session';
import type { AppSocket, JwtUser } from '../types';

// A request that went through authMiddleware, so req.user is always set
export interface AuthRequest extends Request {
  user: JwtUser;
}

// Reads a ticket from an "Authorization: Bearer <ticket>" header (uploads, see session.ts)
export function readBearer(header: string | undefined): string | null {
  const [type, token] = (header || '').split(' ');
  return type === 'Bearer' && token ? token : null;
}

// A request that changes something must come from the app itself. SameSite=Lax already keeps the cookie off
// requests from other sites; this also refuses one whose Origin is another site (defence in depth against CSRF).
// Requests without an Origin (not from a browser page) carry no cookie of a visitor anyway.
export function fromOwnSite(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const origin = req.get('Origin');
  return !origin || CLIENT_URLS.includes(origin.replace(/\/$/, '')) || origin === `${req.protocol}://${req.get('host')}`;
}

async function check(req: Request, res: Response, next: NextFunction, allowTicket: boolean) {
  if (!fromOwnSite(req)) return res.status(403).json({ error: 'This request is not allowed from another site' });
  const cookie = readCookie(req.headers.cookie);
  const ticket = allowTicket ? readBearer(req.headers.authorization) : null;
  if (!cookie && !ticket) return res.status(401).json({ error: 'Not logged in' });

  let payload;
  try {
    payload = cookie ? verifyToken(cookie, 'session') : verifyToken(ticket!, 'ticket');
  } catch {
    return res.status(401).json({ error: 'Your session has ended — please log in again' });
  }

  let user: JwtUser | null;
  try {
    user = await sessionUser(payload);
  } catch (e) {
    // A database problem is not the user's fault, so it must not look like a bad log-in
    console.error('[auth]', (e as Error).message);
    return res.status(503).json({ error: 'The database is not available right now — please try again in a moment' });
  }
  // Logged out, the password was changed on another device, or the account was deleted
  if (!user) return res.status(401).json({ error: 'Your session has ended — please log in again' });
  (req as AuthRequest).user = user;
  next();
}

// The log-in cookie, for every REST route
export const authMiddleware = (req: Request, res: Response, next: NextFunction) => check(req, res, next, false);
// The cookie or a ticket, for uploads, which go straight to this server
export const authOrTicket = (req: Request, res: Response, next: NextFunction) => check(req, res, next, true);

// Sockets: the client sends a ticket in io({ auth: cb => cb({ ticket }) }), asking for a new one on every reconnect
export async function socketAuth(socket: AppSocket, next: (err?: Error) => void) {
  const ticket = socket.handshake.auth?.ticket;
  if (typeof ticket !== 'string' || !ticket) return next(new Error('auth'));
  try {
    const user = await sessionUser(verifyToken(ticket, 'ticket'));
    if (!user) return next(new Error('auth'));
    // socket.data is the place Socket.IO gives us for our own data on each connection
    socket.data.user = user;
    // Logging out closes the sockets of the session (session.ts)
    socket.join(sessionRoom(user.sid));
    next();
  } catch {
    next(new Error('auth'));
  }
}
