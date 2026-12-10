// API tests: the real Express app (app.ts) with its routes and sockets, on an empty MongoDB in memory,
// so they never touch the database on Atlas. Supertest sends the HTTP requests without opening a port;
// the expenses are socket events, so for them the server listens on a free port and two socket clients connect.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';

// Set before the app is loaded, because the routes read them when they start
process.env.AUTH_RATE_LIMIT = '1000';      // the tests try wrong passwords on purpose, all from one address
process.env.GOOGLE_PLACES_KEY = '';        // never ask Google or Unsplash, and never send e-mails
process.env.UNSPLASH_ACCESS_KEY = '';
process.env.BREVO_API_KEY = '';
// No internet: the exchange rates come from the built-in fallback list (EUR, DKK, …) instead
vi.stubGlobal('fetch', async () => { throw new Error('no internet in the tests'); });
vi.spyOn(console, 'log').mockImplementation(() => {});
// The rates complain that there is no internet; other errors are still shown
const logError = console.error.bind(console);
vi.spyOn(console, 'error').mockImplementation((...args) => { if (!String(args[0]).startsWith('[fx-rates]')) logError(...args); });

let mongo: MongoMemoryServer;
let app: typeof import('../src/app').app;
let server: typeof import('../src/app').server;
let url = '';
const sockets: Socket[] = [];

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('tripplanner-api'));
  ({ app, server } = await import('../src/app'));
  await new Promise<void>(resolve => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
}, 60_000);

afterAll(async () => {
  sockets.forEach(s => s.disconnect());
  await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
});

// Every test starts with an empty database
beforeEach(async () => {
  await mongoose.connection.db!.dropDatabase();
});

// ── Helpers ─────────────────────────────────────────
let n = 0;
const newEmail = () => `user${++n}@test.dev`;

// The log-in cookie from an answer, as "tp_session=…", ready to send back in a Cookie header
function cookieOf(res: { headers: Record<string, unknown> }) {
  const all = (res.headers['set-cookie'] ?? []) as string[];
  return all.find(c => c.startsWith('tp_session='))?.split(';')[0] ?? '';
}
// token: the log-in cookie of this browser
async function signUp(username = 'Mia', email = newEmail(), password = 'password1') {
  const res = await request(app).post('/api/auth/register').send({ username, email, password });
  expect(res.status).toBe(201);
  return { token: cookieOf(res), user: res.body.user as { _id: string; username: string }, email, password };
}
const auth = (cookie: string) => ({ Cookie: cookie });
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

// A trip whose destination and dates are known, so it is ready for expenses at once
async function newTrip(token: string, extra: object = {}) {
  const res = await request(app).post('/api/groups').set(auth(token))
    .send({ name: 'Lisbon', destination: 'Lisbon', currency: 'EUR', dates: { mode: 'known', start: inDays(20), end: inDays(24) }, ...extra });
  expect(res.status).toBe(201);
  return res.body.inviteCode as string;
}

// A socket client that has opened the trip; resolves when the server has sent the trip ('joined')
async function openTrip(cookie: string, code: string) {
  const ticket = (await request(app).get('/api/auth/ticket').set(auth(cookie))).body.ticket;
  const socket = connect(url, { auth: { ticket }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('joined', () => resolve());
    socket.once('connect_error', reject);
    socket.emit('join', { code });
  });
  return socket;
}
const ask = <T>(socket: Socket, event: string, data: unknown) =>
  new Promise<T>(resolve => socket.emit(event, data, (answer: T) => resolve(answer)));

