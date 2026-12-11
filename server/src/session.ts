import crypto from 'crypto';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config';
import Session from './models/Session';
import User from './models/User';
import type { IO, JwtUser } from './types';

// Logging in and out, and who a request comes from.
// The log-in is an httpOnly cookie that JavaScript cannot read. It names a session in the database,
// so logging out deletes the session and a copied cookie stops working.
// The socket and uploads go straight to Render, where the cookie is not sent, so they use a 2-minute ticket.

export const COOKIE = 'tp_session';
const SESSION_DAYS = 7;
const TICKET_SECONDS = 120;

type TokenKind = 'session' | 'ticket';
interface Payload { _id: string; sid: string }

const sign = (p: Payload, kind: TokenKind, expiresIn: number) =>
  jwt.sign(p, JWT_SECRET, { algorithm: 'HS256', audience: kind, expiresIn });

// Checks the signature, the expiry and the kind. Only HS256 is accepted (not "none"),
// and a ticket never works as a log-in or the other way round.
export function verifyToken(token: string, kind: TokenKind): Payload {
  const p = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'], audience: kind }) as Partial<Payload>;
  if (typeof p._id !== 'string' || typeof p.sid !== 'string') throw new Error('bad token');
  return { _id: p._id, sid: p.sid };
}

// A new session and its cookie. SameSite=Lax: not sent with a request from another site (CSRF).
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
