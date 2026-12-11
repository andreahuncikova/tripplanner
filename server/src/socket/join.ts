import Group from '../models/Group';
import { normalizeInviteCode } from '../validation';
import { getOnline, serialize, toOnline } from './helpers';
import { lastMessages, savedMessages } from '../messages';
import { staysState } from '../stays';
import type { AppSocket, Ctx } from '../types';

export default function register(socket: AppSocket, { io, sessions, userId, username, color }: Ctx) {
  // Counts joins and closes on this socket, so a join that is still loading when the user
  // has already closed the trip (or opened another one) does not put them back in that room
  let latest = 0;

  // Takes this socket out of the trip it has open, if any, and updates the online list there
  function leaveRoom() {
    const s = sessions[socket.id];
    if (!s) return;
    delete sessions[socket.id];
    socket.leave(s.code);
    io.to(s.code).emit('online', toOnline(getOnline(sessions, s.code)));
  }

  socket.on('join', async data => {
    const n = ++latest;
    try {
      const inviteCode = normalizeInviteCode(data?.code);
      // Only members. Joining is POST /api/groups/:code/join, which has a rate limit against guessing codes
      const g = inviteCode && await Group.findOne({ inviteCode, 'members.userId': userId });
      if (n !== latest) return;
      if (!g || !inviteCode) { socket.emit('err', 'Trip not found'); return; }
      const [messages, saved, stays] = await Promise.all([lastMessages(g._id), savedMessages(g._id), staysState(g)]);
      if (n !== latest) return;

      // One socket serves the whole app, so a trip opened before this one is left first
      if (sessions[socket.id]?.code !== inviteCode) leaveRoom();

      sessions[socket.id] = { userId, username, color, code: inviteCode, groupId: String(g._id) };
      // The room is named by the invite code
      socket.join(inviteCode);

      // The trip, the newest messages and the saved ones
      socket.emit('joined', { ...serialize(g, getOnline(sessions, inviteCode)), messages, saved });
      socket.emit('stays', stays);

      io.to(inviteCode).emit('online', toOnline(getOnline(sessions, inviteCode)));
    } catch (e) { console.error('[join]', (e as Error).message); }
  });

  // The user left the trip screen (e.g. went back to the dashboard)
  socket.on('trip:close', () => {
    latest++;
    leaveRoom();
  });

  socket.on('disconnect', leaveRoom);
}
