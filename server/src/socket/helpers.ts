import { Types } from 'mongoose';
import Group, { GroupDoc, IGroup } from '../models/Group';
import { ts } from '../utils';
import { addSystemMessage, deleteMessages } from '../messages';
import { deleteStays, removeLikes } from '../stays';
import { deleteTripFiles } from '../files';
import type { ChatMessage, IO, OnlineUser, Session, Sessions, TripState } from '../types';

// The sockets that have this trip open
function getOnline(sessions: Sessions, code: string): Session[] {
  return Object.values(sessions).filter(s => s.code === code);
}

// Who is online, once per person even with two tabs open
function toOnline(list: Session[]): OnlineUser[] {
  const byUser = new Map<string, OnlineUser>();
  for (const s of list) byUser.set(String(s.userId), { username: s.username, color: s.color });
  return [...byUser.values()];
}

// User ids come as ObjectIds from the database and as strings from the token, so they are compared as text
type Id = { toString(): string } | null | undefined;
const sameId = (a: Id, b: Id) => a != null && b != null && String(a) === String(b);
const hasId  = (list: Id[], id: Id) => list.some(x => sameId(x, id));
// The user id from the token is text; lists in the database hold ObjectIds
const objectId = (id: string) => new Types.ObjectId(id);

// Keeps only the ids of people who are members of the trip, each once (e.g. who shares an expense)
function memberIds(g: Pick<IGroup, 'members'>, ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const members = new Set(g.members.map(m => String(m.userId)));
  return [...new Set(ids.map(String))].filter(id => members.has(id));
}

// When someone leaves, their votes no longer count. Their expenses stay, because the money is still part of the trip.
function removeMemberTraces(g: IGroup, userId: Id) {
  const without = (list: Id[]) => list.filter(x => !sameId(x, userId));
  g.destinations.forEach(d => { d.voterIds = without(d.voterIds) as typeof d.voterIds; });
  g.dateRanges.forEach(r => { r.voterIds = without(r.voterIds) as typeof r.voterIds; });
  g.readyUserIds = without(g.readyUserIds) as typeof g.readyUserIds;
}

// Deletes a trip together with its chat messages, stays and chat files
async function deleteTrip(g: GroupDoc) {
  await g.deleteOne();
  await deleteMessages(g._id);
  await deleteStays(g._id);
  await deleteTripFiles(g._id);
}

// Only who added an expense may change it. The organiser may only when that person has left the trip.
function mayChangeExpense(g: Pick<IGroup, 'members' | 'adminUserId'>, authorId: Id, userId: Id): boolean {
  if (sameId(authorId, userId)) return true;
  const authorLeft = !g.members.some(m => sameId(m.userId, authorId));
  return authorLeft && sameId(g.adminUserId, userId);
}

// When the organiser leaves, the next member becomes the organiser; the last one out deletes the trip.
// Returns the chat message for the others, or null when the trip was deleted.
async function leaveTrip(g: GroupDoc, userId: Id, username: string): Promise<ChatMessage | null> {
  const wasAdmin = sameId(g.adminUserId, userId);
  g.set('members', g.members.filter(m => !sameId(m.userId, userId)));
  removeMemberTraces(g, userId);
  await removeLikes(g._id, userId);
  if (!g.members.length) {
    await deleteTrip(g);
    return null;
  }
  if (wasAdmin) {
    g.adminUserId   = g.members[0].userId;
    g.adminUsername = g.members[0].username;
  }
  await g.save();
  return addSystemMessage(g._id, wasAdmin
    ? `${username} left. ${g.adminUsername} is now the organiser.`
    : `${username} left the trip.`);
}

// Takes one person's sockets (or everyone's, without userId) out of the trip's room
function closeRoom(io: IO, sessions: Sessions, code: string, userId?: Id) {
  for (const [socketId, s] of Object.entries(sessions)) {
    if (s.code !== code || (userId != null && !sameId(s.userId, userId))) continue;
    delete sessions[socketId];
    io.in(socketId).socketsLeave(code);
  }
}

// Socket.IO sends documents as JSON, so ids and dates arrive as text, as in shared/types.ts.
// TypeScript cannot prove that, so we tell it here.
function toClient<T>(doc: unknown): T {
  return doc as T;
}

// Only the fields the client needs, without internal ones like __v
function serialize(g: IGroup, onlineList?: Session[]): TripState {
  return toClient<TripState>({
    inviteCode:        g.inviteCode,
    name:              g.name,
    phase:             g.phase,
    tripDuration:      g.tripDuration,
    tripWindowStart:   g.tripWindowStart,
    tripWindowEnd:     g.tripWindowEnd,
    destinationKnown:  g.destinationKnown,
    datesKnown:        g.datesKnown,
    currency:          g.currency,
    adminUserId:       g.adminUserId,
    adminUsername:     g.adminUsername,
    members:           g.members,
    destinations:      g.destinations,
    approvedDest:      g.approvedDest,
    availability:      g.availability,
    readyUserIds:      g.readyUserIds,
    dateRanges:        g.dateRanges,
    finalDate:         g.finalDate,
    finalDateLabel:    g.finalDateLabel,
    activities:        g.activities,
    // Trips from before transport existed have none
    transports:        g.transports ?? [],
    expenses:          g.expenses,
    // Trips from before payments existed have none
    payments:          g.payments ?? [],
    online:            toOnline(onlineList || []),
  });
}

// Sends the newest state of the trip to everyone who has it open
async function broadcastState(io: IO, sessions: Sessions, code: string) {
  const g = await Group.findOne({ inviteCode: code }).lean();
  if (!g) return;
  io.to(code).emit('state', serialize(g, getOnline(sessions, code)));
}

export { ts, toClient, getOnline, toOnline, serialize, broadcastState, sameId, hasId, objectId, memberIds, removeMemberTraces, leaveTrip, deleteTrip, closeRoom, mayChangeExpense };
