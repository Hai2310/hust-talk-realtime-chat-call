import React, { useEffect } from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { soundEffects } from '../../services/soundEffects';
import { Phone, Video, PhoneOff, PhoneCall } from 'lucide-react';

interface IncomingCallModalProps {
  caller: User;
  callType: 'audio' | 'video';
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  caller,
  callType,
  onAccept,
  onDecline,
}) => {
  const { t } = useLanguage();

  useEffect(() => {
    soundEffects.startRingtone();
    return () => {
      soundEffects.stopRingtone();
    };
  }, []);

  const handleAccept = () => {
    soundEffects.stopRingtone();
    onAccept();
  };

  const handleDecline = () => {
    soundEffects.stopRingtone();
    soundEffects.playCallEnd();
    onDecline();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs select-none animate-in fade-in zoom-in-95 duration-200">
      <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-[#E6E8ED] flex flex-col items-center text-center relative overflow-hidden">
        {/* HUST Red accent glow */}
        <div className="absolute -top-16 -right-16 w-36 h-36 bg-[#B5121B]/15 rounded-full blur-2xl" />
        <div className="absolute -bottom-16 -left-16 w-36 h-36 bg-[#D72638]/15 rounded-full blur-2xl" />

        {/* Pulsing Avatar Frame */}
        <div className="relative mb-4 mt-2">
          <div className="absolute inset-0 rounded-full bg-[#B5121B]/20 animate-ping" />
          <img
            src={caller.avatar}
            alt={caller.name}
            className="relative w-24 h-24 rounded-full object-cover border-4 border-white shadow-lg"
          />
          <div className="absolute bottom-0 right-0 p-2 rounded-full bg-[#B5121B] text-white border-2 border-white shadow-md">
            {callType === 'video' ? (
              <Video className="w-4 h-4" />
            ) : (
              <Phone className="w-4 h-4" />
            )}
          </div>
        </div>

        <h3 className="text-lg font-bold text-[#18202B] mb-0.5">{caller.name}</h3>
        <p className="text-xs text-[#667085] mb-2">{caller.faculty || 'Bách Khoa Hà Nội'}</p>

        <p className="text-xs font-semibold text-[#B5121B] animate-pulse mb-8">
          {callType === 'video' ? t('incomingVideoCall') : t('incomingAudioCall')}{' '}
          {caller.name}...
        </p>

        {/* Action Buttons: Accept / Decline */}
        <div className="flex items-center justify-center gap-10 w-full">
          {/* Decline Button */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={handleDecline}
              className="w-14 h-14 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 shadow-lg shadow-red-600/30 active:scale-95 transition-all"
              title={t('decline')}
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <span className="text-[11px] font-medium text-[#667085]">{t('decline')}</span>
          </div>

          {/* Accept Button */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={handleAccept}
              className="w-14 h-14 rounded-full bg-green-600 text-white flex items-center justify-center hover:bg-green-700 shadow-lg shadow-green-600/30 active:scale-95 transition-all animate-bounce"
              title={t('accept')}
            >
              <PhoneCall className="w-6 h-6" />
            </button>
            <span className="text-[11px] font-medium text-green-700 font-semibold">{t('accept')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