// ── Log-in and sign-up ──────────────────────────────
describe('log-in and sign-up', () => {
  it('signs up, logs in and restores the session with the token', async () => {
    const mia = await signUp('Mia', 'Mia@Example.com');
    // The e-mail is saved in lower case, so it works however it is typed
    const login = await request(app).post('/api/auth/login').send({ email: 'mia@example.com', password: 'password1' });
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ username: 'Mia', email: 'mia@example.com' });
    expect(login.body.user.password).toBeUndefined();

    const me = await request(app).get('/api/auth/me').set(auth(mia.token));
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('Mia');
  });

  it('refuses a wrong password, an unknown e-mail and the same e-mail twice', async () => {
    const mia = await signUp();
    const wrong = await request(app).post('/api/auth/login').send({ email: mia.email, password: 'wrong-password' });
    expect(wrong.status).toBe(401);
    // The same answer for an e-mail without an account, so nobody can find out who has one
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.dev', password: 'password1' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error).toBe(wrong.body.error);

    const twice = await request(app).post('/api/auth/register').send({ username: 'Other', email: mia.email, password: 'password1' });
    expect(twice.status).toBe(409);
  });

  it('refuses a short password and a query object instead of an e-mail (NoSQL injection)', async () => {
    const short = await request(app).post('/api/auth/register').send({ username: 'Leo', email: newEmail(), password: 'short' });
    expect(short.status).toBe(400);
    await signUp('Mia', 'mia@test.dev');
    const injection = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: 'password1' });
    expect(injection.status).toBe(400);
  });

  it('refuses requests without a valid log-in cookie', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth('tp_session=not-a-token'))).status).toBe(401);
    expect((await request(app).get('/api/groups')).status).toBe(401);
  });

  it('keeps the log-in in an httpOnly cookie, never in the answer', async () => {
    const res = await request(app).post('/api/auth/register').send({ username: 'Mia', email: newEmail(), password: 'password1' });
    const cookie = ((res.headers['set-cookie'] ?? []) as unknown as string[]).find(c => c.startsWith('tp_session='))!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(res.body.token).toBeUndefined();
  });

  it('ends the session at once on log-out, also for a copy of the cookie', async () => {
    const mia = await signUp();
    const out = await request(app).post('/api/auth/logout').set(auth(mia.token));
    expect(out.status).toBe(200);
    // The cookie is removed from the browser…
    expect(String(out.headers['set-cookie'])).toMatch(/tp_session=;/);
    // …and someone who had copied it cannot use it any more
    expect((await request(app).get('/api/auth/me').set(auth(mia.token))).status).toBe(401);
  });

  it('logs other devices out after a password change', async () => {
    const mia = await signUp();
    const laptop = cookieOf(await request(app).post('/api/auth/login').send({ email: mia.email, password: mia.password }));
    expect((await request(app).get('/api/auth/me').set(auth(laptop))).status).toBe(200);
    const change = await request(app).post('/api/auth/password').set(auth(mia.token))
      .send({ currentPassword: mia.password, newPassword: 'new-password1' });
    expect(change.status).toBe(200);
    // The other device stops working; this one stays logged in
    expect((await request(app).get('/api/auth/me').set(auth(laptop))).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth(mia.token))).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: mia.email, password: 'new-password1' })).status).toBe(200);
  });

  it('refuses a change sent from another website (CSRF)', async () => {
    const mia = await signUp();
    const res = await request(app).post('/api/groups').set(auth(mia.token)).set('Origin', 'https://evil.example')
      .send({ name: 'Lisbon', currency: 'EUR' });
    expect(res.status).toBe(403);
  });

  it('only lets a socket in with a ticket from a logged-in session', async () => {
    const refused = (auth: object) => new Promise<boolean>(resolve => {
      const s = connect(url, { auth, transports: ['websocket'], forceNew: true });
      sockets.push(s);
      s.once('connect', () => resolve(false));
      s.once('connect_error', () => resolve(true));
    });
    expect(await refused({})).toBe(true);
    const mia = await signUp();
    // The log-in cookie itself is not a ticket
    expect(await refused({ ticket: mia.token.replace('tp_session=', '') })).toBe(true);
    const ticket = (await request(app).get('/api/auth/ticket').set(auth(mia.token))).body.ticket;
    await request(app).post('/api/auth/logout').set(auth(mia.token));
    // After log-out a ticket from before does not work either
    expect(await refused({ ticket })).toBe(true);
  });
});

