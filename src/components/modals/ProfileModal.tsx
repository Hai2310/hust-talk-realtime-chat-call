import React, { useState } from 'react';
import { User, UserStatus } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { HustOfficialLogo } from '../common/HustOfficialLogo';
import { X, User as UserIcon, Save, Sparkles, School } from 'lucide-react';

interface ProfileModalProps {
  currentUser: User | null;
  onUpdateProfile: (data: Partial<User>) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  currentUser,
  onUpdateProfile,
  onClose,
}) => {
  const { t, language } = useLanguage();
  const [name, setName] = useState(currentUser?.name || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [statusMessage, setStatusMessage] = useState(currentUser?.statusMessage || '');
  const [status, setStatus] = useState<UserStatus>(currentUser?.status || 'online');
  const [faculty, setFaculty] = useState(currentUser?.faculty || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({ name, bio, statusMessage, status, faculty });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 select-none animate-in fade-in zoom-in-95">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6E8ED] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-[#E6E8ED] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HustOfficialLogo size="xs" />
            <div>
              <h2 className="text-base font-bold text-[#18202B] leading-tight">
                {t('navProfile')}
              </h2>
              <p className="text-[10px] text-[#667085] font-medium">{t('universityName')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <img
              src={
                currentUser?.avatar ||
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
              }
              alt="Avatar"
              className="w-16 h-16 rounded-full object-cover border-2 border-[#B5121B]"
            />
            <div>
              <p className="text-xs font-semibold text-[#667085]">
                {currentUser?.email}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-xs font-mono font-bold text-[#B5121B] bg-[#FFF0F1] px-2 py-0.5 rounded-lg border border-[#B5121B]/30">
                  ID: {currentUser?.mssv || currentUser?.id}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {t('fullNameLabel')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {language === 'vi' ? 'Trạng thái hoạt động' : 'Activity Status'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['online', 'away', 'busy'] as UserStatus[]).map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => setStatus(st)}
                  className={`py-1.5 px-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                    status === st
                      ? 'bg-[#FFF0F1] border-[#B5121B] text-[#B5121B]'
                      : 'border-[#E6E8ED] text-[#667085] hover:bg-gray-50'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      st === 'online'
                        ? 'bg-[#16A34A]'
                        : st === 'away'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#D72638]'
                    }`}
                  />
                  <span className="capitalize">{t(st as any)}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {t('statusMessageLabel')}
            </label>
            <input
              type="text"
              value={statusMessage}
              onChange={(e) => setStatusMessage(e.target.value)}
              placeholder={language === 'vi' ? 'VD: Đang nghiên cứu tại thư viện...' : 'e.g. Studying at the library...'}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {t('facultyLabel')}
            </label>
            <input
              type="text"
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {t('bioLabel')}
            </label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[#667085] hover:bg-[#F1F3F6]"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#B5121B] text-white hover:bg-[#8F0D16] shadow-sm flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t('saveChanges')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
