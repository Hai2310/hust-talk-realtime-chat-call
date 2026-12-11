import React, { useState } from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { Search, X, MessageSquare, Hash } from 'lucide-react';

interface NewChatModalProps {
  users: User[];
  currentUser: User | null;
  onSelectUser: (user: User) => void;
  onClose: () => void;
}

export const NewChatModal: React.FC<NewChatModalProps> = ({
  users,
  currentUser,
  onSelectUser,
  onClose,
}) => {
  const { t, language } = useLanguage();
  const [query, setQuery] = useState('');

  const cleanQ = query.trim().toLowerCase();
  const candidates = users.filter(
    (u) =>
      u.id !== currentUser?.id &&
      (!cleanQ ||
        u.name.toLowerCase().includes(cleanQ) ||
        u.id.toLowerCase().includes(cleanQ) ||
        (u.mssv && u.mssv.toLowerCase().includes(cleanQ)) ||
        u.email.toLowerCase().includes(cleanQ))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 select-none animate-in fade-in zoom-in-95">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6E8ED] overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-[#E6E8ED] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#18202B]">
              {t('newChat')}
            </h2>
            <p className="text-[11px] text-[#667085]">
              {language === 'vi' ? 'Tìm bạn bè theo Tên hoặc ID / MSSV' : 'Find friends by Name or User ID'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="p-4 pb-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={language === 'vi' ? 'Tìm theo Tên hoặc ID (MSSV)...' : 'Search by Name or ID...'}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#18202B] p-0.5 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* User list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
          {candidates.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#667085]">
              {language === 'vi' ? `Không tìm thấy ai với từ khóa "${query}"` : `No users found for "${query}"`}
            </div>
          ) : (
            candidates.map((user) => {
              const displayId = user.mssv || user.id;
              return (
                <button
                  key={user.id}
                  onClick={() => {
                    onSelectUser(user);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left hover:bg-[#FFF0F1] hover:border-[#B5121B]/30 border border-transparent transition-all group cursor-pointer"
                >
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="w-10 h-10 rounded-full object-cover border border-[#E6E8ED] flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-[#18202B] group-hover:text-[#B5121B] truncate">
                        {user.name}
                      </p>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 bg-[#F1F3F6] group-hover:bg-white text-[#667085] rounded border border-[#E6E8ED] flex items-center gap-0.5">
                        <Hash className="w-2.5 h-2.5" />
                        <span>{displayId}</span>
                      </span>
                    </div>
                    <p className="text-[10px] text-[#667085] truncate mt-0.5">
                      {user.faculty || user.email}
                    </p>
                  </div>
                  <MessageSquare className="w-4 h-4 text-[#667085] group-hover:text-[#B5121B] flex-shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
