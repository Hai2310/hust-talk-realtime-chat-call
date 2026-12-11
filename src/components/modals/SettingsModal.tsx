import React from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { LanguageToggle } from '../common/LanguageToggle';
import { HustOfficialLogo } from '../common/HustOfficialLogo';
import {
  X,
  Volume2,
  Shield,
  Languages,
  Sparkles,
  LogOut,
  User as UserIcon,
} from 'lucide-react';

interface SettingsModalProps {
  currentUser?: User | null;
  onLogout?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentUser,
  onLogout,
  onClose,
}) => {
  const { t, language } = useLanguage();

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 select-none animate-in fade-in zoom-in-95">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6E8ED] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-[#E6E8ED] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#18202B]">
            {t('settingsTitle')}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Current User Account Information */}
          {currentUser && (
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#FFF0F1]/60 border border-[#B5121B]/20">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={
                    currentUser.avatar ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                  }
                  alt={currentUser.name}
                  className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-xs flex-shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#18202B] truncate">{currentUser.name}</p>
                  <p className="text-[11px] text-[#667085] truncate">{currentUser.email}</p>
                  {currentUser.mssv && (
                    <p className="text-[10px] text-[#B5121B] font-mono font-semibold">
                      MSSV: {currentUser.mssv}
                    </p>
                  )}
                </div>
              </div>

              {/* Quick Logout Button in Account Row */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-red-600 bg-white hover:bg-red-600 hover:text-white border border-red-200 transition-all shadow-xs flex-shrink-0 ml-2"
                title={t('navLogout')}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('navLogout')}</span>
              </button>
            </div>
          )}

          {/* Language Selection Setting */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E6E8ED]">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-white text-[#B5121B] shadow-2xs">
                <Languages className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#18202B]">{t('language')}</p>
                <p className="text-[11px] text-[#667085]">{t('selectLanguage')}</p>
              </div>
            </div>
            <LanguageToggle />
          </div>

          {/* Sound Notification Settings */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E6E8ED]">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-white text-[#B5121B] shadow-2xs">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#18202B]">{t('notificationSettings')}</p>
                <p className="text-[11px] text-[#667085]">{t('soundEffect')}</p>
              </div>
            </div>
            <input
              type="checkbox"
              defaultChecked
              className="w-4 h-4 accent-[#B5121B] rounded cursor-pointer"
            />
          </div>

          {/* Privacy & Online Status */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E6E8ED]">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-white text-[#B5121B] shadow-2xs">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#18202B]">{t('privacySettings')}</p>
                <p className="text-[11px] text-[#667085]">{t('showOnlineStatus')}</p>
              </div>
            </div>
            <input
              type="checkbox"
              defaultChecked
              className="w-4 h-4 accent-[#B5121B] rounded cursor-pointer"
            />
          </div>

          {/* About System */}
          <div className="p-4 rounded-2xl bg-[#FFF0F1]/70 border border-[#B5121B]/20 text-xs">
            <div className="flex items-center gap-3 mb-2">
              <HustOfficialLogo size="xs" />
              <div>
                <div className="flex items-center gap-1.5 text-[#B5121B] font-bold">
                  <span>HustMess v2.4</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#B5121B] text-white">HUST</span>
                </div>
                <p className="text-[10px] text-[#667085] font-medium">{t('universityName')}</p>
              </div>
            </div>
            <p className="text-[#667085] text-[11px] leading-relaxed">
              {language === 'vi'
                ? 'Hệ thống hỗ trợ WebRTC P2P Voice & Video Call, truyền tải tín hiệu thời gian thực qua Socket.IO, ghi âm giọng nói MediaRecorder và phòng họp nhóm phân tán.'
                : 'Enterprise-grade WebRTC P2P Voice & Video Call system, Socket.IO real-time signaling, MediaRecorder voice messages and decentralized group conferences.'}
            </p>
          </div>
        </div>

        {/* Modal Footer with Logout and Close buttons */}
        <div className="p-4 border-t border-[#E6E8ED] flex items-center justify-between bg-[#F7F8FA]/50">
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-red-600 hover:text-white bg-red-50 hover:bg-red-600 transition-all border border-red-200 shadow-2xs active:scale-95"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('navLogout')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#B5121B] text-white hover:bg-[#8F0D16] shadow-sm transition-all"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
};
