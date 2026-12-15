// All chat data of the signed-in user, kept live over the socket.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, session } from '../services/api';
import { socket } from '../services/socket';
import { sounds } from '../services/soundEffects';
import { useLanguage, type TKey } from '../i18n/LanguageContext';
import type { AppNotification, Attachment, Bootstrap, CallRecord, Conversation, Me, Message, User } from '../types';
import { conversationTitle, notificationText, previewText } from '../lib/format';

export type Tab = 'messages' | 'contacts' | 'calls' | 'notifications' | 'settings';

interface Outgoing {
  content?: string;
  attachments?: Attachment[];
  type?: 'audio';
  replyTo?: Message | null;
}

function useStore(initial: Bootstrap, onSignedOut: () => void) {
  const { t } = useLanguage();
  const [me, setMe] = useState<Me>(initial.me);
  const [users, setUsers] = useState<User[]>(initial.users);
  const [conversations, setConversations] = useState<Conversation[]>(initial.conversations);
  const [notifications, setNotifications] = useState<AppNotification[]>(initial.notifications);
  const [calls, setCalls] = useState<CallRecord[]>(initial.calls);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [hasMore, setHasMore] = useState<Record<string, boolean>>({});
  const [typing, setTyping] = useState<Record<string, string[]>>({});
  const [tab, setTab] = useState<Tab>('messages');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusMessageId, setFocusMessageId] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [visible, setVisible] = useState(!document.hidden);

  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const notice = useCallback((text: string) => setToast(text), []);
  const fail = useCallback(
    (err: unknown) => {
      console.warn(err);
      const key = `err_${err instanceof ApiError ? err.code : 'unknown'}` as TKey;
      setToast(t(key) === key ? t('err_unknown') : t(key));
    },
    [t]
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Socket handlers read the latest values through this ref.
  const live = useRef({ me, activeId, tab, conversations, usersById, t, messages });
  live.current = { me, activeId, tab, conversations, usersById, t, messages };

  const upsertMessage = useCallback((message: Message) => {
    setMessages((all) => {
      const list = all[message.conversationId];
      if (!list) return all; // not loaded yet; it arrives with the history
      const index = list.findIndex(
        (m) => m.id === message.id || (!!message.clientId && m.clientId === message.clientId)
      );
      const next = index === -1 ? [...list, message] : list.map((m, i) => (i === index ? message : m));
      return { ...all, [message.conversationId]: next };
    });
  }, []);

  const loadMessages = useCallback(
    async (id: string) => {
      try {
        const { messages: history, hasMore: more } = await api.messages(id);
        setHasMore((all) => ({ ...all, [id]: more }));
        setMessages((all) => {
          const unsent = (all[id] || []).filter((m) => m.pending);
          return { ...all, [id]: [...history, ...unsent] };
        });
      } catch (err) {
        fail(err);
      }
    },
    [fail]
  );

  const loadOlder = useCallback(
    async (id: string) => {
      const first = live.current.messages[id]?.find((m) => !m.pending);
      if (!first) return;
      try {
        const { messages: older, hasMore: more } = await api.messages(id, first.id);
        setHasMore((all) => ({ ...all, [id]: more }));
        setMessages((all) => {
          const have = new Set((all[id] || []).map((m) => m.id));
          return { ...all, [id]: [...older.filter((m) => !have.has(m.id)), ...(all[id] || [])] };
        });
      } catch (err) {
        fail(err);
      }
    },
    [fail]
  );

  useEffect(() => {
    const desktopAlert = (title: string, body: string) => {
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, { body, tag: title });
        n.onclick = () => window.focus();
      }
    };

    let dropped = false;
    const handlers: Record<string, (payload: any) => void> = {
      connect: async () => {
        setConnected(true);
        if (!dropped) return;
        // Catch up on anything missed while offline
        dropped = false;
        try {
          const data = await api.bootstrap();
          setUsers(data.users);
          setConversations(data.conversations);
          setNotifications(data.notifications);
          setCalls(data.calls);
          Object.keys(live.current.messages).forEach(loadMessages);
        } catch (err) {
          console.warn(err);
        }
      },
      disconnect: (reason: string) => {
        if (reason === 'io server disconnect') {
          session.clear();
          onSignedOut();
          return;
        }
        dropped = true;
        setConnected(false);
      },
      connect_error: (err: Error) => {
        dropped = true;
        setConnected(false);
        if (err.message === 'unauthorized') {
          session.clear();
          onSignedOut();
        }
      },
      'user:updated': (user: User) => {
        setUsers((list) => (list.some((u) => u.id === user.id) ? list.map((u) => (u.id === user.id ? user : u)) : [...list, user]));
      },
      'conversation:upsert': (conv: Conversation) => {
        setConversations((list) => (list.some((c) => c.id === conv.id) ? list.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...list]));
      },
      'conversation:removed': ({ id }: { id: string }) => {
        setConversations((list) => list.filter((c) => c.id !== id));
        setMessages(({ [id]: _gone, ...rest }) => rest);
        setActiveId((current) => (current === id ? null : current));
      },
      'message:delivered': ({ conversationId, messageId, userId }: { conversationId: string; messageId: string; userId: string }) => {
        setMessages((all) => {
          const list = all[conversationId];
          if (!list) return all;
          return {
            ...all,
            [conversationId]: list.map((m) =>
              m.id === messageId && !m.deliveredTo?.includes(userId) ? { ...m, deliveredTo: [...(m.deliveredTo ?? []), userId] } : m
            ),
          };
        });
      },
      'conversation:read': ({ conversationId, userId, at }: { conversationId: string; userId: string; at: string }) => {
        setConversations((list) =>
          list.map((c) =>
            c.id !== conversationId
              ? c
              : {
                  ...c,
                  unreadCount: userId === live.current.me.id ? 0 : c.unreadCount,
                  members: c.members.map((m) => (m.userId === userId ? { ...m, lastReadAt: at } : m)),
                }
          )
        );
      },
      'message:new': (message: Message) => {
        upsertMessage(message);
        setTyping((all) => ({
          ...all,
          [message.conversationId]: (all[message.conversationId] || []).filter((id) => id !== message.senderId),
        }));
        const { me, conversations, usersById, t } = live.current;
        const conv = conversations.find((c) => c.id === message.conversationId);
        if (message.senderId === me.id || message.type === 'system' || message.type === 'call' || conv?.muted) return;
        sounds.message();
        if (conv) desktopAlert(conversationTitle(conv, me.id, usersById), previewText(message, t));
      },
      'message:updated': upsertMessage,
      typing: ({ conversationId, userId, isTyping }: { conversationId: string; userId: string; isTyping: boolean }) => {
        const set = (on: boolean) =>
          setTyping((all) => {
            const others = (all[conversationId] || []).filter((id) => id !== userId);
            return { ...all, [conversationId]: on ? [...others, userId] : others };
          });
        set(isTyping);
        // The sender refreshes every 2s; drop the dots if their tab vanished
        const key = `${conversationId}:${userId}`;
        clearTimeout(typingTimers.current.get(key));
        if (isTyping) typingTimers.current.set(key, setTimeout(() => set(false), 5000));
      },
      'notification:new': (item: AppNotification) => {
        setNotifications((list) => [item, ...list]);
        const { conversations, usersById, me, t } = live.current;
        const conv = conversations.find((c) => c.id === item.conversationId);
        const title = conv ? conversationTitle(conv, me.id, usersById) : '';
        const body = notificationText(item, usersById.get(item.actorId)?.name || '', title, t);
        desktopAlert('HustMess', body);
        if (item.type === 'meeting' || item.type === 'added_to_group') setToast(body);
      },
      'call:record': (record: CallRecord) => setCalls((list) => [record, ...list]),
    };

    // `connect_error`, `connect`, `disconnect` are reserved but listen the same way
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
    socket.connect();
    return () => {
      Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
      socket.disconnect();
    };
  }, [upsertMessage, loadMessages, onSignedOut]);

  // Load history on first open of a conversation
  useEffect(() => {
    if (activeId && !live.current.messages[activeId]) loadMessages(activeId);
  }, [activeId, loadMessages]);

  // Mark as read only when the user can actually see it
  const active = conversations.find((c) => c.id === activeId) || null;
  const unreadHere = active?.unreadCount || 0;
  useEffect(() => {
    if (activeId && unreadHere > 0 && tab === 'messages' && visible) api.markRead(activeId).catch(console.warn);
  }, [activeId, unreadHere, tab, visible]);

  // Open the most recent chat on wide screens
  useEffect(() => {
    if (!activeId && window.innerWidth >= 900 && initial.conversations.length) {
      const first = [...initial.conversations].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
      )[0];
      setActiveId(first.id);
    }
  }, []);

  const unreadMessages = conversations.reduce((n, c) => n + (c.muted ? 0 : c.unreadCount), 0);
  useEffect(() => {
    document.title = unreadMessages ? `(${unreadMessages}) HustMess` : 'HustMess';
  }, [unreadMessages]);

  const openConversation = (id: string, messageId?: string) => {
    setActiveId(id);
    setTab('messages');
    setFocusMessageId(messageId || null);
  };

  const openDirect = async (userId: string): Promise<Conversation | null> => {
    try {
      const { conversation } = await api.openDirect(userId);
      setConversations((list) => (list.some((c) => c.id === conversation.id) ? list : [conversation, ...list]));
      openConversation(conversation.id);
      return conversation;
    } catch (err) {
      fail(err);
      return null;
    }
  };

  const deliver = async (conversationId: string, draft: Message) => {
    try {
      const { message } = await api.send(conversationId, {
        content: draft.content,
        attachments: draft.attachments,
        replyToId: draft.replyTo?.id,
        type: draft.type === 'audio' ? 'audio' : undefined,
        clientId: draft.clientId,
      });
      upsertMessage(message);
    } catch (err) {
      upsertMessage({ ...draft, pending: 'failed' });
      fail(err);
    }
  };

  const send = (conversationId: string, out: Outgoing) => {
    const clientId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const draft: Message = {
      id: clientId,
      clientId,
      conversationId,
      senderId: me.id,
      type: out.type || (out.attachments?.every((a) => a.type === 'image') ? 'image' : out.attachments ? 'file' : 'text'),
      content: out.content || '',
      attachments: out.attachments,
      replyTo: out.replyTo
        ? { id: out.replyTo.id, senderId: out.replyTo.senderId, content: out.replyTo.content || out.replyTo.attachments?.[0]?.name || '' }
        : undefined,
      createdAt: new Date().toISOString(),
      pending: 'sending',
    };
    upsertMessage(draft);
    return deliver(conversationId, draft);
  };

  const retry = (message: Message) => {
    const again = { ...message, pending: 'sending' as const };
    upsertMessage(again);
    deliver(message.conversationId, again);
  };

  const signOut = async () => {
    await api.logout().catch(console.warn);
    session.clear();
    onSignedOut();
  };

  return {
    me,
    setMe,
    users,
    usersById,
    conversations,
    notifications,
    setNotifications,
    calls,
    messages,
    hasMore,
    loadOlder,
    typing,
    tab,
    setTab,
    active,
    activeId,
    setActiveId,
    focusMessageId,
    setFocusMessageId,
    connected,
    toast,
    notice,
    fail,
    openConversation,
    openDirect,
    send,
    retry,
    signOut,
    unreadMessages,
    unreadNotifications: notifications.filter((n) => !n.read).length,
  };
}

const StoreContext = createContext<ReturnType<typeof useStore>>(null!);
export const useApp = () => useContext(StoreContext);

export function StoreProvider({ initial, onSignedOut, children }: { initial: Bootstrap; onSignedOut: () => void; children: React.ReactNode }) {
  const store = useStore(initial, onSignedOut);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
