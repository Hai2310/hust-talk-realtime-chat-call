// Socket.IO: presence, typing, 1:1 call state machine and mesh group meetings.
import type { Socket } from 'socket.io';
import type { CallKind, CallStatus, MediaState, SignalData } from '../src/types';
import { tokenKey, userFromToken } from './auth';
import type { Context } from './context';
import { newId, now } from './store';

const RING_TIMEOUT_MS = 40_000;
const MAX_MEETING_PEERS = 8;

interface LiveCall {
  id: string;
  conversationId: string;
  kind: CallKind;
  callerId: string;
  calleeId: string;
  callerSocket: string;
  calleeSocket?: string;
  startedAt: string;
  answeredAt?: number;
  ring: NodeJS.Timeout;
}

const calls = new Map<string, LiveCall>();

const busy = (userId: string, ctx: Context) =>
  [...calls.values()].some((c) => c.callerId === userId || c.calleeId === userId) ||
  [...ctx.meetings.values()].some((m) => [...m.peers.values()].includes(userId));

function recordCall(
  ctx: Context,
  conversationId: string,
  data: { callerId: string; participantIds: string[]; kind: CallKind; status: CallStatus; duration: number; group: boolean }
) {
  const record = { id: newId('call'), conversationId, createdAt: now(), ...data };
  ctx.db.calls.unshift(record);
  ctx.save();
  data.participantIds.forEach((id) => ctx.toUser(id, 'call:record', record));
  const conv = ctx.findConversation(conversationId);
  if (conv) {
    ctx.addMessage(conv, {
      senderId: data.callerId,
      type: 'call',
      content: '',
      call: { kind: data.kind, status: data.status, duration: data.duration, group: data.group },
    });
  }
}

function finishCall(ctx: Context, call: LiveCall, status: CallStatus) {
  if (!calls.delete(call.id)) return;
  clearTimeout(call.ring);
  const duration = call.answeredAt ? Math.round((Date.now() - call.answeredAt) / 1000) : 0;
  ctx.toUser(call.callerId, 'call:ended', { callId: call.id, status });
  ctx.toUser(call.calleeId, 'call:ended', { callId: call.id, status });
  recordCall(ctx, call.conversationId, {
    callerId: call.callerId,
    participantIds: [call.callerId, call.calleeId],
    kind: call.kind,
    status,
    duration,
    group: false,
  });
  if (status === 'missed' || status === 'cancelled') {
    ctx.notify(call.calleeId, { type: 'missed_call', actorId: call.callerId, conversationId: call.conversationId });
  }
}

function leaveMeeting(ctx: Context, conversationId: string, socketId: string) {
  const meeting = ctx.meetings.get(conversationId);
  if (!meeting?.peers.delete(socketId)) return;
  ctx.io.sockets.sockets.get(socketId)?.leave(`meet:${conversationId}`);
  ctx.io.to(`meet:${conversationId}`).emit('meet:peer-left', { conversationId, peerId: socketId });
  const conv = ctx.findConversation(conversationId);
  if (meeting.peers.size === 0) {
    ctx.meetings.delete(conversationId);
    recordCall(ctx, conversationId, {
      callerId: meeting.starterId,
      participantIds: [...meeting.everyone],
      kind: 'video',
      status: 'completed',
      duration: Math.round((Date.now() - Date.parse(meeting.startedAt)) / 1000),
      group: true,
    });
  } else if (conv) {
    ctx.pushConversation(conv);
  }
}

export function removeFromMeeting(ctx: Context, conversationId: string, userId: string) {
  const peers = ctx.meetings.get(conversationId)?.peers;
  peers?.forEach((id, socketId) => {
    if (id !== userId) return;
    ctx.io.to(socketId).emit('meet:removed', { conversationId });
    leaveMeeting(ctx, conversationId, socketId);
  });
}

type Ack = (response: Record<string, unknown>) => void;

