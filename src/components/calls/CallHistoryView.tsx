import React, { useState } from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Clock,
  Calendar,
} from 'lucide-react';

interface CallRecordEnriched {
  id: string;
  type: 'audio' | 'video';
  caller?: User;
  receiver?: User;
  status: 'completed' | 'missed' | 'rejected';
  duration: number;
  createdAt: string;
}

interface CallHistoryViewProps {
  calls: CallRecordEnriched[];
  currentUser: User | null;
  onStartCall: (user: User, callType: 'audio' | 'video') => void;
}

export const CallHistoryView: React.FC<CallHistoryViewProps> = ({
  calls,
  currentUser,
  onStartCall,
}) => {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<'all' | 'video' | 'audio'>('all');

  const filtered = calls.filter((c) => {
    if (filter === 'video') return c.type === 'video';
    if (filter === 'audio') return c.type === 'audio';
    return true;
  });

  const formatDuration = (secs: number) => {
    if (secs === 0) return '0s';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    if (m === 0) return `${s}s`;
    return `${m}m ${s}s`;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div className="flex-1 bg-[#F7F8FA] flex flex-col h-full select-none overflow-hidden">
      {/* Header */}
      <div className="p-6 bg-white border-b border-[#E6E8ED]">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#18202B]">
              {t('navCalls')}
            </h1>
            <p className="text-xs text-[#667085] mt-1">
              Nhật ký các cuộc gọi thoại và video WebRTC P2P
            </p>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-[#F1F3F6] rounded-xl text-xs font-medium">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                filter === 'all'
                  ? 'bg-white text-[#B5121B] font-semibold shadow-xs'
                  : 'text-[#667085] hover:text-[#18202B]'
              }`}
            >
              {t('tabAll')}
            </button>
            <button
              onClick={() => setFilter('video')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                filter === 'video'
                  ? 'bg-white text-[#B5121B] font-semibold shadow-xs'
                  : 'text-[#667085] hover:text-[#18202B]'
              }`}
            >
              Video
            </button>
            <button
              onClick={() => setFilter('audio')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                filter === 'audio'
                  ? 'bg-white text-[#B5121B] font-semibold shadow-xs'
                  : 'text-[#667085] hover:text-[#18202B]'
              }`}
            >
              Audio
            </button>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-[#667085] text-xs">
              {t('noCallsYet')}
            </div>
          ) : (
            filtered.map((call) => {
              const isOutgoing = call.caller?.id === currentUser?.id;
              const partner = isOutgoing ? call.receiver : call.caller;

              return (
                <div
                  key={call.id}
                  className="bg-white border border-[#E6E8ED] rounded-2xl p-3.5 flex items-center justify-between hover:border-[#B5121B]/40 hover:shadow-xs transition-all"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={
                        partner?.avatar ||
                        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                      }
                      alt={partner?.name || 'User'}
                      className="w-11 h-11 rounded-full object-cover border border-[#E6E8ED]"
                    />

                    <div>
                      <h3 className="text-sm font-semibold text-[#18202B]">
                        {partner?.name || 'HUST Student'}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-[#667085] mt-0.5">
                        {isOutgoing ? (
                          <span className="flex items-center gap-1 text-blue-600">
                            <PhoneOutgoing className="w-3.5 h-3.5" /> {t('outgoingCall')}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-green-600">
                            <PhoneIncoming className="w-3.5 h-3.5" /> {t('incomingCallLog')}
                          </span>
                        )}
                        <span>•</span>
                        <span className="font-mono">{formatDate(call.createdAt)}</span>
                        <span>•</span>
                        <span className="text-[11px] font-semibold">
                          {formatDuration(call.duration)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {partner && (
                      <>
                        <button
                          onClick={() => onStartCall(partner, 'audio')}
                          className="p-2 rounded-xl text-[#667085] bg-[#F1F3F6] hover:bg-[#B5121B] hover:text-white transition-all shadow-xs"
                          title={t('callAudio')}
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onStartCall(partner, 'video')}
                          className="p-2 rounded-xl text-[#B5121B] bg-[#FFF0F1] hover:bg-[#B5121B] hover:text-white transition-all shadow-xs"
                          title={t('callVideo')}
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
