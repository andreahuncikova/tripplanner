import Group from '../models/Group';
import { checkTransport } from '../validation';
import { isKnownCurrency } from '../fx';
import { addDay, TRAVEL_DAYS } from '../../../shared/nights';
import { broadcastState, sameId } from './helpers';
import type { AppSocket, Ctx, TransportResult } from '../types';

const MAX_TRANSPORTS = 100;

// Transport on the Stays tab: how the group travels, with a day of the trip, so it shows in the Itinerary.
// Like the activities, every member may add it, and only who added it, or the organiser, may change or remove it.
// Each event answers with an acknowledgement, so the form can show why something was refused.
export default function register(socket: AppSocket, { io, sessions, userId }: Ctx) {
  const answer = (ack: unknown) => (typeof ack === 'function' ? ack as (r: TransportResult) => void : () => {});

  // The open trip and the days a ride can be on: the trip and the travel days around it; transport needs the dates
  async function openTrip() {
    const s = sessions[socket.id];
    if (!s) return null;
    const g = await Group.findOne({ inviteCode: s.code });
    if (!g?.finalDate || !g.tripDuration) return null;
    return { s, g, days: { start: addDay(g.finalDate, -TRAVEL_DAYS), end: addDay(g.finalDate, g.tripDuration - 1 + TRAVEL_DAYS) } };
  }
  async function check(data: unknown, open: NonNullable<Awaited<ReturnType<typeof openTrip>>>) {
    const input = checkTransport(data, open.days, open.g.currency || 'EUR');
    if (input.ok && input.value.price && !(await isKnownCurrency(input.value.price.currency))) {
      return { ok: false as const, error: 'There is no exchange rate for this currency' };
    }
    return input;
  }

  socket.on('transport:add', async (data, ack) => {
    const reply = answer(ack);
    try {
      const open = await openTrip();
      if (!open) return reply({ error: 'Transport can be added when the trip has dates' });
      const input = await check(data, open);
      if (!input.ok) return reply({ error: input.error });
      if (open.g.transports.length >= MAX_TRANSPORTS) return reply({ error: `A trip can have at most ${MAX_TRANSPORTS} rides` });
      open.g.transports.push({ ...input.value, userId });
      await open.g.save();
      reply({ ok: true });
      await broadcastState(io, sessions, open.s.code);
    } catch (e) {
      console.error('[transport:add]', (e as Error).message);
      reply({ error: 'Server error — please try again' });
    }
  });

  socket.on('transport:edit', async (data, ack) => {
    const reply = answer(ack);
    try {
      const open = await openTrip();
      if (!open) return reply({ error: 'Open the trip first' });
      const t = open.g.transports.id(data?.id);
      if (!t) return reply({ error: 'This transport no longer exists' });
      if (!sameId(t.userId, userId) && !sameId(open.g.adminUserId, userId)) {
        return reply({ error: 'Only who added it, or the organiser, can change it' });
      }
      const input = await check(data, open);
      if (!input.ok) return reply({ error: input.error });
      t.set(input.value);
      await open.g.save();
      reply({ ok: true });
      await broadcastState(io, sessions, open.s.code);
    } catch (e) {
      console.error('[transport:edit]', (e as Error).message);
      reply({ error: 'Server error — please try again' });
    }
  });

  // The expense made from it stays in the budget, because money was really paid
  socket.on('transport:remove', async (id, ack) => {
    const reply = answer(ack);
    try {
      const open = await openTrip();
      if (!open) return reply({ error: 'Open the trip first' });
      const t = open.g.transports.id(id);
      if (!t) return reply({ error: 'This transport no longer exists' });
      if (!sameId(t.userId, userId) && !sameId(open.g.adminUserId, userId)) {
        return reply({ error: 'Only who added it, or the organiser, can remove it' });
      }
      t.deleteOne();
      await open.g.save();
      reply({ ok: true });
      await broadcastState(io, sessions, open.s.code);
    } catch (e) {
      console.error('[transport:remove]', (e as Error).message);
      reply({ error: 'Server error — please try again' });
    }
  });
}
