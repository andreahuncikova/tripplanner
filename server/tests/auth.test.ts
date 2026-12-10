import { describe, it, expect, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { readBearer } from '../src/middleware/auth';
import { readCookie, verifyToken } from '../src/session';
import { overLimit, resetLimits } from '../src/socket/rateLimit';
import { JWT_SECRET } from '../src/config';

const payload = { _id: '64b000000000000000000001', sid: 'a'.repeat(48) };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (extra: jwt.SignOptions = {}) => jwt.sign(payload, JWT_SECRET, { algorithm: 'HS256', audience: 'session', expiresIn: '7d', ...extra });

describe('readBearer', () => {
  it('reads the ticket from "Bearer <ticket>"', () => {
    expect(readBearer('Bearer abc.def.ghi')).toBe('abc.def.ghi');
  });

  it('rejects anything else', () => {
    expect(readBearer(undefined)).toBeNull();
    expect(readBearer('')).toBeNull();
    expect(readBearer('abc.def.ghi')).toBeNull();
    expect(readBearer('Token abc.def.ghi')).toBeNull();
    expect(readBearer('Bearer')).toBeNull();
  });
});

describe('readCookie', () => {
  it('finds the log-in cookie among the others', () => {
    expect(readCookie('theme=dark; tp_session=abc.def.ghi; lang=en')).toBe('abc.def.ghi');
    expect(readCookie('tp_session=abc.def=')).toBe('abc.def=');
  });

  it('is null without it', () => {
    expect(readCookie(undefined)).toBeNull();
    expect(readCookie('tp_sessionx=abc; other=1')).toBeNull();
  });
});

describe('verifyToken', () => {
  it('accepts a token signed by the server, of the right kind', () => {
    expect(verifyToken(session(), 'session')).toEqual(payload);
  });

  it('never takes a ticket as a log-in cookie, or the other way round', () => {
    const ticket = jwt.sign(payload, JWT_SECRET, { algorithm: 'HS256', audience: 'ticket', expiresIn: 120 });
    expect(() => verifyToken(ticket, 'session')).toThrow();
    expect(() => verifyToken(session(), 'ticket')).toThrow();
    // A token from the old app, without a kind
    expect(() => verifyToken(jwt.sign(payload, JWT_SECRET, { algorithm: 'HS256' }), 'session')).toThrow();
  });

  it('rejects a token signed with another secret', () => {
    const token = jwt.sign(payload, 'x'.repeat(64), { algorithm: 'HS256', audience: 'session' });
    expect(() => verifyToken(token, 'session')).toThrow();
  });

  it('rejects a token with the "none" algorithm', () => {
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...payload, aud: 'session' })}.`;
    expect(() => verifyToken(token, 'session')).toThrow();
  });

  it('rejects the right secret with another algorithm', () => {
    expect(() => verifyToken(session({ algorithm: 'HS512' }), 'session')).toThrow();
  });

  it('rejects an expired token', () => {
    expect(() => verifyToken(session({ expiresIn: -60 }), 'session')).toThrow();
  });

  it('rejects a token whose content was changed', () => {
    const [header, , signature] = session().split('.');
    const changed = `${header}.${b64({ ...payload, _id: '64b000000000000000000002', aud: 'session' })}.${signature}`;
    expect(() => verifyToken(changed, 'session')).toThrow();
  });
});

describe('socket rate limit', () => {
  beforeEach(() => resetLimits());

  it('allows 10 chat messages in 10 seconds, then drops them until the window is over', () => {
    const now = 1_000_000;
    for (let i = 0; i < 10; i++) expect(overLimit('mia', 'msg', now)).toBe(false);
    expect(overLimit('mia', 'msg', now + 1000)).toBe(true);
    // Another person has their own count
    expect(overLimit('theo', 'msg', now + 1000)).toBe(false);
    expect(overLimit('mia', 'msg', now + 10_001)).toBe(false);
  });

  it('allows 60 events of any kind in 10 seconds', () => {
    const now = 1_000_000;
    for (let i = 0; i < 60; i++) expect(overLimit('mia', 'dest:vote', now)).toBe(false);
    expect(overLimit('mia', 'typing', now)).toBe(true);
  });
});
