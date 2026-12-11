import { Router, Request } from 'express';
import { v4 as uuidv4 } from 'uuid';
import rateLimit from 'express-rate-limit';
import Group, { GroupDoc } from '../models/Group';
import User from '../models/User';
import { isKnownCurrency } from '../fx';
import { coversEnabled, findCover } from '../covers';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { formatTripLabel } from '../utils';
import { checkNewTrip, checkTripChanges, normalizeInviteCode } from '../validation';
import { closeRoom, deleteTrip, getOnline, leaveTrip, sameId, serialize } from '../socket/helpers';
import { addSystemMessage } from '../messages';
import type { ChatMessage, IO, Sessions } from '../types';

const router = Router();

// The invite code protects a trip, so at most 20 wrong codes per IP address in 15 minutes
const codeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many wrong codes — please try again in 15 minutes' },
});

const userOf = (req: Request) => (req as AuthRequest).user;

// The sockets, so a change made here reaches everyone who has the trip open (set in server.ts)
const live = (req: Request) => req.app.locals.live as { io: IO; sessions: Sessions };

// Only for members. Not a member and no such trip both give 404, so outsiders cannot tell if a code exists.
async function findMyTrip(req: Request) {
  const code = normalizeInviteCode(req.params.code);
  return code ? Group.findOne({ inviteCode: code, 'members.userId': userOf(req)._id }) : null;
}

// Sends the trip and the chat message about the change to everyone who has it open
function sendChange(req: Request, g: GroupDoc, msg: ChatMessage) {
  const { io, sessions } = live(req);
  io.to(g.inviteCode).emit('msg', msg);
  io.to(g.inviteCode).emit('state', serialize(g, getOnline(sessions, g.inviteCode)));
}

// The fields of a trip whose dates are known: first day, the label on the cards and the number of days
function knownDateFields(dates: { start: string; end: string }) {
  const days = Math.round((Date.parse(dates.end) - Date.parse(dates.start)) / 86_400_000) + 1;
  return { finalDate: dates.start, finalDateLabel: formatTripLabel(dates.start, days), tripDuration: days };
}

// What the dashboard, the sidebar and the trip header get of each trip
const SUMMARY_FIELDS = 'name inviteCode phase members createdAt tripDuration adminUserId adminUsername tripWindowStart tripWindowEnd finalDate finalDateLabel currency approvedDest datesKnown';

// New trip. It starts at the first step it still needs: a known destination skips the poll,
// known dates skip marking days.
router.post('/', authMiddleware, async (req, res) => {
  try {
    const input = checkNewTrip(req.body);
    if (!input.ok) return res.status(400).json({ error: input.error });
    const { name, destination, knownDates, window, currency } = input.value;
    if (!(await isKnownCurrency(currency))) return res.status(400).json({ error: 'There is no exchange rate for this currency' });
    const { _id: userId, username, color } = userOf(req);
    const me = await User.findById(userId).select('photo').lean();
    const photo = me?.photo ?? null;
    // e.g. "A3BF92C1"
    const inviteCode = uuidv4().slice(0,8).toUpperCase();
    const dateFields = knownDates ? knownDateFields(knownDates) : null;
    const phase = destination ? (knownDates ? 'done' : 'calendar') : 'destinations';
    const group = await Group.create({
      inviteCode, name,
      adminUserId: userId, adminUsername: username,
      members:  [{ userId, username, color, photo }],
      currency,
      destinationKnown: !!destination,
      approvedDest:     destination,
      datesKnown:       !!knownDates,
      finalDate:        dateFields?.finalDate ?? null,
      finalDateLabel:   dateFields?.finalDateLabel ?? null,
      tripDuration:     dateFields?.tripDuration ?? null,
      tripWindowStart:  window?.start ?? null,
      tripWindowEnd:    window?.end ?? null,
      phase,
    });
    await addSystemMessage(group._id, `Trip "${name}" created! Code: ${inviteCode}`);
    res.status(201).json({ inviteCode, groupId: group._id });
  } catch (e) {
    console.error('[groups:create]', (e as Error).message);
    res.status(500).json({ error: 'Server error — please try again' });
  }
});

