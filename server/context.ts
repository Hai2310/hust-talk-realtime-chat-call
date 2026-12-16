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
  const { messages } = store;
  const online = new Map<string, Set<string>>(); // userId -> socketIds
  const meetings = new Map<string, { startedAt: string; starterId: string; peers: Map<string, string>; everyone: Set<string> }>();

  const messagesFor = (id: string): readonly Message[] => messages.all(id);
  // Ids come straight from request bodies, so anything that is not a string finds nothing.
  const findMessage = (id: unknown) => (typeof id === 'string' ? messages.get(id) : undefined);
  const removeMessages = (id: string) => void messages.removeConversation(id);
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
    const lastMessage = messages.last(conv.id);
    const unreadCount = messages.unread(conv.id, userId, me.lastReadAt || me.joinedAt);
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
    messages.update(message);
    toMembers(conv, 'message:delivered', { conversationId: conv.id, messageId: message.id, userId });
    return true;
  };

  /** Called when a user connects: everything sent while they were away has now arrived. */
  const deliverPending = (userId: string) => {
    const mine = db.conversations.filter((c) => memberOf(c, userId));
    const byId = new Map(mine.map((c) => [c.id, c]));
    const ids = [...byId.keys()];
    store.batch(() => {
      for (const m of messages.undelivered(ids, userId)) markDelivered(byId.get(m.conversationId)!, m, userId);
      messages.markSynced(ids, userId);
    });
  };

  const addMessage = (conv: StoredConversation, message: Omit<Message, 'id' | 'conversationId' | 'createdAt'>) => {
    const full: Message = { ...message, id: newId('msg'), conversationId: conv.id, createdAt: now() };
    messages.insert(full);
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
    store.notifications.insert(item);
    toUser(userId, 'notification:new', item);
  };

  return {
    io,
    db,
    store,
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