// ── Trips ───────────────────────────────────────────
describe('trips', () => {
  it('starts a trip at the first step the group still needs', async () => {
    const mia = await signUp();
    const ready = await newTrip(mia.token);
    const poll = await newTrip(mia.token, { destination: '', dates: { mode: 'find', fromMonth: inDays(40).slice(0, 7), toMonth: inDays(70).slice(0, 7) } });

    const a = await request(app).get(`/api/groups/${ready}/summary`).set(auth(mia.token));
    expect(a.body).toMatchObject({ phase: 'done', approvedDest: 'Lisbon', tripDuration: 5, finalDate: inDays(20) });
    const b = await request(app).get(`/api/groups/${poll}/summary`).set(auth(mia.token));
    expect(b.body).toMatchObject({ phase: 'destinations', approvedDest: null });

    const list = await request(app).get('/api/groups').set(auth(mia.token));
    expect(list.body.groups).toHaveLength(2);
  });

  it('refuses a trip without a name, in the past or longer than 90 days', async () => {
    const mia = await signUp();
    const send = (body: object) => request(app).post('/api/groups').set(auth(mia.token)).send({ name: 'Trip', currency: 'EUR', ...body });
    expect((await send({ name: '', dates: { mode: 'known', start: inDays(5), end: inDays(8) } })).status).toBe(400);
    expect((await send({ dates: { mode: 'known', start: inDays(-3), end: inDays(2) } })).status).toBe(400);
    expect((await send({ dates: { mode: 'known', start: inDays(5), end: inDays(100) } })).status).toBe(400);
  });

  it('lets a friend join with the code, and hides the trip from everyone else', async () => {
    const mia = await signUp('Mia');
    const theo = await signUp('Theo');
    const leo = await signUp('Leo');
    const code = await newTrip(mia.token);

    // The preview before joining shows only the organiser, not the members
    const preview = await request(app).get(`/api/groups/${code}`);
    expect(preview.body).toMatchObject({ name: 'Lisbon', adminUsername: 'Mia', memberCount: 1 });

    // Not a member yet: the same 404 as for a code that does not exist
    expect((await request(app).get(`/api/groups/${code}/summary`).set(auth(theo.token))).status).toBe(404);
    expect((await request(app).get('/api/groups/ZZZZZZZZ/summary').set(auth(theo.token))).status).toBe(404);

    const join = await request(app).post(`/api/groups/${code}/join`).set(auth(theo.token));
    expect(join.body).toEqual({ inviteCode: code, alreadyMember: false });
    expect((await request(app).post(`/api/groups/${code}/join`).set(auth(theo.token))).body.alreadyMember).toBe(true);

    const summary = await request(app).get(`/api/groups/${code}/summary`).set(auth(theo.token));
    expect(summary.body.members.map((m: { username: string }) => m.username)).toEqual(['Mia', 'Theo']);
    expect((await request(app).get(`/api/groups/${code}/summary`).set(auth(leo.token))).status).toBe(404);
  });

  it('only lets the organiser change or delete the trip', async () => {
    const mia = await signUp('Mia');
    const theo = await signUp('Theo');
    const code = await newTrip(mia.token);
    await request(app).post(`/api/groups/${code}/join`).set(auth(theo.token));

    // A member gets 403, also when calling the API directly without the screen
    expect((await request(app).patch(`/api/groups/${code}`).set(auth(theo.token)).send({ name: 'Theo trip' })).status).toBe(403);
    expect((await request(app).delete(`/api/groups/${code}`).set(auth(theo.token))).status).toBe(403);

    expect((await request(app).patch(`/api/groups/${code}`).set(auth(mia.token)).send({ name: 'Lisbon 2027', currency: 'DKK' })).status).toBe(200);
    const after = await request(app).get(`/api/groups/${code}/summary`).set(auth(theo.token));
    expect(after.body).toMatchObject({ name: 'Lisbon 2027', currency: 'DKK' });

    expect((await request(app).delete(`/api/groups/${code}`).set(auth(mia.token))).status).toBe(200);
    expect((await request(app).get(`/api/groups/${code}/summary`).set(auth(theo.token))).status).toBe(404);
  });

  it('makes the next member the organiser when the organiser leaves', async () => {
    const mia = await signUp('Mia');
    const theo = await signUp('Theo');
    const code = await newTrip(mia.token);
    await request(app).post(`/api/groups/${code}/join`).set(auth(theo.token));

    expect((await request(app).post(`/api/groups/${code}/leave`).set(auth(mia.token))).body).toEqual({ ok: true, deleted: false });
    const summary = await request(app).get(`/api/groups/${code}/summary`).set(auth(theo.token));
    expect(summary.body.adminUsername).toBe('Theo');
    expect(summary.body.members).toHaveLength(1);
    // The last member leaving deletes the trip
    expect((await request(app).post(`/api/groups/${code}/leave`).set(auth(theo.token))).body).toEqual({ ok: true, deleted: true });
  });
});

