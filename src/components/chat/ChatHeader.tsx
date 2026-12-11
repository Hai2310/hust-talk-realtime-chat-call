import React from 'react';
import { Conversation, User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { LanguageToggle } from '../common/LanguageToggle';
import {
  Phone,
  Video,
  Info,
  Users,
} from 'lucide-react';

interface ChatHeaderProps {
  conversation: Conversation;
  currentUser: User | null;
  allUsers: User[];
  isPartnerOnline: boolean;
  typingText: string | null;
  onStartVoiceCall: () => void;
  onStartVideoCall: () => void;
  onStartGroupMeeting: () => void;
  onToggleInfoPanel: () => void;
  isInfoOpen: boolean;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  conversation,
  currentUser,
  allUsers,
  isPartnerOnline,
  typingText,
  onStartVoiceCall,
  onStartVideoCall,
  onStartGroupMeeting,
  onToggleInfoPanel,
  isInfoOpen,
}) => {
  const { t } = useLanguage();
  const isGroup = conversation.type === 'group';

  return (
    <div className="h-16 px-4 bg-white border-b border-[#E6E8ED] flex items-center justify-between z-10 select-none flex-shrink-0">
      {/* Left: Avatar & Title & Status */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative flex-shrink-0">
          <img
            src={
              conversation.avatar ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
            }
            alt={conversation.name}
            className="w-10 h-10 rounded-full object-cover border border-[#E6E8ED]"
          />
          {!isGroup && isPartnerOnline && (
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#16A34A] border-2 border-white" />
          )}
          {isGroup && (
            <span className="absolute bottom-0 right-0 p-0.5 rounded-full bg-[#B5121B] text-white border-2 border-white">
              <Users className="w-2.5 h-2.5" />
            </span>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#18202B] truncate">
              {conversation.name}
            </h2>
            {isGroup && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#B5121B] border border-[#B5121B]/30 flex-shrink-0">
                {conversation.members.length} {t('members')}
              </span>
            )}
          </div>

          <p className="text-xs text-[#667085] truncate flex items-center gap-1.5">
            {typingText ? (
              <span className="text-[#B5121B] font-medium animate-pulse flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B5121B] animate-ping" />
                {typingText}
              </span>
            ) : isGroup ? (
              <span>{conversation.description || 'HUST Study Group'}</span>
            ) : isPartnerOnline ? (
              <span className="text-[#16A34A] font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                {t('online')}
              </span>
            ) : (
              <span>{t('offline')}</span>
            )}
          </p>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1.5">
        {/* Language quick switcher */}
        <LanguageToggle compact />

        {/* Audio / Voice Call button */}
        <button
          onClick={isGroup ? onStartGroupMeeting : onStartVoiceCall}
          className="p-2 rounded-xl text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] transition-all"
          title={isGroup ? t('groupConference') : t('callAudio')}
        >
          <Phone className="w-4 h-4" />
        </button>

        {/* Video Call button */}
        <button
          onClick={isGroup ? onStartGroupMeeting : onStartVideoCall}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#FFF0F1] text-[#B5121B] hover:bg-[#B5121B] hover:text-white transition-all shadow-xs"
          title={isGroup ? t('startGroupMeeting') : t('callVideo')}
        >
          <Video className="w-4 h-4" />
          <span className="hidden md:inline">
            {isGroup ? t('groupConference') : t('callVideo')}
          </span>
        </button>

        {/* Toggle Info Panel */}
        <button
          onClick={onToggleInfoPanel}
          className={`p-2 rounded-xl transition-all ${
            isInfoOpen
              ? 'bg-[#B5121B] text-white shadow-xs'
              : 'text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]'
          }`}
          title={t('conversationInfo')}
        >
          <Info className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
