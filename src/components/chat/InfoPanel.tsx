import React, { useState } from 'react';
import { Conversation, Message, User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { attachmentUrl } from '../../services/backend';
import {
  X,
  Users,
  Image as ImageIcon,
  FileText,
  Pin,
  BellOff,
  Bell,
  ShieldCheck,
  UserPlus,
  UserMinus,
  Download,
  ExternalLink,
} from 'lucide-react';

interface InfoPanelProps {
  conversation: Conversation;
  messages: Message[];
  allUsers: User[];
  onClose: () => void;
  onlineUserIds: Set<string>;
  currentUserId: string;
  onChangeGroupMember: (userId: string, remove: boolean) => Promise<void>;
}

export const InfoPanel: React.FC<InfoPanelProps> = ({
  conversation,
  messages,
  allUsers,
  onClose,
  onlineUserIds,
  currentUserId,
  onChangeGroupMember,
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'members' | 'media' | 'files' | 'pins'>('members');
  const [isMuted, setIsMuted] = useState(conversation.isMuted || false);

  const [selectedUser, setSelectedUser] = useState('');
  const [busy, setBusy] = useState(false);
  const [membershipError, setMembershipError] = useState('');
  const canManage = conversation.type === 'group' && conversation.members.some(
    (member) => member.userId === currentUserId && member.role === 'owner',
  );
  const availableUsers = allUsers.filter((user) => !conversation.members.some((member) => member.userId === user.id));

  async function changeMember(userId: string, remove: boolean) {
    if (!userId || busy) return;
    setBusy(true);
    setMembershipError('');
    try {
      await onChangeGroupMember(userId, remove);
      setSelectedUser('');
    } catch (error) {
      setMembershipError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  // Extract shared media
  const mediaList = messages.flatMap(
    (m) => m.attachments?.filter((a) => a.type === 'image' || a.type === 'video') || []
  );

  // Extract shared files
  const fileList = messages.flatMap(
    (m) => m.attachments?.filter((a) => a.type !== 'image' && a.type !== 'video' && a.type !== 'audio') || []
  );

  // Extract pinned messages
  const pinnedMessages = messages.filter((m) => m.isPinned);

  // Group members details
  const members = conversation.members.map((m) => {
    const user = allUsers.find((u) => u.id === m.userId);
    return {
      ...m,
      user,
      isOnline: onlineUserIds.has(m.userId),
    };
  });

  return (
    <div className="fixed inset-0 z-40 md:static md:z-auto w-full md:w-80 bg-white border-l border-[#E6E8ED] flex flex-col h-full select-none flex-shrink-0 animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="p-4 border-b border-[#E6E8ED] flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#18202B]">
          {t('conversationInfo')}
        </h2>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Profile Header */}
      <div className="p-4 flex flex-col items-center text-center border-b border-[#E6E8ED]/60 bg-[#F7F8FA]/50">
        <img
          src={
            conversation.avatar ||
            'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=150&auto=format&fit=crop&q=80'
          }
          alt={conversation.name}
          className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-sm mb-2"
        />
        <h3 className="text-sm font-bold text-[#18202B] truncate max-w-full">
          {conversation.name}
        </h3>
        <p className="text-[11px] text-[#667085] mt-0.5 max-w-[220px]">
          {conversation.description || (conversation.type === 'group' ? 'Nhóm sinh viên Bách Khoa' : 'HUST Messenger')}
        </p>

        {/* Quick actions: Mute toggle */}
        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              isMuted
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-white text-[#667085] border-[#E6E8ED] hover:bg-gray-50'
            }`}
          >
            {isMuted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            <span>{isMuted ? t('notificationsMuted') : t('muteNotifications')}</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs: Members / Media / Files / Pinned */}
      <div className="flex border-b border-[#E6E8ED] text-xs font-semibold px-2 bg-white">
        <button
          onClick={() => setActiveTab('members')}
          className={`flex-1 py-2.5 text-center border-b-2 transition-all ${
            activeTab === 'members'
              ? 'border-[#B5121B] text-[#B5121B]'
              : 'border-transparent text-[#667085] hover:text-[#18202B]'
          }`}
        >
          {t('members')} ({members.length})
        </button>
        <button
          onClick={() => setActiveTab('media')}
          className={`flex-1 py-2.5 text-center border-b-2 transition-all ${
            activeTab === 'media'
              ? 'border-[#B5121B] text-[#B5121B]'
              : 'border-transparent text-[#667085] hover:text-[#18202B]'
          }`}
        >
          Media ({mediaList.length})
        </button>
        <button
          onClick={() => setActiveTab('files')}
          className={`flex-1 py-2.5 text-center border-b-2 transition-all ${
            activeTab === 'files'
              ? 'border-[#B5121B] text-[#B5121B]'
              : 'border-transparent text-[#667085] hover:text-[#18202B]'
          }`}
        >
          Files ({fileList.length})
        </button>
        <button
          onClick={() => setActiveTab('pins')}
          className={`flex-1 py-2.5 text-center border-b-2 transition-all ${
            activeTab === 'pins'
              ? 'border-[#B5121B] text-[#B5121B]'
              : 'border-transparent text-[#667085] hover:text-[#18202B]'
          }`}
        >
          {t('pinned')} ({pinnedMessages.length})
        </button>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === 'members' && (
          <div className="space-y-2">
            {membershipError && <p role="alert" className="text-xs text-red-700">{membershipError}</p>}
            {canManage && availableUsers.length > 0 && (
              <form className="flex gap-2" onSubmit={(event) => {
                event.preventDefault();
                void changeMember(selectedUser, false);
              }}>
                <select aria-label={t('groupSelectMember')} value={selectedUser}
                  onChange={(event) => setSelectedUser(event.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs">
                  <option value="">{t('groupSelectMember')}</option>
                  {availableUsers.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
                </select>
                <button type="submit" disabled={busy || !selectedUser} aria-label={t('groupAddMember')}
                  className="rounded-lg bg-[#B5121B] px-2 text-white disabled:opacity-50">
                  <UserPlus size={16} />
                </button>
              </form>
            )}
            {members.map((m) => (
              <div
                key={m.userId}
                className="flex items-center justify-between p-2 rounded-xl hover:bg-[#F7F8FA] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative">
                    <img
                      src={
                        m.user?.avatar ||
                        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                      }
                      alt={m.user?.name || 'Member'}
                      className="w-9 h-9 rounded-full object-cover border border-[#E6E8ED]"
                    />
                    {m.isOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#16A34A] border-2 border-white" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-semibold text-[#18202B] truncate">
                        {m.user?.name || 'Student'}
                      </p>
                      {m.role === 'owner' && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#FFF0F1] text-[#B5121B] border border-[#B5121B]/30">
                          {t('groupAdmin')}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#667085] truncate">
                      {m.user?.mssv ? `MSSV: ${m.user.mssv}` : m.user?.faculty}
                    </p>
                  </div>
                </div>
                {canManage && m.role !== 'owner' && (
                  <button type="button" disabled={busy} title={t('groupRemoveMember')}
                    aria-label={t('groupRemoveMember') + ': ' + (m.user?.name ?? m.userId)}
                    onClick={() => void changeMember(m.userId, true)}
                    className="rounded-lg p-2 text-red-700 hover:bg-red-50 disabled:opacity-50">
                    <UserMinus size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'media' && (
          <div>
            {mediaList.length === 0 ? (
              <p className="text-center text-xs text-[#667085] py-8">{t('noMediaYet')}</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {mediaList.map((item) => (
                  <a
                    key={item.id}
                    href={attachmentUrl(item.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="aspect-square rounded-xl overflow-hidden border border-[#E6E8ED] hover:opacity-80 transition-opacity"
                  >
                    <img src={attachmentUrl(item.url)} alt={item.name} className="w-full h-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'files' && (
          <div className="space-y-2">
            {fileList.length === 0 ? (
              <p className="text-center text-xs text-[#667085] py-8">{t('noFilesYet')}</p>
            ) : (
              fileList.map((item) => (
                <a
                  key={item.id}
                  href={attachmentUrl(item.url)}
                  download={item.name}
                  className="flex items-center gap-2.5 p-2 rounded-xl bg-[#F7F8FA] hover:bg-[#E6E8ED] transition-colors"
                >
                  <FileText className="w-6 h-6 text-[#B5121B] flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[#18202B] truncate">{item.name}</p>
                    <p className="text-[10px] text-[#667085]">
                      {(item.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <Download className="w-4 h-4 text-[#667085]" />
                </a>
              ))
            )}
          </div>
        )}

        {activeTab === 'pins' && (
          <div className="space-y-2">
            {pinnedMessages.length === 0 ? (
              <p className="text-center text-xs text-[#667085] py-8">{t('noPinnedYet')}</p>
            ) : (
              pinnedMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="p-2.5 rounded-xl bg-[#FFF0F1] border border-[#B5121B]/20 text-xs"
                >
                  <div className="flex items-center justify-between text-[10px] text-[#B5121B] font-bold mb-1">
                    <span>{msg.senderName}</span>
                    <Pin className="w-3 h-3 rotate-45" />
                  </div>
                  <p className="text-[#18202B]">{msg.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
