import React, { useState, useEffect, useRef } from 'react';
import { User, Conversation, Message, Attachment } from './types';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { api } from './services/api';
import {
  getSocket,
  joinUserSocket,
  joinConversationRoom,
  leaveConversationRoom,
} from './services/socket';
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

import { Sparkles, GraduationCap, MessageSquare } from 'lucide-react';

function HustMessApp() {
  const { t } = useLanguage();

  // State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set(['user-1', 'user-2', 'user-5']));
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  const [typingMap, setTypingMap] = useState<Record<string, string>>({}); // convId -> typing string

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

  // 1. Initial Load: User & Conversations & All Users
  useEffect(() => {
    async function initData() {
      if (api.isLoggedOut()) return;
      try {
        const [me, userList] = await Promise.all([api.getMe(), api.getUsers()]);
        setCurrentUser(me);
        setAllUsers(userList);

        const convs = await api.getConversations(me.id);
        setConversations(convs);
        if (convs.length > 0 && !activeConversationId) {
          setActiveConversationId(convs[0].id);
        }

        const history = await api.getCallHistory();
        if (history.success) {
          setCallHistory(history.calls);
        }
      } catch (err) {
        console.error('[HustMess] Initialization error:', err);
      }
    }
    initData();
  }, []);

  // 2. Load messages whenever activeConversationId changes
  useEffect(() => {
    if (!activeConversationId) return;

    let cancelled = false;
    setMessages([]);
    setReplyToMessage(null);
    setConversations((prev) =>
      prev.map((c) => (c.id === activeConversationId && c.unreadCount ? { ...c, unreadCount: 0 } : c))
    );

    joinConversationRoom(activeConversationId);
    api
      .getMessages(activeConversationId)
      .then((msgs) => {
        // Ignore a slow response that arrives after the user switched conversation
        if (!cancelled) setMessages(msgs);
      })
      .catch((err) => console.error('[HustMess] Load messages error:', err));

    return () => {
      cancelled = true;
      leaveConversationRoom(activeConversationId);
    };
  }, [activeConversationId]);

  // 3. Socket.io Real-time event subscriptions
  useEffect(() => {
    if (!currentUser) return;
    const socket = getSocket();

    joinUserSocket(currentUser.id);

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

    // New Message received
    socket.on('message:new', (newMsg: Message) => {
      if (newMsg.conversationId === activeConversationId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;

          // Check if this matches our pending optimistic message
          const optimisticIdx = prev.findIndex(
            (m) =>
              (m.id.startsWith('temp-') || m.status === 'sending') &&
              m.senderId === newMsg.senderId &&
              m.conversationId === newMsg.conversationId &&
              m.content === newMsg.content
          );

          if (optimisticIdx !== -1) {
            const copy = [...prev];
            copy[optimisticIdx] = { ...newMsg, status: 'sent' };
            return copy;
          }

          return [...prev, newMsg];
        });
      }

      if (newMsg.senderId !== currentUser.id) {
        soundEffects.playMessageReceived();
      }
    });

    // Sidebar preview + unread badge for every conversation of this user
    // (message:new only reaches the conversation that is currently open).
    socket.on('conversation:updated', ({ conversationId, lastMessage }) => {
      let known = true;
      setConversations((prev) => {
        if (!prev.some((c) => c.id === conversationId)) {
          known = false;
          return prev;
        }
        const next = prev.map((c) => {
          if (c.id !== conversationId) return c;
          const incoming = lastMessage.senderId !== currentUser.id;
          const isOpen = conversationId === activeConversationId;
          return {
            ...c,
            lastMessage,
            updatedAt: lastMessage.createdAt,
            unreadCount: incoming && !isOpen ? (c.unreadCount || 0) + 1 : c.unreadCount || 0,
          };
        });
        // Keep the most recently active conversation on top (pinned stay first)
        return next.sort((a, b) => {
          if (!!a.isPinned !== !!b.isPinned) return a.isPinned ? -1 : 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        });
      });

      if (!known) {
        api.getConversations(currentUser.id).then(setConversations).catch(console.error);
      }
      if (lastMessage.senderId !== currentUser.id && conversationId !== activeConversationId) {
        soundEffects.playMessageReceived();
      }
    });

    // Someone created a chat/group that includes us: reload to get per-user names
    socket.on('conversation:new', () => {
      api.getConversations(currentUser.id).then(setConversations).catch(console.error);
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

    // Typing indicators
    socket.on('typing:started', ({ conversationId, userName }) => {
      setTypingMap((prev) => ({
        ...prev,
        [conversationId]: `${userName} ${t('typing')}`,
      }));
    });

    socket.on('typing:stopped', ({ conversationId }) => {
      setTypingMap((prev) => {
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
    });

    // WebRTC Signaling: Incoming Call
    socket.on('call:incoming', ({ callId, caller, callType, conversationId }) => {
      // Already in a call: politely decline instead of stacking modals
      if (activeCall) {
        socket.emit('call:reject', { callId, callerUserId: caller.id });
        return;
      }
      setIncomingCall({ callId, caller, callType, conversationId });
    });

    // Call Accepted by Callee (for Caller)
    socket.on('call:accepted', async ({ callId, callee }) => {
      if (activeCall && activeCall.isCaller && activeCall.callId === callId) {
        setCallAnswered(true);
        // Send WebRTC offer
        try {
          const offer = await webrtcManagerRef.current.createOffer();
          socket.emit('webrtc:offer', { targetUserId: callee.id, sdp: offer });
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
      setIncomingCall((prev) => (prev && prev.callId === callId ? null : prev));
      if (activeCall && activeCall.callId === callId) {
        soundEffects.playCallEnd();
        handleCloseCall();
      }
    });

    // Recipient has no open socket
    socket.on('call:failed', () => {
      soundEffects.playCallEnd();
      setCallNotice(t('callUnavailable'));
      handleCloseCall();
    });

    // WebRTC Offer received (Callee side)
    socket.on('webrtc:offer', async ({ sdp, fromUserId }) => {
      try {
        const answer = await webrtcManagerRef.current.handleOffer(sdp);
        socket.emit('webrtc:answer', { targetUserId: fromUserId, sdp: answer });
      } catch (err) {
        console.warn('[WebRTC] Error handling offer:', err);
      }
    });

    // WebRTC Answer received (Caller side)
    socket.on('webrtc:answer', async ({ sdp }) => {
      try {
        await webrtcManagerRef.current.handleAnswer(sdp);
      } catch (err) {
        console.warn('[WebRTC] Error handling answer:', err);
      }
    });

    // ICE Candidate exchange
    socket.on('webrtc:ice-candidate', async ({ candidate }) => {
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
          targetUserId: activeCall.partner.id,
          candidate,
        });
      }
    };

    return () => {
      socket.off('presence:update');
      socket.off('conversation:updated');
      socket.off('conversation:new');
      socket.off('call:failed');
      socket.off('message:new');
      socket.off('message:reaction_updated');
      socket.off('message:pin_updated');
      socket.off('message:deleted');
      socket.off('typing:started');
      socket.off('typing:stopped');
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
      handleEndCall(0);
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

  // Send Message handler with instant optimistic rendering
  const handleSendMessage = async (
    content: string,
    type: 'text' | 'image' | 'file' | 'audio' = 'text',
    attachments?: Attachment[],
    replyTo?: { id: string; senderName: string; content: string }
  ) => {
    if (!activeConversationId || !currentUser) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const optimisticMsg: Message = {
      id: tempId,
      conversationId: activeConversationId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      content: content || '',
      type: type || 'text',
      attachments,
      replyTo,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };

    // 1. Immediately render in chat feed with 0ms delay!
    setMessages((prev) => [...prev, optimisticMsg]);

    // 2. Optimistically update sidebar conversation preview
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversationId
          ? { ...c, lastMessage: optimisticMsg, updatedAt: optimisticMsg.createdAt }
          : c
      )
    );

    soundEffects.playMessageSent();

    try {
      const sentMessage = await api.sendMessage(activeConversationId, content, type, attachments, replyTo);
      if (sentMessage) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...sentMessage, status: 'sent' } : m))
        );
      }
    } catch (err) {
      console.error('[Send message error]', err);
      // Keep optimistic message so user doesn't lose text
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'sent' } : m))
      );
    }
  };

  // Typing emitter
  const handleTyping = (isTyping: boolean) => {
    if (!activeConversationId || !currentUser) return;
    const socket = getSocket();
    if (isTyping) {
      socket.emit('typing:start', {
        conversationId: activeConversationId,
        userId: currentUser.id,
        userName: currentUser.name,
      });
    } else {
      socket.emit('typing:stop', {
        conversationId: activeConversationId,
        userId: currentUser.id,
      });
    }
  };

  // Initiate 1-on-1 Call with instant UI response
  const handleStartCall = async (partner: User, callType: 'audio' | 'video') => {
    if (!currentUser || activeCall || incomingCall) return;

    try {
      const callId = `call-${Date.now()}`;
      const socket = getSocket();

      // Show call modal immediately for crisp zero-latency feedback
      setActiveCall({
        callId,
        partner,
        callType,
        isCaller: true,
        conversationId: activeConversationId || undefined,
      });

      setCallAnswered(false);
      setLocalStreamReady(false);

      // Initialize local stream
      await webrtcManagerRef.current.initLocalStream(
        callType === 'video',
        true,
        currentUser.name
      );
      setLocalStreamReady(true);

      socket.emit('call:invite', {
        targetUserId: partner.id,
        callType,
        conversationId: activeConversationId || 'conv-direct-1',
        callId,
      });
    } catch (err) {
      console.warn('[Call initiation error]', err);
    }
  };

  // Accept Incoming Call
  const handleAcceptIncomingCall = async () => {
    if (!incomingCall) return;

    try {
      await webrtcManagerRef.current.initLocalStream(
        incomingCall.callType === 'video',
        true
      );
      setLocalStreamReady(true);
      setCallAnswered(true);

      const socket = getSocket();
      socket.emit('call:accept', {
        callId: incomingCall.callId,
        callerUserId: incomingCall.caller.id,
      });

      setActiveCall({
        callId: incomingCall.callId,
        partner: incomingCall.caller,
        callType: incomingCall.callType,
        isCaller: false,
        conversationId: incomingCall.conversationId,
      });

      setIncomingCall(null);
    } catch (err) {
      console.warn('[Call accept error]', err);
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
  };

  // End Call
  const handleEndCall = (duration: number) => {
    if (activeCall) {
      const socket = getSocket();
      socket.emit('call:end', {
        targetUserId: activeCall.partner.id,
        callId: activeCall.callId,
        duration,
        callType: activeCall.callType,
        conversationId: activeCall.conversationId,
      });
    }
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

  // Switch demo user
  const handleLogout = () => {
    if (activeCall) handleEndCall(0);
    api.logout();
    setShowSettings(false);
    setShowProfile(false);
    setIncomingCall(null);
    setConversations([]);
    setMessages([]);
    setActiveConversationId(null);
    setCurrentUser(null);
  };

  const handleSwitchUser = async (userId: string) => {
    try {
      const newUser = await api.switchDemoUser(userId);
      setCurrentUser(newUser);
      joinUserSocket(newUser.id);
      const convs = await api.getConversations(newUser.id);
      setConversations(convs);
      if (convs.length > 0) {
        setActiveConversationId(convs[0].id);
      }
    } catch (err) {
      console.error('[Switch user error]', err);
    }
  };

  // Login with Google handler
  const handleLoginWithGoogle = async (data: { email: string; name?: string; avatar?: string }) => {
    try {
      const u = await api.loginWithGoogle(data);
      setCurrentUser(u);
      joinUserSocket(u.id);
      const convs = await api.getConversations(u.id);
      setConversations(convs);
      if (convs.length > 0) setActiveConversationId(convs[0].id);
    } catch (err) {
      console.error('[Google login error]', err);
    }
  };

  // Login handler
  const handleLogin = async (email: string) => {
    try {
      const u = await api.login(email);
      setCurrentUser(u);
      joinUserSocket(u.id);
      const convs = await api.getConversations(u.id);
      setConversations(convs);
      if (convs.length > 0) setActiveConversationId(convs[0].id);
    } catch (err) {
      console.error('[Login error]', err);
    }
  };

  const handleRegister = async (data: { name: string; email: string; mssv: string; faculty?: string; id?: string }) => {
    try {
      const u = await api.register(data);
      setCurrentUser(u);
      joinUserSocket(u.id);
      const userList = await api.getUsers();
      setAllUsers(userList);
      const convs = await api.getConversations(u.id);
      setConversations(convs);
    } catch (err) {
      console.error('[Register error]', err);
    }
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
    } catch (err) {
      console.error('[Create group error]', err);
    }
  };

  if (!currentUser) {
    return (
      <AuthPage
        onLogin={handleLogin}
        onLoginWithGoogle={handleLoginWithGoogle}
        onRegister={handleRegister}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F7F8FA] text-[#18202B]">
      {/* 1. Left Nav Rail */}
      <LeftNavRail
        activeTab={activeNavTab}
        onTabChange={setActiveNavTab}
        currentUser={currentUser}
        unreadCount={0}
        onOpenProfile={() => setShowProfile(true)}
        onOpenSettings={() => setShowSettings(true)}
        onLogout={handleLogout}
      />

      {/* 2. Middle & Main Content based on activeNavTab */}
      {activeNavTab === 'messages' && (
        <div className="flex flex-1 h-full overflow-hidden">
          {/* Conversation Sidebar */}
          <ConversationSidebar
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={setActiveConversationId}
            onOpenNewChat={() => setShowNewChat(true)}
            onOpenNewGroup={() => setShowNewGroup(true)}
            currentUser={currentUser}
            onlineUserIds={onlineUserIds}
            allUsers={allUsers}
            onStartDirectChat={handleStartDirectChat}
          />

          {/* Main Chat Area */}
          <div className="flex-1 flex flex-col h-full bg-white overflow-hidden relative">
            {activeConversation ? (
              <>
                {/* Header */}
                <ChatHeader
                  conversation={activeConversation}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  isPartnerOnline={isPartnerOnline}
                  typingText={typingMap[activeConversation.id] || null}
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
              conversation={activeConversation}
              messages={messages}
              allUsers={allUsers}
              onClose={() => setIsInfoOpen(false)}
              onlineUserIds={onlineUserIds}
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
