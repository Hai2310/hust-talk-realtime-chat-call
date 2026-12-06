import React from 'react';
import { User } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { HustLogo } from '../common/HustLogo';
import {
  MessageSquare,
  Users,
  GraduationCap,
  PhoneCall,
  Bell,
  Settings,
  Languages,
  LogOut,
  Sparkles,
} from 'lucide-react';

export type NavTab = 'messages' | 'contacts' | 'groups' | 'calls' | 'notifications';

interface LeftNavRailProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  currentUser: User | null;
  unreadCount?: number;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export const LeftNavRail: React.FC<LeftNavRailProps> = ({
  activeTab,
  onTabChange,
  currentUser,
  unreadCount = 0,
  onOpenProfile,
  onOpenSettings,
  onLogout,
}) => {
  const { language, setLanguage, t } = useLanguage();

  const navItems = [
    { id: 'messages' as NavTab, icon: MessageSquare, label: t('navMessages'), badge: unreadCount },
    { id: 'contacts' as NavTab, icon: Users, label: t('navContacts') },
    { id: 'groups' as NavTab, icon: GraduationCap, label: t('navGroups') },
    { id: 'calls' as NavTab, icon: PhoneCall, label: t('navCalls') },
    { id: 'notifications' as NavTab, icon: Bell, label: t('navNotifications') },
  ];

  return (
    <aside className="w-18 md:w-20 bg-white border-r border-[#E6E8ED] flex flex-col items-center py-4 justify-between z-30 select-none flex-shrink-0">
      {/* Top: HUST Brand Emblem */}
      <div className="flex flex-col items-center gap-6">
        <div
          className="cursor-pointer p-1.5 rounded-2xl hover:bg-[#FFF0F1] transition-all group flex flex-col items-center"
          onClick={() => onTabChange('messages')}
          title="Đại học Bách khoa Hà Nội — HustMess"
        >
          <HustLogo size="sm" showText={false} />
        </div>

        {/* Primary Navigation Icons */}
        <nav className="flex flex-col items-center gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                title={item.label}
                className={`relative group w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
                  isActive
                    ? 'bg-[#B5121B] text-white shadow-md shadow-[#B5121B]/30'
                    : 'text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]'
                }`}
              >
                <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />

                {/* Badge if any */}
                {Boolean(item.badge && item.badge > 0) && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#D72638] text-white text-[11px] font-bold flex items-center justify-center border-2 border-white shadow-xs">
                    {item.badge}
                  </span>
                )}

                {/* Tooltip on hover */}
                <span className="absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-[#18202B] text-white text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Actions: Language Switcher, Settings, User Avatar */}
      <div className="flex flex-col items-center gap-3">
        {/* Language Quick Toggle */}
        <button
          onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          title={language === 'vi' ? 'Switch to English' : 'Đổi sang Tiếng Việt'}
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] transition-all border border-transparent hover:border-[#E6E8ED]"
        >
          <span className="text-base">{language === 'vi' ? '🇻🇳' : '🇬🇧'}</span>
        </button>

        {/* Settings button */}
        <button
          onClick={onOpenSettings}
          title={t('navSettings')}
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] transition-all"
        >
          <Settings className="w-5 h-5" />
        </button>

        {/* User Avatar with Profile modal trigger */}
        <div className="relative group pt-2 border-t border-[#E6E8ED] w-full flex justify-center">
          <button
            onClick={onOpenProfile}
            title={currentUser ? `${currentUser.name} (${t('navProfile')})` : t('navProfile')}
            className="relative focus:outline-none group-hover:scale-105 transition-transform"
          >
            <img
              src={
                currentUser?.avatar ||
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
              }
              alt={currentUser?.name || 'User'}
              className="w-10 h-10 rounded-full object-cover border-2 border-[#B5121B]/20"
            />
            {/* Online status dot */}
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                currentUser?.status === 'online'
                  ? 'bg-[#16A34A]'
                  : currentUser?.status === 'away'
                  ? 'bg-[#F59E0B]'
                  : currentUser?.status === 'busy'
                  ? 'bg-[#D72638]'
                  : 'bg-gray-400'
              }`}
            />
          </button>
        </div>
      </div>
    </aside>
  );
};