// ── Expenses (socket events) ────────────────────────
describe('expenses', () => {
  async function tripWithTwo() {
    const mia = await signUp('Mia');
    const theo = await signUp('Theo');
    const code = await newTrip(mia.token);
    await request(app).post(`/api/groups/${code}/join`).set(auth(theo.token));
    return { mia, theo, code, miaSocket: await openTrip(mia.token, code), theoSocket: await openTrip(theo.token, code) };
  }
  type Answer = { ok?: true; error?: string };

  it('adds an expense that the other member gets at once', async () => {
    const { mia, theo, miaSocket, theoSocket } = await tripWithTwo();
    const arrives = new Promise<{ description: string; amount: number }>(resolve => theoSocket.once('expense:new', resolve));
    const answer = await ask<Answer>(miaSocket, 'expense:add', {
      description: 'Dinner', amount: 60, currency: 'EUR', paidByUserId: mia.user._id, splitAmongUserIds: [mia.user._id, theo.user._id],
    });
    expect(answer).toEqual({ ok: true });
    expect(await arrives).toMatchObject({ description: 'Dinner', amount: 60 });
  });

  it('refuses exact amounts that do not add up, an unknown currency and a payer outside the trip', async () => {
    const { mia, theo, miaSocket } = await tripWithTwo();
    const outsider = await signUp('Leo');
    const base = { description: 'Taxi', amount: 60, currency: 'EUR', paidByUserId: mia.user._id, splitAmongUserIds: [mia.user._id, theo.user._id] };

    const shares = await ask<Answer>(miaSocket, 'expense:add', { ...base, shares: [{ userId: mia.user._id, amount: 40 }, { userId: theo.user._id, amount: 10 }] });
    expect(shares.error).toMatch(/add up to 50/);
    expect((await ask<Answer>(miaSocket, 'expense:add', { ...base, currency: 'XYZ' })).error).toBeTruthy();
    expect((await ask<Answer>(miaSocket, 'expense:add', { ...base, paidByUserId: outsider.user._id })).error).toBeTruthy();
  });

  it('only lets the person who added an expense change or delete it', async () => {
    const { mia, theo, miaSocket, theoSocket } = await tripWithTwo();
    const added = new Promise<{ _id: string }>(resolve => theoSocket.once('expense:new', resolve));
    await ask<Answer>(miaSocket, 'expense:add', {
      description: 'Villa', amount: 400, currency: 'EUR', paidByUserId: mia.user._id, splitAmongUserIds: [],
    });
    const id = (await added)._id;

    // Theo is a member, but not the author: refused, also as a plain socket event without the screen
    const edit = await ask<Answer>(theoSocket, 'expense:edit', { id, description: 'Villa', amount: 1, currency: 'EUR', paidByUserId: theo.user._id, splitAmongUserIds: [] });
    expect(edit.error).toMatch(/Only the person who added/);
    expect((await ask<Answer>(theoSocket, 'expense:remove', id)).error).toBeTruthy();

    expect(await ask<Answer>(miaSocket, 'expense:remove', id)).toEqual({ ok: true });
    // Gone for good: removing it again finds nothing
    expect((await ask<Answer>(miaSocket, 'expense:remove', id)).error).toBeTruthy();
  });
});

