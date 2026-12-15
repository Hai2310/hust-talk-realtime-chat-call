import React, { useRef, useEffect, useState } from 'react';
import { Message, User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { attachmentUrl } from '../../services/backend';
import { needsReceipt } from '../../../shared/receipts';
import { sendReceipts } from '../../services/socket';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import {
  Check,
  CheckCheck,
  Smile,
  Reply,
  Pin,
  MoreVertical,
  Download,
  FileText,
  Phone,
  Video,
  Clock,
  Trash2,
  Copy,
  ArrowDown,
} from 'lucide-react';

interface MessageListProps {
  messages: Message[];
  currentUser: User | null;
  onReplyMessage: (msg: Message) => void;
  onToggleReaction: (msgId: string, emoji: string) => void;
  onTogglePin: (msgId: string) => void;
  onDeleteMessage: (msgId: string) => void;
  isGroup?: boolean;
}

const COMMON_EMOJIS = ['👍', '❤️', '🔥', '🎉', '😂', '👏'];

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  currentUser,
  onReplyMessage,
  onToggleReaction,
  onTogglePin,
  onDeleteMessage,
  isGroup = false,
}) => {
  const { t } = useLanguage();
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [hoveredMsgId, setHoveredMsgId] = useState<string | null>(null);
  const [activeReactionPickerId, setActiveReactionPickerId] = useState<string | null>(null);
  const [showScrollBottomButton, setShowScrollBottomButton] = useState(false);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior });
  };

  // Track scroll position to decide whether to auto-scroll or show floating indicator
  const handleScroll = () => {
    if (!listContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = listContainerRef.current;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    setShowScrollBottomButton(distanceToBottom > 180);
  };

  // Auto-scroll on new message if close to bottom or if sent by currentUser
  useEffect(() => {
    if (!listContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = listContainerRef.current;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    const lastMsg = messages[messages.length - 1];
    const isMyMessage = lastMsg && lastMsg.senderId === currentUser?.id;

    if (distanceToBottom < 200 || isMyMessage) {
      requestAnimationFrame(() => {
        scrollToBottom(isMyMessage ? 'smooth' : 'auto');
      });
    }
  }, [messages.at(-1)?.id, currentUser?.id]);

  // A mounted chat can still be hidden by the mobile sidebar, a background tab or scrolling.
  useEffect(() => {
    const root = listContainerRef.current;
    if (!root || !currentUser) return;
    const visible = new Set<string>();
    const report = () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus() || !root.clientHeight) return;
      const ids = messages.filter((m) => visible.has(m.id) && needsReceipt(m, currentUser.id, 'read'));
      if (ids.length) sendReceipts(ids[0].conversationId, ids.map((m) => m.id), 'read');
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.incomingId!;
        if (entry.isIntersecting && entry.intersectionRect.height > 0) visible.add(id);
        else visible.delete(id);
      }
      report();
    }, { root, threshold: 0.01 });
    root.querySelectorAll('[data-incoming-id]').forEach((node) => observer.observe(node));
    document.addEventListener('visibilitychange', report);
    window.addEventListener('focus', report);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', report);
      window.removeEventListener('focus', report);
    };
  }, [messages, currentUser]);

  const formatMessageTime = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const copyToClipboard = (text: string) => {
    if (text) navigator.clipboard.writeText(text);
  };

  return (
    <div
      ref={listContainerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F8FA] relative select-text"
    >
      {messages.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-center text-[#667085]">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF0F1] flex items-center justify-center text-[#B5121B] mb-3 shadow-xs">
            <Smile className="w-7 h-7" />
          </div>
          <p className="text-sm font-semibold text-[#18202B]">
            {t('startNewChatPrompt')}
          </p>
          <p className="text-xs text-[#667085] mt-1 max-w-sm">
            {t('selectConversationSub')}
          </p>
        </div>
      ) : (
        messages.map((msg) => {
          const isSender = msg.senderId === currentUser?.id;
          const isSystem = msg.type === 'system';
          const isCallLog = msg.type === 'call_log';
          const isSending = msg.status === 'sending';

          if (isSystem) {
            return (
              <div key={msg.id} className="flex justify-center my-3 animate-in fade-in duration-150">
                <span className="text-xs bg-[#E6E8ED]/70 text-[#667085] px-3 py-1 rounded-full font-medium">
                  {msg.content}
                </span>
              </div>
            );
          }

          if (isCallLog) {
            return (
              <div key={msg.id} className="flex justify-center my-3 animate-in fade-in duration-150">
                <div className="flex items-center gap-2 text-xs bg-white border border-[#E6E8ED] text-[#18202B] px-3.5 py-1.5 rounded-full shadow-xs">
                  <Phone className="w-3.5 h-3.5 text-[#B5121B]" />
                  <span>{msg.content}</span>
                  <span className="text-[10px] text-[#667085]">
                    {formatMessageTime(msg.createdAt)}
                  </span>
                </div>
              </div>
            );
          }

          const receiptLabel = isSending ? t('messageSending')
            : msg.status === 'read' ? t('messageRead')
            : msg.status === 'delivered' ? t('messageDelivered') : t('messageSent');
          const receiptCount = msg.status === 'read' ? msg.readBy?.length : msg.deliveredTo?.length;
          const hasReactions = msg.reactions && msg.reactions.length > 0;

          return (
            <div
              key={msg.id}
              data-incoming-id={!isSender && currentUser && needsReceipt(msg, currentUser.id, 'read') ? msg.id : undefined}
              onMouseEnter={() => setHoveredMsgId(msg.id)}
              onMouseLeave={() => {
                setHoveredMsgId(null);
                setActiveReactionPickerId(null);
              }}
              className={`group relative flex items-end gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-150 ${
                isSender ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              {/* Avatar for receiver or in groups */}
              {!isSender && (
                <img
                  src={
                    msg.senderAvatar ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                  }
                  alt={msg.senderName}
                  className="w-8 h-8 rounded-full object-cover border border-[#E6E8ED] flex-shrink-0 mb-1"
                />
              )}

              {/* Message Container */}
              <div
                className={`max-w-[78%] md:max-w-[68%] flex flex-col ${
                  isSender ? 'items-end' : 'items-start'
                }`}
              >
                {/* Sender Name in Group chats */}
                {!isSender && isGroup && (
                  <span className="text-[11px] font-semibold text-[#667085] ml-1 mb-0.5">
                    {msg.senderName}
                  </span>
                )}

                {/* Reply preview reference */}
                {msg.replyTo && (
                  <div
                    className={`mb-1 px-3 py-1.5 rounded-lg text-xs border-l-2 text-left truncate max-w-full ${
                      isSender
                        ? 'bg-[#B5121B]/15 border-[#B5121B] text-[#B5121B]'
                        : 'bg-gray-200 border-[#667085] text-[#18202B]'
                    }`}
                  >
                    <span className="font-semibold block text-[10px]">
                      {msg.replyTo.senderName}
                    </span>
                    <span className="truncate block opacity-90">{msg.replyTo.content}</span>
                  </div>
                )}

                {/* Bubble */}
                <div
                  className={`relative rounded-2xl px-4 py-2.5 text-xs shadow-xs break-words transition-all ${
                    isSender
                      ? 'bg-gradient-to-r from-[#D72638] via-[#B5121B] to-[#8F0D16] text-white rounded-br-xs'
                      : 'bg-white text-[#18202B] border border-[#E6E8ED] rounded-bl-xs'
                  } ${isSending ? 'opacity-85' : 'opacity-100'}`}
                >
                  {/* Pinned Icon */}
                  {msg.isPinned && (
                    <div className="flex items-center gap-1 text-[10px] font-medium text-amber-300 mb-1">
                      <Pin className="w-3 h-3 fill-amber-300" />
                      <span>{t('pinned')}</span>
                    </div>
                  )}

                  {/* Audio voice note */}
                  {msg.type === 'audio' && (
                    <div className="my-1">
                      <VoiceMessagePlayer
                        audioUrl={attachmentUrl(msg.attachments?.[0]?.url ?? '')}
                        isSender={isSender}
                      />
                    </div>
                  )}

                  {/* Image attachment */}
                  {msg.attachments &&
                    msg.attachments.some((a) => a.type === 'image') && (
                      <div className="grid gap-1.5 my-1.5">
                        {msg.attachments
                          .filter((a) => a.type === 'image')
                          .map((att) => (
                            <a
                              key={att.id}
                              href={attachmentUrl(att.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-xl overflow-hidden block border border-black/10 hover:opacity-95 transition-opacity"
                            >
                              <img
                                src={attachmentUrl(att.url)}
                                alt={att.name}
                                loading="lazy"
                                className="max-h-60 rounded-xl object-cover"
                              />
                            </a>
                          ))}
                      </div>
                    )}

                  {/* File / Doc attachment */}
                  {msg.attachments &&
                    msg.attachments.some((a) => a.type !== 'image' && a.type !== 'audio') && (
                      <div className="space-y-1.5 my-1.5">
                        {msg.attachments
                          .filter((a) => a.type !== 'image' && a.type !== 'audio')
                          .map((att) => (
                            <a
                              key={att.id}
                              href={attachmentUrl(att.url)}
                              download={att.name}
                              className={`flex items-center gap-2.5 p-2 rounded-xl transition-all ${
                                isSender
                                  ? 'bg-white/15 hover:bg-white/25 text-white'
                                  : 'bg-[#F1F3F6] hover:bg-[#E6E8ED] text-[#18202B]'
                              }`}
                            >
                              <FileText className="w-5 h-5 flex-shrink-0" />
                              <div className="flex-1 min-w-0 text-left">
                                <p className="font-semibold truncate">{att.name}</p>
                                <p className="text-[10px] opacity-75">
                                  {(att.size / 1024).toFixed(1)} KB
                                </p>
                              </div>
                              <Download className="w-4 h-4 flex-shrink-0 opacity-80" />
                            </a>
                          ))}
                      </div>
                    )}

                  {/* Text content */}
                  {msg.content && <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>}

                  {/* Footer Timestamp & Delivery status */}
                  <div
                    className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${
                      isSender ? 'text-white/80' : 'text-[#667085]'
                    }`}
                  >
                    <span>{formatMessageTime(msg.createdAt)}</span>
                    {msg.isEdited && <span>({t('edited')})</span>}
                    {isSender && (
                      <span className="inline-flex items-center gap-1 text-white/95" data-status={msg.status ?? 'sent'}>
                        {isSending ? <Clock className="w-3 h-3 animate-pulse" />
                          : msg.status === 'read' || msg.status === 'delivered'
                            ? <CheckCheck className="w-3.5 h-3.5" />
                            : <Check className="w-3.5 h-3.5" />}
                        {receiptLabel}{isGroup && receiptCount ? ' (' + receiptCount + ')' : ''}
                      </span>
                    )}
                  </div>
                </div>

                {/* Reactions badge row */}
                {hasReactions && (
                  <div
                    className={`flex items-center flex-wrap gap-1 mt-1 ${
                      isSender ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {Array.from(new Set(msg.reactions!.map((r) => r.emoji))).map((emoji) => {
                      const count = msg.reactions!.filter((r) => r.emoji === emoji).length;
                      const hasUserReacted = msg.reactions!.some(
                        (r) => r.emoji === emoji && r.userId === currentUser?.id
                      );

                      return (
                        <button
                          key={emoji}
                          onClick={() => onToggleReaction(msg.id, emoji)}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border shadow-2xs transition-all ${
                            hasUserReacted
                              ? 'bg-[#FFF0F1] border-[#B5121B]/40 text-[#B5121B]'
                              : 'bg-white border-[#E6E8ED] text-[#18202B] hover:bg-gray-50'
                          }`}
                        >
                          <span>{emoji}</span>
                          <span>{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Hover Quick Actions Bar */}
              {(hoveredMsgId === msg.id || activeReactionPickerId === msg.id) && !isSending && (
                <div
                  className={`flex items-center gap-0.5 bg-white border border-[#E6E8ED] rounded-xl px-1.5 py-1 shadow-md z-10 transition-all ${
                    isSender ? 'mr-1' : 'ml-1'
                  }`}
                >
                  {/* Emoji reaction picker button */}
                  <div className="relative">
                    <button
                      onClick={() =>
                        setActiveReactionPickerId(
                          activeReactionPickerId === msg.id ? null : msg.id
                        )
                      }
                      title={t('react')}
                      className="p-1 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] cursor-pointer"
                    >
                      <Smile className="w-3.5 h-3.5" />
                    </button>

                    {/* Popover emoji list */}
                    {activeReactionPickerId === msg.id && (
                      <div className="absolute bottom-full mb-1 left-0 bg-white border border-[#E6E8ED] rounded-xl shadow-lg p-1.5 flex items-center gap-1 z-50">
                        {COMMON_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => {
                              onToggleReaction(msg.id, emoji);
                              setActiveReactionPickerId(null);
                            }}
                            className="w-7 h-7 flex items-center justify-center hover:scale-125 transition-transform text-sm cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Reply button */}
                  <button
                    onClick={() => onReplyMessage(msg)}
                    title={t('reply')}
                    className="p-1 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] cursor-pointer"
                  >
                    <Reply className="w-3.5 h-3.5" />
                  </button>

                  {/* Pin message button */}
                  <button
                    onClick={() => onTogglePin(msg.id)}
                    title={msg.isPinned ? t('unpinMessage') : t('pinMessage')}
                    className={`p-1 rounded-lg hover:bg-[#FFF0F1] cursor-pointer ${
                      msg.isPinned ? 'text-[#B5121B]' : 'text-[#667085] hover:text-[#B5121B]'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>

                  {/* Copy button */}
                  <button
                    onClick={() => copyToClipboard(msg.content)}
                    title={t('copyContent')}
                    className="p-1 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  {/* Delete button (sender only) */}
                  {isSender && (
                    <button
                      onClick={() => onDeleteMessage(msg.id)}
                      title={t('deleteMessage')}
                      className="p-1 rounded-lg text-[#667085] hover:text-[#D72638] hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Floating Scroll To Bottom Button */}
      {showScrollBottomButton && (
        <button
          onClick={() => scrollToBottom('smooth')}
          className="fixed bottom-20 right-8 z-30 flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#B5121B] text-white shadow-lg hover:bg-[#8F0D16] active:scale-95 transition-all text-xs font-semibold cursor-pointer"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span>Cuộn xuống</span>
        </button>
      )}

      <div ref={bottomRef} />
    </div>
  );
};
