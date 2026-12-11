import React, { useState } from 'react';
import { Conversation, User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { HustOfficialLogo } from '../common/HustOfficialLogo';
import {
  Search,
  Plus,
  Users,
  Pin,
  CheckCheck,
  GraduationCap,
  Sparkles,
  MessageSquarePlus,
  Hash,
  X,
  MessageSquare,
  User as UserIcon,
} from 'lucide-react';

interface ConversationSidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onOpenNewChat: () => void;
  onOpenNewGroup: () => void;
  currentUser: User | null;
  onlineUserIds: Set<string>;
  allUsers?: User[];
  onStartDirectChat?: (user: User) => void;
}

export const ConversationSidebar: React.FC<ConversationSidebarProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onOpenNewChat,
  onOpenNewGroup,
  currentUser,
  onlineUserIds,
  allUsers = [],
  onStartDirectChat,
}) => {
  const { t, language } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'groups'>('all');

  const cleanQuery = searchQuery.trim().toLowerCase();

  // Filter conversations based on query and active tab
  const filtered = conversations.filter((conv) => {
    const matchQuery =
      conv.name.toLowerCase().includes(cleanQuery) ||
      (conv.lastMessage?.content &&
        conv.lastMessage.content.toLowerCase().includes(cleanQuery));

    if (!matchQuery) return false;

    if (activeTab === 'unread') {
      return (conv.unreadCount || 0) > 0;
    }
    if (activeTab === 'groups') {
      return conv.type === 'group';
    }
    return true;
  });

  // Tìm người dùng trong danh bạ theo Tên hoặc ID (MSSV)
  const matchedUsers = cleanQuery
    ? allUsers.filter((u) => {
        if (u.id === currentUser?.id) return false;
        return (
          u.name.toLowerCase().includes(cleanQuery) ||
          (u.id && u.id.toLowerCase().includes(cleanQuery)) ||
          (u.mssv && u.mssv.toLowerCase().includes(cleanQuery)) ||
          u.email.toLowerCase().includes(cleanQuery)
        );
      })
    : [];

  // Sort pinned first, then by updatedAt
  const sorted = [...filtered].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
  });

  const formatTime = (isoString?: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
  };

  return (
    <div className="w-full md:w-72 lg:w-80 bg-white border-r border-[#E6E8ED] flex flex-col h-full select-none flex-shrink-0">
      {/* Top Header & Action */}
      <div className="p-4 pb-2 border-b border-[#E6E8ED]/60">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <HustOfficialLogo size="xs" showWordmark={false} />
            <div>
              <h1 className="text-xl font-bold text-[#18202B] tracking-tight">
                {t('navMessages')}
              </h1>
              <p className="text-xs text-[#667085] flex items-center gap-1 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                {t('universityName')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenNewChat}
              title={t('newChat')}
              className="p-2 rounded-xl text-[#B5121B] bg-[#FFF0F1] hover:bg-[#B5121B] hover:text-white transition-all shadow-xs"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenNewGroup}
              title={t('createGroup')}
              className="p-2 rounded-xl text-[#667085] bg-[#F1F3F6] hover:bg-[#B5121B] hover:text-white transition-all shadow-xs"
            >
              <Users className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative mb-3">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'vi'
                ? 'Tìm cuộc trò chuyện, tên hoặc ID người dùng...'
                : 'Search chats, name or user ID...'
            }
            className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white transition-all placeholder:text-[#667085]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#18202B] p-0.5 rounded-full"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Tabs: All, Unread, Groups */}
        <div className="flex items-center gap-1 p-0.5 bg-[#F1F3F6] rounded-xl text-xs font-medium">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex-1 py-1.5 rounded-lg text-center transition-all ${
              activeTab === 'all'
                ? 'bg-white text-[#B5121B] font-semibold shadow-xs'
                : 'text-[#667085] hover:text-[#18202B]'
            }`}
          >
            {t('tabAll')}
          </button>
          <button
            onClick={() => setActiveTab('unread')}
            className={`flex-1 py-1.5 rounded-lg text-center transition-all ${
              activeTab === 'unread'
                ? 'bg-white text-[#B5121B] font-semibold shadow-xs'
                : 'text-[#667085] hover:text-[#18202B]'
            }`}
          >
            {t('tabUnread')}
          </button>
          <button
            onClick={() => setActiveTab('groups')}
            className={`flex-1 py-1.5 rounded-lg text-center transition-all ${
              activeTab === 'groups'
                ? 'bg-white text-[#B5121B] font-semibold shadow-xs'
                : 'text-[#667085] hover:text-[#18202B]'
            }`}
          >
            {t('tabGroups')}
          </button>
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E6E8ED]/40 p-2 space-y-1">
        {/* Matched Users from Directory by Name or ID */}
        {matchedUsers.length > 0 && (
          <div className="mb-2 p-2 bg-[#FFF0F1]/60 rounded-xl border border-[#B5121B]/20">
            <div className="flex items-center justify-between px-1 py-0.5 text-[11px] font-bold text-[#B5121B] mb-1.5">
              <span className="flex items-center gap-1">
                <UserIcon className="w-3 h-3" />
                <span>{language === 'vi' ? 'Người dùng tìm thấy theo Tên / ID' : 'Users found by Name / ID'}</span>
              </span>
              <span className="text-[10px] bg-[#B5121B] text-white px-1.5 py-0.2 rounded-full font-mono">
                {matchedUsers.length}
              </span>
            </div>
            <div className="space-y-1">
              {matchedUsers.map((user) => (
                <div
                  key={user.id}
                  onClick={() => {
                    if (onStartDirectChat) onStartDirectChat(user);
                    setSearchQuery('');
                  }}
                  className="flex items-center justify-between p-2 rounded-xl bg-white hover:bg-[#FFF0F1] border border-[#E6E8ED] hover:border-[#B5121B]/30 cursor-pointer transition-all group shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-8 h-8 rounded-full object-cover border border-[#E6E8ED] flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#18202B] group-hover:text-[#B5121B] truncate">
                          {user.name}
                        </span>
                        <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-0.5">
                          <Hash className="w-2 h-2" />
                          <span>{user.mssv || user.id}</span>
                        </span>
                      </div>
                      <span className="text-[10px] text-[#667085] truncate block">
                        {user.faculty || user.email}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="p-1.5 rounded-lg text-[#B5121B] bg-[#FFF0F1] group-hover:bg-[#B5121B] group-hover:text-white transition-all flex-shrink-0"
                    title={t('messageAction')}
                  >
                    <MessageSquare className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {sorted.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center justify-center text-[#667085]">
            <GraduationCap className="w-10 h-10 text-[#667085]/40 mb-2" />
            <p className="text-xs font-medium">{t('noConversations')}</p>
            <p className="text-[11px] text-[#667085] mt-1">{t('startNewChatPrompt')}</p>
          </div>
        ) : (
          sorted.map((conv) => {
            const isSelected = activeConversationId === conv.id;

            // Direct partner online status
            const otherMember = conv.members.find((m) => m.userId !== currentUser?.id);
            const isOtherOnline = otherMember ? onlineUserIds.has(otherMember.userId) : false;

            return (
              <div
                key={conv.id}
                onClick={() => onSelectConversation(conv.id)}
                className={`relative flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#FFF0F1] border border-[#B5121B]/30 shadow-xs'
                    : 'hover:bg-[#F7F8FA] border border-transparent'
                }`}
              >
                {/* Avatar with status indicator */}
                <div className="relative flex-shrink-0">
                  <img
                    src={
                      conv.avatar ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                    }
                    alt={conv.name}
                    className="w-11 h-11 rounded-full object-cover border border-[#E6E8ED]"
                  />
                  {conv.type === 'direct' && isOtherOnline && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#16A34A] border-2 border-white" />
                  )}
                  {conv.type === 'group' && (
                    <span className="absolute bottom-0 right-0 p-0.5 rounded-full bg-[#B5121B] text-white border-2 border-white">
                      <Users className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>

                {/* Info & Last message */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3
                      className={`text-xs font-semibold truncate ${
                        isSelected ? 'text-[#B5121B]' : 'text-[#18202B]'
                      }`}
                    >
                      {conv.name}
                    </h3>
                    <span className="text-[10px] text-[#667085] flex-shrink-0 ml-1">
                      {formatTime(conv.lastMessage?.createdAt || conv.updatedAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <p className="text-[11px] text-[#667085] truncate max-w-[170px]">
                      {conv.lastMessage ? (
                        <>
                          {conv.lastMessage.senderId === currentUser?.id ? (
                            <span className="text-[#18202B] font-medium mr-1">
                              {t('you')}:
                            </span>
                          ) : conv.type === 'group' ? (
                            <span className="font-medium mr-1">
                              {conv.lastMessage.senderName.split(' ').pop()}:
                            </span>
                          ) : null}
                          {conv.lastMessage.content || `[${conv.lastMessage.type}]`}
                        </>
                      ) : (
                        conv.description || t('startNewChatPrompt')
                      )}
                    </p>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {conv.isPinned && (
                        <Pin className="w-3 h-3 text-[#B5121B] rotate-45 flex-shrink-0" />
                      )}
                      {Boolean(conv.unreadCount && conv.unreadCount > 0) && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#B5121B] text-white text-[10px] font-bold">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