// ── The months of the trip ──────────────────────────
describe('changing the months', () => {
  const month = (days: number) => inDays(days).slice(0, 7);
  type Answer = { ok?: true; error?: string };

  // Mia's trip to Lisbon with the dates still to find; Theo has joined. It starts at marking days (calendar).
  async function tripToFind() {
    const mia = await signUp('Mia');
    const theo = await signUp('Theo');
    const code = await newTrip(mia.token, { dates: { mode: 'find', fromMonth: month(40), toMonth: month(70) } });
    await request(app).post(`/api/groups/${code}/join`).set(auth(theo.token));
    return { mia, theo, code, miaSocket: await openTrip(mia.token, code), theoSocket: await openTrip(theo.token, code) };
  }
  const summary = async (token: string, code: string) => (await request(app).get(`/api/groups/${code}/summary`).set(auth(token))).body;

  it('lets the organiser change them while the group marks days; more months ask everyone to check again', async () => {
    const { mia, code, miaSocket, theoSocket } = await tripToFind();
    expect((await summary(mia.token, code)).phase).toBe('calendar');
    theoSocket.emit('avail:ready');
    await new Promise(resolve => theoSocket.once('state', resolve));

    // Theo gets the new months at once, and is no longer done
    const update = new Promise<{ readyUserIds: string[]; tripWindowEnd: string }>(resolve => theoSocket.once('state', resolve));
    expect(await ask<Answer>(miaSocket, 'trip:setWindow', { fromMonth: month(40), toMonth: month(100) })).toEqual({ ok: true });
    expect(await update).toMatchObject({ readyUserIds: [] });
    const trip = await summary(mia.token, code);
    expect(trip.tripWindowStart).toBe(`${month(40)}-01`);
    expect(trip.tripWindowEnd.slice(0, 7)).toBe(month(100));
  });

  it('refuses a member who is not the organiser, wrong months, and any change after the free windows are found', async () => {
    const { miaSocket, theoSocket } = await tripToFind();
    expect(await ask<Answer>(theoSocket, 'trip:setWindow', { fromMonth: month(40), toMonth: month(70) }))
      .toEqual({ error: 'Only the organiser can change the months' });
    expect((await ask<Answer>(miaSocket, 'trip:setWindow', { fromMonth: month(70), toMonth: month(40) })).error).toBeTruthy();
    expect((await ask<Answer>(miaSocket, 'trip:setWindow', { fromMonth: month(-40), toMonth: month(40) })).error).toBeTruthy();

    miaSocket.emit('avail:compute');
    await new Promise(resolve => miaSocket.once('state', resolve));
    expect(await ask<Answer>(miaSocket, 'trip:setWindow', { fromMonth: month(40), toMonth: month(100) }))
      .toEqual({ error: "The months can only be changed while everyone marks the days they can't travel" });
  });
});

// ── Files and the socket limit ──────────────────────
describe('files', () => {
  // The smallest real PNG: one transparent pixel
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const upload = (cookie: string, query: string) => request(app).post(`/api/files${query}`).set(auth(cookie))
    .set('Content-Type', 'image/png').set('X-File-Name', 'photo.png').send(PNG);

  it('shows a chat photo only to the trip\'s members, and nothing without a log-in', async () => {
    const mia = await signUp('Mia');
    const leo = await signUp('Leo');
    const code = await newTrip(mia.token);
    const up = await upload(mia.token, `?kind=chat&trip=${code}`);
    expect(up.status).toBe(201);

    expect((await request(app).get(up.body.url)).status).toBe(401);
    // Leo is logged in but not in the trip: as if the file did not exist
    expect((await request(app).get(up.body.url).set(auth(leo.token))).status).toBe(404);
    const own = await request(app).get(up.body.url).set(auth(mia.token));
    expect(own.status).toBe(200);
    expect(own.headers['content-type']).toBe('image/png');
  });

  it('shows a profile photo to anyone logged in', async () => {
    const mia = await signUp('Mia');
    const leo = await signUp('Leo');
    const up = await upload(mia.token, '?kind=avatar');
    expect(up.status).toBe(201);
    expect((await request(app).get(up.body.url).set(auth(leo.token))).status).toBe(200);
    expect((await request(app).get(up.body.url)).status).toBe(401);
  });
});

describe('socket rate limit', () => {
  it('drops chat messages over 10 in 10 seconds and says why', async () => {
    const mia = await signUp('Mia');
    const code = await newTrip(mia.token);
    const socket = await openTrip(mia.token, code);
    const warned = new Promise<string>(resolve => socket.once('err', resolve));
    let arrived = 0;
    socket.on('msg', () => { arrived += 1; });
    for (let i = 0; i < 12; i++) socket.emit('msg', `Hello ${i}`);
    expect(await warned).toBe('Too many actions at once — please wait a few seconds');
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(arrived).toBe(10);
  });
});