export function setupRealtime(ctx: Context) {
  const { io, online } = ctx;

  io.use((socket, next) => {
    const user = userFromToken(ctx, socket.handshake.auth?.token);
    if (!user) return next(new Error('unauthorized'));
    socket.data.userId = user.id;
    socket.data.sessionKey = tokenKey(socket.handshake.auth.token);
    next();
  });

  io.on('connection', (socket: Socket) => {
    const userId: string = socket.data.userId;
    const key = socket.data.sessionKey;
    // kiểm tra xem phiên đăng nhập còn tồn tại và thuộc đúng người dùng không
    if (ctx.db.sessions[key] !== userId) {
      socket.disconnect(true);
      return;
    }
    socket.join(['authed', `user:${userId}`, `session:${key}`]);
    if (!online.has(userId)) online.set(userId, new Set());
    online.get(userId)!.add(socket.id);
    const self = ctx.findUser(userId);
    if (self) ctx.pushUser(self);
    ctx.deliverPending(userId);

    /** Never let a malformed client payload crash the process. */
    const on = (event: string, handler: (payload: any, ack: Ack) => void) => {
      socket.on(event, (payload: unknown, ack?: Ack) => {
        try {
          handler(payload || {}, typeof ack === 'function' ? ack : () => {});
        } catch (err) {
          console.error(`[socket] ${event}`, err);
        }
      });
    };

    const memberConversation = (id: unknown) => {
      const conv = ctx.findConversation(String(id));
      return conv && ctx.memberOf(conv, userId) ? conv : undefined;
    };

    on('typing', ({ conversationId, isTyping }) => {
      const conv = memberConversation(conversationId);
      conv?.members.forEach((m) => {
        if (m.userId !== userId) ctx.toUser(m.userId, 'typing', { conversationId, userId, isTyping: !!isTyping });
      });
    });

    // ---------- 1:1 calls ----------
    on('call:start', ({ conversationId, kind }, ack) => {
      const conv = memberConversation(conversationId);
      const calleeId = conv?.type === 'direct' ? conv.members.find((m) => m.userId !== userId)?.userId : undefined;
      if (!conv || !calleeId) return ack({ error: 'invalid' });
      if (busy(userId, ctx)) return ack({ error: 'already_in_call' });
      const callKind: CallKind = kind === 'audio' ? 'audio' : 'video';
      const offline = !online.has(calleeId);
      if (offline || busy(calleeId, ctx)) {
        recordCall(ctx, conv.id, {
          callerId: userId,
          participantIds: [userId, calleeId],
          kind: callKind,
          status: 'missed',
          duration: 0,
          group: false,
        });
        ctx.notify(calleeId, { type: 'missed_call', actorId: userId, conversationId: conv.id });
        return ack({ error: offline ? 'offline' : 'busy' });
      }
      const call: LiveCall = {
        id: newId('live'),
        conversationId: conv.id,
        kind: callKind,
        callerId: userId,
        calleeId,
        callerSocket: socket.id,
        startedAt: now(),
        ring: setTimeout(() => finishCall(ctx, call, 'missed'), RING_TIMEOUT_MS),
      };
      calls.set(call.id, call);
      ctx.toUser(calleeId, 'call:incoming', { callId: call.id, callerId: userId, kind: callKind, conversationId: conv.id });
      ack({ callId: call.id });
    });

    on('call:accept', ({ callId }, ack) => {
      const call = calls.get(callId);
      if (!call || call.calleeId !== userId || call.calleeSocket) return ack({ error: 'gone' });
      call.calleeSocket = socket.id;
      call.answeredAt = Date.now();
      clearTimeout(call.ring);
      // Stop ringing in the callee's other tabs
      socket.to(`user:${userId}`).emit('call:answered-elsewhere', { callId });
      io.to(call.callerSocket).emit('call:accepted', { callId });
      ack({ ok: true });
    });

    on('call:reject', ({ callId }) => {
      const call = calls.get(callId);
      if (call && call.calleeId === userId && !call.answeredAt) finishCall(ctx, call, 'rejected');
    });

    on('call:end', ({ callId }) => {
      const call = calls.get(callId);
      if (!call || (call.callerId !== userId && call.calleeId !== userId)) return;
      finishCall(ctx, call, call.answeredAt ? 'completed' : call.callerId === userId ? 'cancelled' : 'rejected');
    });

    const peerSocket = (call?: LiveCall) =>
      !call ? undefined : socket.id === call.callerSocket ? call.calleeSocket : socket.id === call.calleeSocket ? call.callerSocket : undefined;

    on('call:signal', ({ callId, data }: { callId: string; data: SignalData }) => {
      const target = peerSocket(calls.get(callId));
      if (target) io.to(target).emit('call:signal', { callId, data });
    });

    on('call:media', ({ callId, media }: { callId: string; media: MediaState }) => {
      const target = peerSocket(calls.get(callId));
      if (target) io.to(target).emit('call:media', { callId, media });
    });

    // ---------- group meetings (full mesh) ----------
    const media = (): MediaState => socket.data.media || { mic: false, cam: false, screen: false };

    on('meet:join', ({ conversationId, media: initial }, ack) => {
      const conv = memberConversation(conversationId);
      if (!conv || conv.type !== 'group') return ack({ error: 'invalid' });
      if (busy(userId, ctx)) return ack({ error: 'already_in_call' });
      let meeting = ctx.meetings.get(conv.id);
      const isNew = !meeting;
      if (!meeting) {
        meeting = { startedAt: now(), starterId: userId, peers: new Map(), everyone: new Set() };
        ctx.meetings.set(conv.id, meeting);
      }
      if (meeting.peers.size >= MAX_MEETING_PEERS) return ack({ error: 'full' });

      socket.data.media = initial;
      const peers = [...meeting.peers].map(([peerId, peerUser]) => ({
        peerId,
        userId: peerUser,
        media: io.sockets.sockets.get(peerId)?.data.media,
      }));
      meeting.peers.set(socket.id, userId);
      meeting.everyone.add(userId);
      socket.join(`meet:${conv.id}`);
      socket.to(`meet:${conv.id}`).emit('meet:peer-joined', { conversationId: conv.id, peerId: socket.id, userId, media: media() });
      ctx.pushConversation(conv);
      if (isNew) {
        conv.members.forEach((m) => ctx.notify(m.userId, { type: 'meeting', actorId: userId, conversationId: conv.id }));
      }
      ack({ peers });
    });

    const inMeeting = (conversationId: string) => ctx.meetings.get(conversationId)?.peers.has(socket.id);

    on('meet:signal', ({ conversationId, to, data }) => {
      if (inMeeting(conversationId) && ctx.meetings.get(conversationId)!.peers.has(to)) {
        io.to(to).emit('meet:signal', { conversationId, from: socket.id, data });
      }
    });

    on('meet:media', ({ conversationId, media: next }) => {
      if (!inMeeting(conversationId)) return;
      socket.data.media = next;
      socket.to(`meet:${conversationId}`).emit('meet:media', { conversationId, peerId: socket.id, media: next });
    });

    on('meet:leave', ({ conversationId }) => leaveMeeting(ctx, conversationId, socket.id));

    socket.on('disconnect', () => {
      calls.forEach((call) => {
        if (call.callerSocket === socket.id || call.calleeSocket === socket.id) {
          finishCall(ctx, call, call.answeredAt ? 'completed' : 'cancelled');
        }
      });
      ctx.meetings.forEach((_meeting, conversationId) => leaveMeeting(ctx, conversationId, socket.id));

      const sockets = online.get(userId);
      sockets?.delete(socket.id);
      if (sockets && sockets.size === 0) {
        online.delete(userId);
        const user = ctx.findUser(userId);
        if (user) {
          user.lastSeen = now();
          ctx.save();
          ctx.pushUser(user);
        }
      }
    });
  });
}