// For "Join a trip" before joining. Only the organiser's name is shown, not the other members.
router.get('/:code', codeLimiter, async (req, res) => {
  try {
    const code = normalizeInviteCode(req.params.code);
    const g = code && await Group.findOne({ inviteCode: code });
    if (!g) return res.status(404).json({ error: 'Group not found' });
    res.json({
      name: g.name, inviteCode: g.inviteCode, phase: g.phase, memberCount: g.members.length,
      adminUsername: g.adminUsername, finalDateLabel: g.finalDateLabel ?? null,
    });
  } catch (e) {
    console.error('[groups:get]', (e as Error).message);
    res.status(500).json({ error: 'Server error' });
  }
});

// The user's trips, for the dashboard
router.get('/', authMiddleware, async (req, res) => {
  try {
    const groups = await Group.find({ 'members.userId': userOf(req)._id })
      .select(SUMMARY_FIELDS + ' cover')
      .sort('-createdAt').limit(20).lean();
    // Trips without a photo search for one now, once
    if (coversEnabled()) {
      // When Unsplash does not answer, nothing is saved, so the next visit tries again
      await Promise.all(groups.filter(g => g.approvedDest && g.cover?.query !== g.approvedDest).map(async g => {
        try {
          const found = await findCover(g.approvedDest!);
          g.cover = { query: g.approvedDest!, ...found };
          await Group.updateOne({ _id: g._id }, { cover: g.cover });
        } catch (e) {
          console.error('[covers]', (e as Error).message);
        }
      }));
    }
    // The photo is only shown while it belongs to the trip's destination
    res.json({ groups: groups.map(({ cover, ...g }) => ({
      ...g,
      cover: cover?.url && cover.query === g.approvedDest ? { url: cover.url, author: cover.author!, authorUrl: cover.authorUrl! } : null,
    })) });
  } catch (e) {
    console.error('[groups:list]', (e as Error).message);
    res.status(500).json({ error: 'Server error' });
  }
});

// One trip for its members (the header and Trip settings)
router.get('/:code/summary', authMiddleware, async (req, res) => {
  try {
    const code = normalizeInviteCode(req.params.code);
    const g = code && await Group.findOne({ inviteCode: code, 'members.userId': userOf(req)._id }).select(SUMMARY_FIELDS);
    if (!g) return res.status(404).json({ error: 'Trip not found' });
    res.json(g);
  } catch (e) {
    console.error('[groups:summary]', (e as Error).message);
    res.status(500).json({ error: 'Server error' });
  }
});

// The three photo tiles on the Plan tab (stay, sights, food). Searched once, then kept with the trip.
const TILE_QUERIES = { stays: 'hotel', days: 'sightseeing', costs: 'food' } as const;
type Tile = keyof typeof TILE_QUERIES;

