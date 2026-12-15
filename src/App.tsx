import React, { useState, useEffect, useRef } from 'react';
import { User, Conversation, Message, Attachment } from './types';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { api, type RegisterInput } from './services/api';
import {
  getSocket,
  disconnectSocket,
  joinConversationRoom,
  leaveConversationRoom,
  sendReceipts,
} from './services/socket';
import { needsReceipt, recordReceipt, type ReceiptKind } from '../shared/receipts';
import { WebRTCManager } from './services/webrtc';
import { soundEffects } from './services/soundEffects';

// Layout & Navigation
import { LeftNavRail, NavTab } from './components/layout/LeftNavRail';
import { ConversationSidebar } from './components/chat/ConversationSidebar';
import { ChatHeader } from './components/chat/ChatHeader';
import { MessageList } from './components/chat/MessageList';
import { MessageComposer } from './components/chat/MessageComposer';
import { InfoPanel } from './components/chat/InfoPanel';

// Views
import { ContactsView } from './components/contacts/ContactsView';
import { CallHistoryView } from './components/calls/CallHistoryView';
import { AuthPage } from './components/auth/AuthPage';

// Modals
import { NewChatModal } from './components/modals/NewChatModal';
import { NewGroupModal } from './components/modals/NewGroupModal';
import { ProfileModal } from './components/modals/ProfileModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { IncomingCallModal } from './components/calls/IncomingCallModal';
import { ActiveCallModal } from './components/calls/ActiveCallModal';
import { GroupMeetingModal } from './components/calls/GroupMeetingModal';
import { HustOfficialLogo } from './components/common/HustOfficialLogo';

import { ArrowLeft, Sparkles, GraduationCap, MessageSquare } from 'lucide-react';

// Confirm exactly one local bubble even when identical texts arrive out of order.
function confirmMessage(previous: Message[], sent: Message, clientId = sent.clientId) {
  const pending = previous.findIndex((m) =>
    m.status === 'sending' && m.id === clientId &&
    m.senderId === sent.senderId && m.conversationId === sent.conversationId
  );
  if (previous.some((m) => m.id === sent.id)) {
    return pending < 0 ? previous : previous.filter((_, index) => index !== pending);
  }
  if (pending < 0) return [...previous, sent];
  const next = [...previous];
  next[pending] = sent;
  return next;
}

