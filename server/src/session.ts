import crypto from 'crypto';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config';
import Session from './models/Session';
import User from './models/User';
import type { IO, JwtUser } from './types';

// Logging in, out, and who a request comes from.
//
// The log-in token is an httpOnly cookie, so JavaScript in the page cannot read it (an XSS attack cannot steal it).
// Vercel forwards /api to this server (client/vercel.json), so for the browser the cookie belongs to the app's own
// domain and is a normal first-party cookie. The token names a session in the database: logging out deletes it.
//
// Socket.IO and uploads go straight to this server (Vercel does not forward WebSockets), where the cookie is not sent.
// For them the client asks for a ticket: a token that works for 2 minutes and only for connecting or uploading.

export const COOKIE = 'tp_session';
const SESSION_DAYS = 7;
const TICKET_SECONDS = 120;

type TokenKind = 'session' | 'ticket';
interface Payload { _id: string; sid: string }

const sign = (p: Payload, kind: TokenKind, expiresIn: number) =>
  jwt.sign(p, JWT_SECRET, { algorithm: 'HS256', audience: kind, expiresIn });

// Checks the signature, the expiry date and the kind. The algorithm is fixed to HS256, so a token that claims
// another algorithm (for example "none") is rejected, and a ticket never works as a log-in cookie or the other way.
export function verifyToken(token: string, kind: TokenKind): Payload {
  const p = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'], audience: kind }) as Partial<Payload>;
  if (typeof p._id !== 'string' || typeof p.sid !== 'string') throw new Error('bad token');
  return { _id: p._id, sid: p.sid };
}

// Logs this browser in: a new session and its cookie. httpOnly: not readable by JavaScript.
// SameSite=Lax: not sent with a form or request from another site (no CSRF). Secure on Render (https).
export async function startSession(req: Request, res: Response, userId: unknown): Promise<string> {
  const sid = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await Session.create({ sid, userId, expiresAt });
  res.cookie(COOKIE, sign({ _id: String(userId), sid }, 'session', SESSION_DAYS * 86_400), {
    httpOnly: true, secure: req.secure, sameSite: 'lax', path: '/', expires: expiresAt,
  });
  return sid;
}

export function clearCookie(req: Request, res: Response) {
  res.clearCookie(COOKIE, { httpOnly: true, secure: req.secure, sameSite: 'lax', path: '/' });
}

// The cookie from the request's Cookie header, or null
export function readCookie(header: string | undefined): string | null {
  for (const part of (header || '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === COOKIE && value.length) return decodeURIComponent(value.join('='));
  }
  return null;
}

// The user of a valid token whose session still exists, with the name and colour as they are now; otherwise null
export async function sessionUser(p: Payload): Promise<JwtUser | null> {
  const [session, user] = await Promise.all([
    Session.exists({ sid: p.sid, userId: p._id }),
    User.findById(p._id),
  ]);
  if (!session || !user) return null;
  const safe = user.toSafe();
  return { ...safe, _id: String(safe._id), sid: p.sid };
}

export const ticketFor = (user: JwtUser) => sign({ _id: user._id, sid: user.sid }, 'ticket', TICKET_SECONDS);

// Each socket joins the room of its session, so logging out can close it
export const sessionRoom = (sid: string) => `session:${sid}`;

// Logs one device out: its session is deleted and its open sockets are closed
export async function endSession(sid: string, io?: IO) {
  await Session.deleteOne({ sid });
  io?.in(sessionRoom(sid)).disconnectSockets(true);
}

// After a password change or reset: every other device of the user is logged out
export async function endOtherSessions(userId: unknown, keepSid: string | null, io?: IO) {
  const others = await Session.find({ userId, ...(keepSid && { sid: { $ne: keepSid } }) }, { sid: 1 }).lean();
  await Session.deleteMany({ _id: { $in: others.map(s => s._id) } });
  for (const s of others) io?.in(sessionRoom(s.sid)).disconnectSockets(true);
}
