import React, { useState } from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { Users, X, Check, Sparkles } from 'lucide-react';

interface NewGroupModalProps {
  users: User[];
  currentUser: User | null;
  onCreateGroup: (name: string, description: string, memberIds: string[]) => void;
  onClose: () => void;
}

export const NewGroupModal: React.FC<NewGroupModalProps> = ({
  users,
  currentUser,
  onCreateGroup,
  onClose,
}) => {
  const { t, language } = useLanguage();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const candidates = users.filter((u) => u.id !== currentUser?.id);

  const toggleUser = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateGroup(name.trim(), description.trim(), selectedIds);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 select-none animate-in fade-in zoom-in-95">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6E8ED] overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-[#E6E8ED] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#18202B]">
            {t('createGroup')}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex-1 overflow-y-auto p-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {language === 'vi' ? 'Tên nhóm học tập / đề tài *' : 'Group / Project Name *'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={language === 'vi' ? 'VD: Nhóm Đồ Án Kỹ Thuật Vi Điều Khiển' : 'e.g. Microcontroller Capstone Group'}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-1">
              {language === 'vi' ? 'Mô tả nhóm' : 'Group Description'}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={language === 'vi' ? 'Thảo luận, chia sẻ slide và họp nhóm WebRTC' : 'Discussions, slide sharing and WebRTC video meetings'}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#18202B] mb-2">
              {language === 'vi' ? `Chọn thành viên (${selectedIds.length} đã chọn)` : `Select members (${selectedIds.length} selected)`}
            </label>
            <div className="space-y-1 max-h-48 overflow-y-auto border border-[#E6E8ED] rounded-xl p-2 bg-[#F7F8FA]">
              {candidates.map((user) => {
                const isChecked = selectedIds.includes(user.id);
                return (
                  <div
                    key={user.id}
                    onClick={() => toggleUser(user.id)}
                    className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${
                      isChecked ? 'bg-white shadow-xs border border-[#B5121B]/30' : 'hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={user.avatar}
                        alt={user.name}
                        className="w-8 h-8 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-[#18202B]">
                          {user.name}
                        </p>
                        <p className="text-[10px] text-[#667085] truncate">
                          {user.mssv ? `MSSV: ${user.mssv}` : user.faculty}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                        isChecked
                          ? 'bg-[#B5121B] border-[#B5121B] text-white'
                          : 'border-[#cbd5e1] bg-white'
                      }`}
                    >
                      {isChecked && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </div>
                );
              })}
            </div>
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
              disabled={!name.trim()}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#B5121B] text-white hover:bg-[#8F0D16] shadow-sm disabled:opacity-50"
            >
              {t('createGroup')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
