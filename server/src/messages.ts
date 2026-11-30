import type { Types } from 'mongoose';
import Message from './models/Message';
import { ts } from './utils';
import type { ChatFile, ChatMessage, LinkPreview } from '../../shared/types';

type GroupId = Types.ObjectId | string;

// How many of the newest messages the client gets when it opens a trip, and how many older ones each time it scrolls up
export const HISTORY = 60;

// What the client sees of a message: its id (to add the link preview later), no groupId or createdAt
function toChat(m: {
  _id?: unknown; userId?: unknown; username?: string | null; color?: string | null; text?: string | null; time?: string | null;
  system?: boolean | null; preview?: unknown; file?: { url?: string | null; type?: string | null; name?: string | null; size?: number | null } | null;
  saved?: { userId?: unknown; username?: string | null; at?: Date | null } | null;
}): ChatMessage {
  const f = m.file;
  const sv = m.saved;
  return {
    ...(m._id != null && { _id: String(m._id) }),
    ...(m.userId != null && { userId: String(m.userId) }),
    ...(m.username != null && { username: m.username }),
    ...(m.color != null && { color: m.color }),
    text: m.text ?? '',
    time: m.time ?? '',
    ...(m.system && { system: true }),
    ...(m.preview != null && { preview: m.preview as LinkPreview }),
    ...(f?.url && { file: { url: f.url, type: f.type as ChatFile['type'], name: f.name ?? 'file', size: f.size ?? 0 } }),
    ...(sv?.at && { saved: { userId: String(sv.userId), username: sv.username ?? '', at: sv.at.toISOString() } }),
  };
}

// Saves the link preview of a message once the server has read the page
async function setPreview(messageId: string, preview: LinkPreview) {
  await Message.updateOne({ _id: messageId }, { preview });
}

// Saves a message someone wrote (with a file they uploaded, or none) and returns it as the client sees it
async function addMessage(groupId: GroupId, from: { userId: string; username: string; color: string }, text: string, file?: ChatFile) {
  const m = await Message.create({ groupId, ...from, text, time: ts(), ...(file && { file }) });
  return toChat(m);
}

// Saves a message from the server itself (e.g. "Mia joined the trip.") and returns it
async function addSystemMessage(groupId: GroupId, text: string) {
  const m = await Message.create({ groupId, username: 'System', text, time: ts(), system: true });
  return toChat(m);
}

// The newest messages of a trip, oldest first, as the chat shows them
async function lastMessages(groupId: GroupId, limit = HISTORY) {
  const list = await Message.find({ groupId }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();
  return list.reverse().map(toChat);
}

// The messages written before the message beforeId, oldest first, at most `limit`, and whether there are even older ones.
// Message ids are MongoDB ids, which start with the time they were made, so "older" is "a smaller id".
async function olderMessages(groupId: GroupId, beforeId: string, limit = HISTORY) {
  const list = await Message.find({ groupId, _id: { $lt: beforeId } }).sort({ _id: -1 }).limit(limit + 1).lean();
  const more = list.length > limit;
  return { messages: list.slice(0, limit).reverse().map(toChat), more };
}

// How many saved messages a trip shows; more than this is no longer a short list to look things up in
const SAVED_MAX = 100;

// The trip's Saved list, newest saved first
async function savedMessages(groupId: GroupId) {
  const list = await Message.find({ groupId, saved: { $exists: true } }).sort({ 'saved.at': -1 }).limit(SAVED_MAX).lean();
  return list.map(toChat);
}

// Saves a message of this trip to the Saved list (by: who did it), or takes it out (by null).
// Messages from the server itself are not saved. Returns the message as it is now, or null when there is none.
async function setSaved(groupId: GroupId, messageId: string, by: { userId: string; username: string } | null) {
  const change = by ? { $set: { saved: { ...by, at: new Date() } } } : { $unset: { saved: 1 } };
  const m = await Message.findOneAndUpdate({ _id: messageId, groupId, system: { $ne: true } }, change, { new: true }).lean();
  return m ? toChat(m) : null;
}

// Called when a trip is deleted, so its messages do not stay behind
async function deleteMessages(groupId: GroupId) {
  await Message.deleteMany({ groupId });
}

export { addMessage, addSystemMessage, lastMessages, olderMessages, savedMessages, setSaved, deleteMessages, setPreview, toChat };