function HustMessApp() {
  const { t } = useLanguage();

  // State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [chatError, setChatError] = useState('');
  const [showMobileChat, setShowMobileChat] = useState(false);
  const openRoomId = useRef(activeConversationId);
  const callInProgress = useRef(false);
  const pendingCallSignal = useRef<{ event: string; data: object } | null>(null);
  const ringingCallId = useRef<string | null>(null);
  openRoomId.current = activeConversationId;
  const knownConversations = useRef(conversations);
  knownConversations.current = conversations;
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set(['user-1', 'user-2', 'user-5']));
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  const awaitingConfirmation = useRef(new Set<string>());
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  // Navigation tab
  const [activeNavTab, setActiveNavTab] = useState<NavTab>('messages');
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  // Modals state
  const [showNewChat, setShowNewChat] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Call state
  const [incomingCall, setIncomingCall] = useState<{
    callId: string;
    caller: User;
    callType: 'audio' | 'video';
    conversationId: string;
  } | null>(null);

  const [activeCall, setActiveCall] = useState<{
    callId: string;
    partner: User;
    callType: 'audio' | 'video';
    isCaller: boolean;
    conversationId?: string;
  } | null>(null);

  const [activeGroupMeetingConv, setActiveGroupMeetingConv] = useState<Conversation | null>(null);

  // Call history
  const [callHistory, setCallHistory] = useState<any[]>([]);

  // WebRTC Manager reference
  const webrtcManagerRef = useRef<WebRTCManager>(new WebRTCManager());

  // Call lifecycle helpers: local media readiness, answered flag and a short notice
  const [localStreamReady, setLocalStreamReady] = useState(false);
  const [callAnswered, setCallAnswered] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);

  async function loadChatSession(user?: User) {
    const token = api.getToken();
    if (!token) return;

    const [me, userList, rooms] = await Promise.all([
      user ?? api.getMe(),
      api.getUsers(),
      api.getConversations(),
    ]);

    if (api.getToken() !== token) return;
    setAllUsers(userList);
    setOnlineUserIds(new Set(userList.filter((user) => user.status === 'online').map((user) => user.id)));
    setConversations(rooms);
    setActiveConversationId(rooms[0]?.id ?? null);
    setCurrentUser(me);

    void api.getCallHistory()
      .then((history) => {
        if (api.getToken() === token && history.success) setCallHistory(history.calls);
      })
      .catch(console.error);
  }

  useEffect(() => {
    if (api.getToken()) {
      void loadChatSession().catch((error) => {
        console.error('[HustMess] Initialization error:', error);
      });
    }
  }, []);

  useEffect(() => {
    setMessages([]);
    setReplyToMessage(null);
    setNextBefore(null);
    setLoadingOlder(false);
    setChatError('');
    if (!activeConversationId) return;

    let cancelled = false;
    const roomId = activeConversationId;
    const socket = getSocket();

    const loadRoom = async () => {
      try {
        await joinConversationRoom(roomId);
        const history = await api.getMessages(roomId);
        if (cancelled) return;
        setNextBefore(history.nextBefore);
        setMessages((previous) => {
          const byId = new Map(previous.filter((item) => item.conversationId === roomId).map((item) => [item.id, item]));
          for (const item of history.messages) {
            if (item.clientId && byId.get(item.clientId)?.senderId === item.senderId) byId.delete(item.clientId);
            // A newer socket receipt may have arrived while history was in flight.
            const known = byId.get(item.id);
            let merged = item;
            for (const id of known?.deliveredTo ?? []) merged = recordReceipt(merged, id, 'delivered');
            for (const id of known?.readBy ?? []) merged = recordReceipt(merged, id, 'read');
            byId.set(item.id, merged);
          }
          return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        });
      } catch (error) {
        if (!cancelled) setChatError(error instanceof Error ? error.message : String(error));
      }
    };

    socket.on('connect', loadRoom);
    if (socket.connected) void loadRoom();

    return () => {
      cancelled = true;
      socket.off('connect', loadRoom);
      leaveConversationRoom(roomId);
    };
  }, [activeConversationId]);

  const loadOlderMessages = async () => {
    const roomId = activeConversationId;
    if (!roomId || !nextBefore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const history = await api.getMessages(roomId, nextBefore);
      if (openRoomId.current !== roomId) return;
      setNextBefore(history.nextBefore);
      setMessages((previous) => {
        const known = new Set(previous.map((message) => message.id));
        return [...history.messages.filter((message) => !known.has(message.id)), ...previous];
      });
    } catch (error) {
      if (openRoomId.current === roomId) setChatError(error instanceof Error ? error.message : String(error));
    } finally {
      if (openRoomId.current === roomId) setLoadingOlder(false);
    }
  };

  // The sidebar receives previews even for rooms that aren't open.
  useEffect(() => {
    if (!currentUser) return;
    const userId = currentUser.id;
    const pending = new Map<string, Set<string>>();
    function collect(message?: Message) {
      if (!message || !needsReceipt(message, userId, 'delivered')) return;
      const ids = pending.get(message.conversationId) ?? new Set<string>();
      ids.add(message.id);
      pending.set(message.conversationId, ids);
    }
    for (const room of conversations) collect(room.lastMessage);
    messages.forEach(collect);
    for (const [roomId, ids] of pending) sendReceipts(roomId, [...ids], 'delivered');
  }, [currentUser, conversations, messages]);

  // Each typist expires independently, even when a tab closes without typing:stop.
  useEffect(() => {
    setTypingUsers({});
    if (!activeConversationId || !currentUser) return;
    const socket = getSocket();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    function stop({ conversationId, userId }: { conversationId: string; userId: string }) {
      if (conversationId !== activeConversationId || !timers.has(userId)) return;
      clearTimeout(timers.get(userId));
      timers.delete(userId);
      setTypingUsers((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    }
    function start(data: { conversationId: string; userId: string; userName: string }) {
      if (data.conversationId !== activeConversationId || data.userId === currentUser?.id) return;
      clearTimeout(timers.get(data.userId));
      timers.set(data.userId, setTimeout(() => stop(data), 3500));
      setTypingUsers((prev) => ({ ...prev, [data.userId]: data.userName }));
    }
    socket.on('typing:started', start);
    socket.on('typing:stopped', stop);
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      socket.off('typing:started', start);
      socket.off('typing:stopped', stop);
    };
  }, [activeConversationId, currentUser?.id]);

  const typists = Object.values(typingUsers);
  const typingText = typists.length
    ? typists.join(', ') + ' ' + t(typists.length > 1 ? 'typingMany' : 'typing')
    : null;

  // 3. Socket.io Real-time event subscriptions
  useEffect(() => {
    if (!currentUser) return;
    const socket = getSocket();

    // Presence update
    socket.on('presence:update', ({ userId, status }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (status === 'online') next.add(userId);
        else next.delete(userId);
        return next;
      });
      setAllUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status } : u))
      );
    });

    socket.on('user:registered', (user: User) => {
      setAllUsers((previous) => previous.some((item) => item.id === user.id) ? previous : [...previous, user]);
    });

    socket.on('message:new', (message: Message) => {
      if (message.clientId && message.senderId === currentUser.id) {
        awaitingConfirmation.current.delete(message.clientId);
      }
      if (openRoomId.current !== message.conversationId) return;
      setMessages((previous) => confirmMessage(previous, message));
      if (message.senderId !== currentUser.id) soundEffects.playMessageReceived();
    });

    // Sidebar preview + unread badge for every conversation of this user
    // (message:new only reaches the conversation that is currently open).
    socket.on('conversation:updated', ({ conversationId, lastMessage }) => {
      if (!knownConversations.current.some((room) => room.id === conversationId)) void refreshConversations();
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== conversationId) return c;
          const incoming = lastMessage.senderId !== currentUser.id;
          return {
            ...c,
            lastMessage,
            updatedAt: lastMessage.createdAt,
            unreadCount: (c.unreadCount ?? 0) + (incoming ? 1 : 0),
          };
        });
        // Keep the most recently active conversation on top (pinned stay first)
        return next.sort((a, b) => {
          if (!!a.isPinned !== !!b.isPinned) return a.isPinned ? -1 : 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        });
      });

      if (lastMessage.senderId !== currentUser.id && conversationId !== activeConversationId) {
        soundEffects.playMessageReceived();
      }
    });

    // Someone created a chat/group that includes us: reload to get per-user names
    const refreshConversations = async () => {
      try {
        const rooms = await api.getConversations();
        if (socket.connected) setConversations(rooms);
      } catch (error) {
        console.error('[Conversation refresh]', error);
      }
    };
    socket.on('connect', refreshConversations);
    socket.on('conversation:unread', ({ conversationId, unreadCount }) => {
      setConversations((prev) => prev.map((room) =>
        room.id === conversationId ? { ...room, unreadCount } : room));
    });
    socket.on('message:receipts', ({ conversationId, userId, kind, messageIds }: {
      conversationId: string; userId: string; kind: ReceiptKind; messageIds: string[];
    }) => {
      const ids = new Set(messageIds);
      const update = (message: Message) => ids.has(message.id) && message.conversationId === conversationId
        ? recordReceipt(message, userId, kind) : message;
      if (openRoomId.current === conversationId) setMessages((prev) => prev.map(update));
      setConversations((prev) => prev.map((room) =>
        room.id === conversationId && room.lastMessage
          ? { ...room, lastMessage: update(room.lastMessage) } : room));
    });
    socket.on('conversation:new', refreshConversations);
    socket.on('conversation:changed', refreshConversations);
    socket.on('conversation:removed', ({ conversationId }) => {
      setConversations((previous) => previous.filter((room) => room.id !== conversationId));
      if (openRoomId.current === conversationId) {
        setActiveConversationId(null);
        setShowMobileChat(false);
        setIsInfoOpen(false);
      }
      setActiveGroupMeetingConv((room) => room?.id === conversationId ? null : room);
    });

    // Reaction update
    socket.on('message:reaction_updated', ({ messageId, reactions }) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m))
      );
    });

    // Pin update
    socket.on('message:pin_updated', ({ messageId, isPinned }) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, isPinned } : m))
      );
    });

    // Message deleted
    socket.on('message:deleted', ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    });

    // WebRTC Signaling: Incoming Call
    socket.on('call:incoming', ({ callId, caller, callType, conversationId }) => {
      // Already in a call: politely decline instead of stacking modals
      if (activeCall) {
        socket.emit('call:reject', { callId, callerUserId: caller.id });
        return;
      }
      ringingCallId.current = callId;
      setIncomingCall({ callId, caller, callType, conversationId });
    });

    // Call Accepted by Callee (for Caller)
    socket.on('call:accepted', async ({ callId }) => {
      if (activeCall && activeCall.isCaller && activeCall.callId === callId) {
        setCallAnswered(true);
        // Send WebRTC offer
        try {
          const offer = await webrtcManagerRef.current.createOffer();
          socket.emit('webrtc:offer', { callId, sdp: offer });
        } catch (err) {
          console.warn('[WebRTC] Error creating offer:', err);
        }
      }
    });

    // Call Rejected
    socket.on('call:rejected', ({ callId }) => {
      if (activeCall && activeCall.callId !== callId) return;
      soundEffects.playCallEnd();
      setCallNotice(t('callDeclined'));
      handleCloseCall();
    });

    // Call Ended (or cancelled before being answered) by partner
    socket.on('call:ended', ({ callId }) => {
      // Caller hung up while our phone was still ringing
      if (ringingCallId.current === callId) ringingCallId.current = null;
      setIncomingCall((prev) => (prev && prev.callId === callId ? null : prev));
      if (activeCall && activeCall.callId === callId) {
        soundEffects.playCallEnd();
        handleCloseCall();
      }
    });

    // Recipient has no open socket
    socket.on('call:history-changed', () => {
      void api.getCallHistory().then((history) => {
        if (history.success) setCallHistory(history.calls);
      }).catch(console.error);
    });

    socket.on('call:failed', ({ callId }) => {
      if (activeCall?.callId !== callId) return;
      soundEffects.playCallEnd();
      setCallNotice(t('callUnavailable'));
      handleCloseCall();
    });

    // WebRTC Offer received (Callee side)
    socket.on('webrtc:offer', async ({ callId, sdp }) => {
      if (activeCall?.callId !== callId) return;
      try {
        const answer = await webrtcManagerRef.current.handleOffer(sdp);
        socket.emit('webrtc:answer', { callId, sdp: answer });
      } catch (err) {
        console.warn('[WebRTC] Error handling offer:', err);
      }
    });

    // WebRTC Answer received (Caller side)
    socket.on('webrtc:answer', async ({ callId, sdp }) => {
      if (activeCall?.callId !== callId) return;
      try {
        await webrtcManagerRef.current.handleAnswer(sdp);
      } catch (err) {
        console.warn('[WebRTC] Error handling answer:', err);
      }
    });

    // ICE Candidate exchange
    socket.on('webrtc:ice-candidate', async ({ callId, candidate }) => {
      if (activeCall?.callId !== callId) return;
      try {
        await webrtcManagerRef.current.addIceCandidate(candidate);
      } catch (err) {
        console.warn('[WebRTC] Error adding candidate:', err);
      }
    });

    // ICE Candidate forwarder from local WebRTC
    webrtcManagerRef.current.onIceCandidate = (candidate) => {
      if (activeCall) {
        socket.emit('webrtc:ice-candidate', {
          callId: activeCall.callId,
          candidate,
        });
      }
    };

    if (!socket.active) socket.connect();
    if (activeCall && pendingCallSignal.current) {
      const { event, data } = pendingCallSignal.current;
      pendingCallSignal.current = null;
      socket.emit(event, data);
    }

    return () => {
      socket.off('connect', refreshConversations);
      socket.off('conversation:unread');
      socket.off('message:receipts');
      socket.off('presence:update');
      socket.off('conversation:updated');
      socket.off('conversation:new');
      socket.off('conversation:changed');
      socket.off('conversation:removed');
      socket.off('user:registered');
      socket.off('call:history-changed');
      socket.off('call:failed');
      socket.off('message:new');
      socket.off('message:reaction_updated');
      socket.off('message:pin_updated');
      socket.off('message:deleted');
      socket.off('call:incoming');
      socket.off('call:accepted');
      socket.off('call:rejected');
      socket.off('call:ended');
      socket.off('webrtc:offer');
      socket.off('webrtc:answer');
      socket.off('webrtc:ice-candidate');
    };
  }, [currentUser, activeConversationId, activeCall]);

  // Give up on an outgoing call nobody answers within 45s (recorded as missed)
  useEffect(() => {
    if (!activeCall || !activeCall.isCaller || callAnswered) return;
    const timer = setTimeout(() => {
      setCallNotice(t('callNoAnswer'));
      handleEndCall();
    }, 45000);
    return () => clearTimeout(timer);
  }, [activeCall?.callId, callAnswered]);

  useEffect(() => {
    if (!callNotice) return;
    const timer = setTimeout(() => setCallNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [callNotice]);

  // Current active conversation object
  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || null;

  // Partner user for 1:1 conversation
  const partnerMember = activeConversation?.members.find(
    (m) => m.userId !== currentUser?.id
  );
  const partnerUser = partnerMember
    ? allUsers.find((u) => u.id === partnerMember.userId)
    : null;
  const isPartnerOnline = partnerMember ? onlineUserIds.has(partnerMember.userId) : false;

  // Preview the pending message without overwriting the last saved preview on failure.
  const latest = messages.at(-1);
  const sidebarConversations = latest?.status === 'sending'
    ? conversations.map((room) => room.id === latest.conversationId
      ? { ...room, lastMessage: latest, updatedAt: latest.createdAt }
      : room)
    : conversations;

  const handleSendMessage = async (
    content: string,
    type: 'text' | 'image' | 'file' | 'audio' = 'text',
    attachments?: Attachment[],
    replyTo?: { id: string; senderName: string; content: string },
  ) => {
    const roomId = activeConversationId;
    if (!roomId || !currentUser) return;
    setChatError('');
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const optimisticMsg: Message = {
      id: tempId,
      conversationId: roomId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      content,
      type,
      attachments,
      replyTo,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    awaitingConfirmation.current.add(tempId);
    setMessages((previous) => [...previous, optimisticMsg]);
    soundEffects.playMessageSent();

    try {
      const sent = await api.sendMessage(roomId, content, type, attachments, replyTo, tempId);
      if (openRoomId.current === roomId) {
        setMessages((previous) => confirmMessage(previous, sent, tempId));
      }
    } catch (error) {
      // A successful socket echo can precede a lost HTTP response.
      if (!awaitingConfirmation.current.has(tempId)) return;
      if (openRoomId.current === roomId) {
        setMessages((previous) => previous.filter((item) => item.id !== tempId));
        setChatError(t('messageFailed') + ' — ' + (error instanceof Error ? error.message : String(error)));
      }
      throw error;
    } finally {
      awaitingConfirmation.current.delete(tempId);
    }
  };

  // Typing emitter
  const handleTyping = (isTyping: boolean) => {
    if (!activeConversationId || !currentUser) return;
    const socket = getSocket();
    socket.volatile.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId: activeConversationId });
  };

  async function prepareCallMedia(callType: 'audio' | 'video') {
    const { iceServers } = await api.getRtcConfig();
    const manager = webrtcManagerRef.current;
    manager.iceServers = iceServers;
    await manager.initLocalStream(callType === 'video');
  }

  const handleStartCall = async (partner: User, callType: 'audio' | 'video') => {
    if (!currentUser || activeCall || incomingCall || callInProgress.current) return;
    callInProgress.current = true;
    try {
      const room = await api.createDirectConversation(partner.id);
      await prepareCallMedia(callType);
      const callId = crypto.randomUUID();
      setActiveCall({ callId, partner, callType, isCaller: true, conversationId: room.id });
      setCallAnswered(false);
      setLocalStreamReady(true);
      pendingCallSignal.current = { event: 'call:invite', data: { targetUserId: partner.id, callType, conversationId: room.id, callId } };
    } catch (error) {
      webrtcManagerRef.current.close();
      setCallNotice(t('callMediaError'));
    } finally {
      callInProgress.current = false;
    }
  };

  const handleAcceptIncomingCall = async () => {
    if (!incomingCall || callInProgress.current) return;
    const call = incomingCall;
    callInProgress.current = true;
    try {
      await prepareCallMedia(call.callType);
      if (ringingCallId.current !== call.callId) { webrtcManagerRef.current.close(); return; }
      setLocalStreamReady(true);
      setCallAnswered(true);
      setActiveCall({
        callId: call.callId, partner: call.caller, callType: call.callType,
        isCaller: false, conversationId: call.conversationId,
      });
      setIncomingCall(null);
      ringingCallId.current = null;
      pendingCallSignal.current = { event: 'call:accept', data: { callId: call.callId } };
    } catch (error) {
      webrtcManagerRef.current.close();
      getSocket().emit('call:reject', { callId: call.callId });
      setIncomingCall(null);
      setCallNotice(t('callMediaError'));
    } finally {
      callInProgress.current = false;
    }
  };

  // Decline Incoming Call
  const handleDeclineIncomingCall = () => {
    if (!incomingCall) return;
    const socket = getSocket();
    socket.emit('call:reject', {
      callId: incomingCall.callId,
      callerUserId: incomingCall.caller.id,
    });
    setIncomingCall(null);
    ringingCallId.current = null;
  };

  // End Call
  const handleEndCall = () => {
    if (activeCall) getSocket().emit('call:end', { callId: activeCall.callId });
    handleCloseCall();
  };

  const handleCloseCall = () => {
    webrtcManagerRef.current.close();
    setActiveCall(null);
    setLocalStreamReady(false);
    setCallAnswered(false);
    // Refresh call history
    api.getCallHistory().then((res) => {
      if (res.success) setCallHistory(res.calls);
    });
  };

  const handleLogout = () => {
    if (activeCall) handleEndCall();
    awaitingConfirmation.current.clear();
    api.logout();
    disconnectSocket();
    setShowSettings(false);
    setShowProfile(false);
    setIncomingCall(null);
    setAllUsers([]);
    setConversations([]);
    setMessages([]);
    setCallHistory([]);
    setActiveConversationId(null);
    setActiveNavTab('messages');
    setShowMobileChat(false);
    setCurrentUser(null);
  };

  const handleLogin = async (email: string, password: string) => {
    const user = await api.login(email, password);
    await loadChatSession(user);
  };

  const handleRegister = async (data: RegisterInput) => {
    await api.register(data);
    const user = await api.login(data.email, data.password);
    const profile = data.faculty ? await api.updateProfile({ faculty: data.faculty }) : user;
    await loadChatSession(profile);
  };

  // Create or open direct chat from contacts
  const handleStartDirectChat = async (targetUser: User) => {
    try {
      const conv = await api.createDirectConversation(targetUser.id);
      setConversations((prev) => {
        if (prev.some((c) => c.id === conv.id)) return prev;
        return [conv, ...prev];
      });
      setActiveConversationId(conv.id);
      setActiveNavTab('messages');
      setShowMobileChat(true);
    } catch (err) {
      console.error('[Direct chat error]', err);
    }
  };

  // Create group chat
  const handleCreateGroup = async (name: string, description: string, memberIds: string[]) => {
    try {
      const newGroup = await api.createGroupConversation(name, description, memberIds);
      setConversations((prev) => [newGroup, ...prev]);
      setActiveConversationId(newGroup.id);
      setActiveNavTab('messages');
      setShowMobileChat(true);
    } catch (err) {
      console.error('[Create group error]', err);
    }
  };

  if (!currentUser) {
    return (
      <AuthPage
        onLogin={handleLogin}
        onRegister={handleRegister}
      />
    );
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#F7F8FA] text-[#18202B]">
      {/* 1. Left Nav Rail */}
      <div className={(activeNavTab === 'messages' && showMobileChat ? 'hidden' : 'flex') + ' md:flex shrink-0'}>
      <LeftNavRail
        activeTab={activeNavTab}
        onTabChange={(tab) => {
          setActiveNavTab(tab);
          if (tab === 'messages') setShowMobileChat(false);
        }}
        currentUser={currentUser}
        unreadCount={conversations.reduce((sum, room) => sum + (room.unreadCount ?? 0), 0)}
        onOpenProfile={() => setShowProfile(true)}
        onOpenSettings={() => setShowSettings(true)}
        onLogout={handleLogout}
      />
      </div>

      {/* 2. Middle & Main Content based on activeNavTab */}
      {activeNavTab === 'messages' && (
        <div className="flex flex-1 h-full overflow-hidden">
          {/* Conversation Sidebar */}
          <div className={(showMobileChat && activeConversation ? 'hidden' : 'flex flex-1') + ' md:flex md:flex-none min-w-0'}>
          <ConversationSidebar
            conversations={sidebarConversations}
            activeConversationId={activeConversationId}
            onSelectConversation={(id) => { setActiveConversationId(id); setShowMobileChat(true); }}
            onOpenNewChat={() => setShowNewChat(true)}
            onOpenNewGroup={() => setShowNewGroup(true)}
            currentUser={currentUser}
            onlineUserIds={onlineUserIds}
            allUsers={allUsers}
            onStartDirectChat={handleStartDirectChat}
          />
          </div>

          {/* Main Chat Area */}
          <div className={(showMobileChat && activeConversation ? 'flex' : 'hidden') + ' md:flex flex-1 flex-col h-full min-w-0 bg-white overflow-hidden relative'}>
            {activeConversation ? (
              <>
                <button type="button" onClick={() => { setShowMobileChat(false); setIsInfoOpen(false); }}
                  className="md:hidden self-start px-3 py-2 flex items-center gap-2 text-xs">
                  <ArrowLeft size={16} />{t('navMessages')}
                </button>
                {/* Header */}
                <ChatHeader
                  conversation={activeConversation}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  isPartnerOnline={isPartnerOnline}
                  typingText={typingText}
                  onStartVoiceCall={() => {
                    if (partnerUser) {
                      handleStartCall(partnerUser, 'audio');
                    } else if (activeConversation.type === 'group') {
                      setActiveGroupMeetingConv(activeConversation);
                    } else {
                      const fallback = allUsers.find((u) => u.id !== currentUser.id) || allUsers[1];
                      if (fallback) handleStartCall(fallback, 'audio');
                    }
                  }}
                  onStartVideoCall={() => {
                    if (partnerUser) {
                      handleStartCall(partnerUser, 'video');
                    } else if (activeConversation.type === 'group') {
                      setActiveGroupMeetingConv(activeConversation);
                    } else {
                      const fallback = allUsers.find((u) => u.id !== currentUser.id) || allUsers[1];
                      if (fallback) handleStartCall(fallback, 'video');
                    }
                  }}
                  onStartGroupMeeting={() => setActiveGroupMeetingConv(activeConversation)}
                  onToggleInfoPanel={() => setIsInfoOpen(!isInfoOpen)}
                  isInfoOpen={isInfoOpen}
                />

                {nextBefore && (
                  <button type="button" disabled={loadingOlder} onClick={loadOlderMessages}
                    className="mx-auto my-2 text-xs font-semibold text-[#B5121B] disabled:opacity-50">
                    {t('loadOlderMessages')}
                  </button>
                )}

                {chatError && <p role="alert" className="px-4 py-2 text-xs text-red-700">{chatError}</p>}

                {/* Messages Feed */}
                <MessageList
                  messages={messages}
                  currentUser={currentUser}
                  onReplyMessage={setReplyToMessage}
                  onToggleReaction={api.toggleReaction}
                  onTogglePin={api.togglePin}
                  onDeleteMessage={api.deleteMessage}
                  isGroup={activeConversation.type === 'group'}
                />

                {/* Message Composer */}
                <MessageComposer
                  key={activeConversation.id}
                  conversationId={activeConversation.id}
                  onSendMessage={handleSendMessage}
                  replyToMessage={replyToMessage}
                  onCancelReply={() => setReplyToMessage(null)}
                  onTyping={handleTyping}
                />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#667085]">
                <div className="p-4 rounded-3xl bg-[#FFF0F1]/80 border border-[#B5121B]/20 mb-4 shadow-sm">
                  <HustOfficialLogo size="lg" />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#B5121B]/10 text-[#B5121B] text-[10px] font-bold uppercase tracking-wider mb-2">
                  <span>{t('universityName')}</span>
                </div>
                <h3 className="text-base font-bold text-[#18202B]">
                  {t('selectConversationPrompt')}
                </h3>
                <p className="text-xs text-[#667085] mt-1 max-w-sm leading-relaxed">
                  {t('selectConversationSub')}
                </p>
              </div>
            )}
          </div>

          {/* 3. Right Info Panel (toggleable) */}
          {isInfoOpen && activeConversation && (
            <InfoPanel
              key={activeConversation.id}
              conversation={activeConversation}
              messages={messages}
              allUsers={allUsers}
              onClose={() => setIsInfoOpen(false)}
              onlineUserIds={onlineUserIds}
              currentUserId={currentUser.id}
              onChangeGroupMember={async (userId, remove) => {
                const updated = await (remove ? api.removeGroupMember : api.addGroupMember)(activeConversation.id, userId);
                setConversations((previous) => previous.map((room) =>
                  room.id === updated.id ? { ...room, ...updated } : room));
              }}
            />
          )}
        </div>
      )}

      {/* Contacts View */}
      {activeNavTab === 'contacts' && (
        <ContactsView
          users={allUsers}
          currentUser={currentUser}
          onStartChat={handleStartDirectChat}
          onStartCall={handleStartCall}
          onlineUserIds={onlineUserIds}
        />
      )}

      {/* Calls History View */}
      {activeNavTab === 'calls' && (
        <CallHistoryView
          calls={callHistory}
          currentUser={currentUser}
          onStartCall={handleStartCall}
        />
      )}

      {/* Groups / Notifications Tab Fallbacks */}
      {activeNavTab === 'groups' && (
        <div className="flex-1 flex flex-col h-full bg-[#F7F8FA]">
          <div className="p-6 bg-white border-b border-[#E6E8ED] flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-[#18202B]">{t('navGroups')}</h1>
              <p className="text-xs text-[#667085] mt-1">{t('groupsSubtitle')}</p>
            </div>
            <button
              onClick={() => setShowNewGroup(true)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#B5121B] text-white hover:bg-[#8F0D16] shadow-xs"
            >
              {t('createGroup')}
            </button>
          </div>
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-6xl mx-auto w-full overflow-y-auto">
            {conversations
              .filter((c) => c.type === 'group')
              .map((grp) => (
                <div
                  key={grp.id}
                  onClick={() => {
                    setActiveConversationId(grp.id);
                    setActiveNavTab('messages');
      setShowMobileChat(true);
                  }}
                  className="bg-white border border-[#E6E8ED] rounded-2xl p-5 hover:border-[#B5121B]/40 hover:shadow-md cursor-pointer transition-all"
                >
                  <img
                    src={grp.avatar}
                    alt={grp.name}
                    className="w-12 h-12 rounded-xl object-cover mb-3"
                  />
                  <h3 className="text-sm font-bold text-[#18202B] mb-1">{grp.name}</h3>
                  <p className="text-xs text-[#667085] line-clamp-2 mb-4">{grp.description}</p>
                  <div className="flex items-center justify-between text-xs text-[#B5121B] font-semibold pt-3 border-t border-[#E6E8ED]">
                    <span>{grp.members.length} {t('members')}</span>
                    <span>{t('joinDiscussion')}</span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {activeNavTab === 'notifications' && (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#667085]">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF0F1] text-[#B5121B] flex items-center justify-center mb-3">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-[#18202B]">{t('navNotifications')}</h2>
          <p className="text-xs text-[#667085] mt-1 max-w-xs">
            {t('notificationsSubtitle')}
          </p>
        </div>
      )}

      {/* ========================================================= */}
      {/* Modals & Overlays */}
      {/* ========================================================= */}

      {/* New Direct Chat Modal */}
      {showNewChat && (
        <NewChatModal
          users={allUsers}
          currentUser={currentUser}
          onSelectUser={handleStartDirectChat}
          onClose={() => setShowNewChat(false)}
        />
      )}

      {/* New Group Modal */}
      {showNewGroup && (
        <NewGroupModal
          users={allUsers}
          currentUser={currentUser}
          onCreateGroup={handleCreateGroup}
          onClose={() => setShowNewGroup(false)}
        />
      )}

      {/* Profile Modal */}
      {showProfile && (
        <ProfileModal
          currentUser={currentUser}
          onUpdateProfile={async (data) => {
            const updated = await api.updateProfile(data);
            setCurrentUser(updated);
          }}
          onClose={() => setShowProfile(false)}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          currentUser={currentUser}
          onLogout={handleLogout}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Incoming WebRTC Call Modal */}
      {incomingCall && (
        <IncomingCallModal
          caller={incomingCall.caller}
          callType={incomingCall.callType}
          onAccept={handleAcceptIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}

      {/* Active 1-on-1 WebRTC Call Modal */}
      {activeCall && (
        <ActiveCallModal
          partner={activeCall.partner}
          callType={activeCall.callType}
          isCaller={activeCall.isCaller}
          webrtcManager={webrtcManagerRef.current}
          localStreamReady={localStreamReady}
          onEndCall={handleEndCall}
        />
      )}

      {/* Short call status notice (declined, no answer, unavailable) */}
      {callNotice && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#18202B] text-white text-xs font-medium shadow-lg"
        >
          {callNotice}
        </div>
      )}

      {/* Group Conference Video Meeting Modal */}
      {activeGroupMeetingConv && (
        <GroupMeetingModal
          conversation={activeGroupMeetingConv}
          currentUser={currentUser}
          allUsers={allUsers}
          onClose={() => setActiveGroupMeetingConv(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <HustMessApp />
    </LanguageProvider>
  );
}
