// Shared server state: presence, per-viewer serialisation and push helpers.
import type { Server as SocketIOServer } from 'socket.io';
import type {
  AppNotification,
  Conversation,
  Me,
  Message,
  User,
} from '../src/types';
import { needsDelivery } from '../shared/receipts';
import { newId, now, type Store, type StoredConversation, type StoredUser } from './store';

export function createContext(io: SocketIOServer, store: Store) {
  const { db, save } = store;
  const online = new Map<string, Set<string>>(); // userId -> socketIds
  const meetings = new Map<string, { startedAt: string; starterId: string; peers: Map<string, string>; everyone: Set<string> }>();

  // Derived indexes share the stored objects, so edits/reactions stay visible.
  const rooms = new Map<string, Message[]>();
  const byId = new Map<string, Message>();
  const indexMessage = (message: Message) => {
    const list = rooms.get(message.conversationId) ?? [];
    list.push(message);
    rooms.set(message.conversationId, list);
    byId.set(message.id, message);
  };
  db.messages.forEach(indexMessage);
  const messagesFor = (id: string): readonly Message[] => rooms.get(id) ?? [];
  const findMessage = (id: string) => byId.get(id);
  const removeMessages = (id: string) => {
    for (const message of messagesFor(id)) byId.delete(message.id);
    rooms.delete(id);
    db.messages = db.messages.filter(m => m.conversationId !== id);
  };
  const findUser = (id: string) => db.users.find((u) => u.id === id);
  const findConversation = (id: string) => db.conversations.find((c) => c.id === id);
  const memberOf = (conv: StoredConversation, userId: string) => conv.members.find((m) => m.userId === userId);

  const publicUser = (u: StoredUser): User => ({
    id: u.id,
    name: u.name,
    email: u.email,
    avatar: u.avatar,
    mssv: u.mssv,
    faculty: u.faculty,
    bio: u.bio,
    statusMessage: u.statusMessage,
    lastSeen: u.showOnline ? u.lastSeen : undefined,
    role: u.role,
    status: u.showOnline && online.has(u.id) ? u.preferredStatus : 'offline',
  });

  const meUser = (u: StoredUser): Me => ({
    ...publicUser(u),
    preferredStatus: u.preferredStatus,
    showOnline: u.showOnline,
  });

  const viewConversation = (conv: StoredConversation, userId: string): Conversation => {
    const me = memberOf(conv, userId)!;
    let lastMessage: Message | undefined;
    let unreadCount = 0;
    for (const m of messagesFor(conv.id)) {
      lastMessage = m;
      if (m.senderId !== userId && m.type !== 'system' && m.createdAt > (me.lastReadAt || me.joinedAt)) {
        unreadCount++;
      }
    }
    const meeting = meetings.get(conv.id);
    return {
      id: conv.id,
      type: conv.type,
      name: conv.name,
      avatar: conv.avatar,
      description: conv.description,
      members: conv.members.map(({ userId, role, joinedAt, lastReadAt }) => ({ userId, role, joinedAt, lastReadAt })),
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      pinned: Boolean(me.pinned),
      muted: Boolean(me.muted),
      unreadCount,
      lastMessage,
      meeting: meeting && {
        participantIds: [...new Set(meeting.peers.values())],
        startedAt: meeting.startedAt,
      },
    };
  };

  const toUser = (userId: string, event: string, payload: unknown) => {
    io.to(`user:${userId}`).emit(event, payload);
  };

  const toMembers = (conv: StoredConversation, event: string, payload: unknown) => {
    conv.members.forEach((m) => toUser(m.userId, event, payload));
  };

  const pushConversation = (conv: StoredConversation) => {
    conv.members.forEach((m) => toUser(m.userId, 'conversation:upsert', viewConversation(conv, m.userId)));
  };

  const pushUser = (u: StoredUser) => {
    io.to('authed').emit('user:updated', publicUser(u));
  };

  /** Record that `userId` has received `message` and tell the conversation. */
  const markDelivered = (conv: StoredConversation, message: Message, userId: string) => {
    if (!needsDelivery(message, userId)) return false;
    message.deliveredTo = [...(message.deliveredTo ?? []), userId];
    toMembers(conv, 'message:delivered', { conversationId: conv.id, messageId: message.id, userId });
    return true;
  };

  /** Called when a user connects: everything sent while they were away has now arrived. */
  const deliverPending = (userId: string) => {
    let changed = false;
    for (const conv of db.conversations) {
      if (!memberOf(conv, userId)) continue;
      for (const m of messagesFor(conv.id)) {
        if (markDelivered(conv, m, userId)) changed = true;
      }
    }
    if (changed) save();
  };

  const addMessage = (conv: StoredConversation, message: Omit<Message, 'id' | 'conversationId' | 'createdAt'>) => {
    const full: Message = { ...message, id: newId('msg'), conversationId: conv.id, createdAt: now() };
    db.messages.push(full);
    indexMessage(full);
    conv.updatedAt = full.createdAt;
    save();
    toMembers(conv, 'message:new', full);
    pushConversation(conv);
    conv.members.forEach((m) => {
      if (online.has(m.userId)) markDelivered(conv, full, m.userId);
    });
    save();
    return full;
  };

  const notify = (userId: string, data: Pick<AppNotification, 'type' | 'actorId' | 'conversationId' | 'text'>) => {
    if (userId === data.actorId) return;
    const item: AppNotification = { ...data, id: newId('ntf'), userId, createdAt: now(), read: false };
    db.notifications.unshift(item);
    // Keep the newest 100 per user
    let seen = 0;
    db.notifications = db.notifications.filter((n) => n.userId !== userId || ++seen <= 100);
    save();
    toUser(userId, 'notification:new', item);
  };

  return {
    io,
    db,
    save,
    online,
    meetings,
    messagesFor, findMessage, removeMessages,
    findUser,
    findConversation,
    memberOf,
    publicUser,
    meUser,
    viewConversation,
    toUser,
    toMembers,
    pushConversation,
    pushUser,
    addMessage,
    markDelivered,
    deliverPending,
    notify,
  };
}

export type Context = ReturnType<typeof createContext>;