router.get('/:code/photos', authMiddleware, async (req, res) => {
  try {
    const code = normalizeInviteCode(req.params.code);
    const g = code && await Group.findOne({ inviteCode: code, 'members.userId': userOf(req)._id }).select('approvedDest tilePhotos');
    if (!g) return res.status(404).json({ error: 'Trip not found' });
    const dest = g.approvedDest;
    if (dest && coversEnabled() && g.tilePhotos?.query !== dest) {
      try {
        const tiles = Object.keys(TILE_QUERIES) as Tile[];
        const found = await Promise.all(tiles.map(t => findCover(`${dest} ${TILE_QUERIES[t]}`)));
        g.tilePhotos = { query: dest, ...Object.fromEntries(tiles.map((t, i) => [t, found[i] && { query: dest, ...found[i] }])) };
        await Group.updateOne({ _id: g._id }, { tilePhotos: g.tilePhotos });
      } catch (e) {
        // Unsplash did not answer: nothing is saved, so the next visit tries again
        console.error('[covers]', (e as Error).message);
      }
    }
    const photo = (t: Tile) => {
      const p = g.tilePhotos?.query === dest ? g.tilePhotos?.[t] : null;
      return p?.url ? { url: p.url, author: p.author!, authorUrl: p.authorUrl! } : null;
    };
    res.json({ stays: photo('stays'), days: photo('days'), costs: photo('costs') });
  } catch (e) {
    console.error('[groups:photos]', (e as Error).message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Join a trip with its invite code (the "Join a trip" screen). Joining twice is fine: nothing changes.
router.post('/:code/join', codeLimiter, authMiddleware, async (req, res) => {
  try {
    const code = normalizeInviteCode(req.params.code);
    const g = code && await Group.findOne({ inviteCode: code });
    if (!g) return res.status(404).json({ error: 'Group not found' });
    const { _id: userId, username, color } = userOf(req);
    if (g.members.some(m => String(m.userId) === String(userId)))
      return res.json({ inviteCode: g.inviteCode, alreadyMember: true });

    const me = await User.findById(userId).select('photo').lean();
    const photo = me?.photo ?? null;
    g.members.push({ userId, username, color, photo });
    await g.save();
    await addSystemMessage(g._id, `${username} joined the trip.`);
    res.json({ inviteCode: g.inviteCode, alreadyMember: false });
  } catch (e) {
    console.error('[groups:join]', (e as Error).message);
    res.status(500).json({ error: 'Server error — please try again' });
  }
});

// "Leave trip". If the organiser leaves, the next member takes over; the last one out deletes the trip.
router.post('/:code/leave', authMiddleware, async (req, res) => {
  try {
    const g = await findMyTrip(req);
    if (!g) return res.status(404).json({ error: 'Trip not found' });
    const { _id: userId, username } = userOf(req);
    const msg = await leaveTrip(g, userId, username);
    // Their open tabs stop getting the trip's messages
    const { io, sessions } = live(req);
    closeRoom(io, sessions, g.inviteCode, userId);
    if (msg) sendChange(req, g, msg);
    res.json({ ok: true, deleted: !msg });
  } catch (e) {
    console.error('[groups:leave]', (e as Error).message);
    res.status(500).json({ error: 'Server error — please try again' });
  }
});

// Trip settings: the organiser changes the name, the currency or the dates. Only what is sent changes.
router.patch('/:code', authMiddleware, async (req, res) => {
  try {
    const input = checkTripChanges(req.body);
    if (!input.ok) return res.status(400).json({ error: input.error });
    const g = await findMyTrip(req);
    if (!g) return res.status(404).json({ error: 'Trip not found' });
    const me = userOf(req);
    if (!sameId(g.adminUserId, me._id)) return res.status(403).json({ error: 'Only the organiser can change the trip' });
    const { name, currency, dates } = input.value;
    if (currency && !(await isKnownCurrency(currency))) return res.status(400).json({ error: 'There is no exchange rate for this currency' });
    // Only dates entered when the trip was made can be changed here, not voted ones
    if (dates && !g.datesKnown) return res.status(400).json({ error: 'The group chooses the dates in the Plan tab' });

    // Everyone sees what changed in the chat, e.g. "Mia renamed the trip to "Bali 2027"."
    const changed: string[] = [];
    if (name && name !== g.name) {
      g.name = name;
      changed.push(`renamed the trip to "${name}"`);
    }
    if (currency && currency !== g.currency) {
      g.currency = currency;
      changed.push(`changed the currency to ${currency}`);
    }
    if (dates) {
      const fields = knownDateFields(dates);
      if (fields.finalDate !== g.finalDate || fields.tripDuration !== g.tripDuration) {
        g.set(fields);
        changed.push(`changed the dates to ${fields.finalDateLabel}`);
      }
    }
    if (changed.length) {
      await g.save();
      sendChange(req, g, await addSystemMessage(g._id, `${me.username} ${changed.join(' and ')}.`));
    }
    res.json({ ok: true });
  } catch (e) {
    console.error('[groups:update]', (e as Error).message);
    res.status(500).json({ error: 'Server error — please try again' });
  }
});

// "Delete trip" (organiser only). Everyone who has it open is sent back to their trips.
router.delete('/:code', authMiddleware, async (req, res) => {
  try {
    const g = await findMyTrip(req);
    if (!g) return res.status(404).json({ error: 'Trip not found' });
    if (!sameId(g.adminUserId, userOf(req)._id)) return res.status(403).json({ error: 'Only the organiser can delete the trip' });
    await deleteTrip(g);
    // The organiser is taken out first: they already see "Trip deleted" on their own screen
    const { io, sessions } = live(req);
    closeRoom(io, sessions, g.inviteCode, userOf(req)._id);
    io.to(g.inviteCode).emit('group:deleted');
    closeRoom(io, sessions, g.inviteCode);
    res.json({ ok: true });
  } catch (e) {
    console.error('[groups:delete]', (e as Error).message);
    res.status(500).json({ error: 'Server error — please try again' });
  }
});

export default router;
