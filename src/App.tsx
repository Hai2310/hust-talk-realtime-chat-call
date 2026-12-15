import { useCallback, useEffect, useState } from 'react';
import { Bell, Loader2, MessageCircle, Phone, Settings, Users } from 'lucide-react';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { StoreProvider, useApp, type Tab } from './state/store';
import { CallProvider } from './state/calls';
import { api, ApiError, session } from './services/api';
import { AuthPage } from './components/AuthPage';
import { ConversationList } from './components/chat/ConversationList';
import { ChatView } from './components/chat/ChatView';
import { CallScreen, IncomingCall } from './components/calls/CallScreen';
import { CallsView, ContactsView, NotificationsView } from './components/views';
import { SettingsView } from './components/Settings';
import { NewChatModal, NewGroupModal } from './components/modals';
import { cx, Empty, Logo, UserAvatar } from './components/ui';
import type { Bootstrap } from './types';

const NAV: { id: Tab; icon: typeof Bell; label: 'navMessages' | 'navContacts' | 'navCalls' | 'navNotifications' | 'navSettings' }[] = [
  { id: 'messages', icon: MessageCircle, label: 'navMessages' },
  { id: 'contacts', icon: Users, label: 'navContacts' },
  { id: 'calls', icon: Phone, label: 'navCalls' },
  { id: 'notifications', icon: Bell, label: 'navNotifications' },
  { id: 'settings', icon: Settings, label: 'navSettings' },
];

function NavBar({ hiddenOnMobile }: { hiddenOnMobile: boolean }) {
  const { t } = useLanguage();
  const { me, tab, setTab, unreadMessages, unreadNotifications } = useApp();
  const badges: Partial<Record<Tab, number>> = { messages: unreadMessages, notifications: unreadNotifications };

  return (
    <nav
      className={cx(
        'order-last flex shrink-0 justify-around bg-red px-1 pb-[env(safe-area-inset-bottom)] text-white min-[900px]:order-first min-[900px]:w-19 min-[900px]:flex-col min-[900px]:items-center min-[900px]:justify-start min-[900px]:gap-1 min-[900px]:py-3',
        hiddenOnMobile && 'max-[899px]:hidden'
      )}
    >
      <Logo className="mb-4 hidden h-14 min-[900px]:block" />
      {NAV.map(({ id, icon: Icon, label }) => {
        const current = tab === id;
        const count = badges[id] || 0;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={current ? 'page' : undefined}
            className={cx(
              'relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-xs font-medium whitespace-nowrap focus-visible:!outline-white min-[900px]:w-16 min-[900px]:flex-none',
              current ? 'text-white' : 'text-white/85 hover:text-white',
              id === 'settings' && 'min-[900px]:mt-auto'
            )}
          >
            <span className={cx('relative flex h-8 w-12 items-center justify-center rounded-[10px]', current && 'bg-white text-red')}>
              {id === 'settings' ? <UserAvatar user={me} size={26} /> : <Icon className="size-5" />}
              {count > 0 && (
                <span className="absolute -top-1 right-0 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-gold px-1 text-xs font-bold text-ink">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </span>
            {t(label)}
          </button>
        );
      })}
    </nav>
  );
}

function Shell() {
  const { t } = useLanguage();
  const { tab, active, connected, toast } = useApp();
  const [modal, setModal] = useState<'chat' | 'group' | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {!connected && (
        <p role="status" className="bg-ink py-1 text-center text-[13px] text-white">
          {t('reconnecting')}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col min-[900px]:flex-row">
        <NavBar hiddenOnMobile={tab === 'messages' && !!active} />
        <main className="flex min-h-0 min-w-0 flex-1">
          {tab === 'messages' && (
            <>
              <div className={cx('min-w-0 max-[899px]:flex-1', active && 'max-[899px]:hidden')}>
                <ConversationList onNewChat={() => setModal('chat')} onNewGroup={() => setModal('group')} />
              </div>
              {active ? (
                <ChatView key={active.id} conv={active} infoOpen={infoOpen} setInfoOpen={setInfoOpen} />
              ) : (
                <div className="flex-1 max-[899px]:hidden">
                  <Empty title={t('pickConversation')}>
                    {t('pickConversationSub')}
                    <br />
                    <button type="button" className="btn btn-primary mt-4" onClick={() => setModal('chat')}>
                      {t('newChat')}
                    </button>
                  </Empty>
                </div>
              )}
            </>
          )}
          {tab === 'contacts' && <ContactsView />}
          {tab === 'calls' && <CallsView />}
          {tab === 'notifications' && <NotificationsView />}
          {tab === 'settings' && <SettingsView />}
        </main>
      </div>

      {modal === 'chat' && <NewChatModal onClose={() => setModal(null)} />}
      {modal === 'group' && <NewGroupModal onClose={() => setModal(null)} />}
      <CallScreen />
      <IncomingCall />
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-70 flex justify-center px-3">
        {toast && <p className="rise rounded-full bg-ink px-4 py-2 text-sm text-white shadow-pop">{toast}</p>}
      </div>
    </div>
  );
}

function Root() {
  const { t } = useLanguage();
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(!!session.token);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setOffline(false);
    try {
      setData(await api.bootstrap());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) session.clear();
      else setOffline(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (session.token) load();
  }, [load]);

  const signedOut = useCallback(() => setData(null), []);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-red text-white">
        <Loader2 className="size-8 animate-spin" aria-label={t('connecting')} />
      </div>
    );
  }
  if (offline) {
    return (
      <Empty title={t('err_network')}>
        <button type="button" className="btn btn-primary mt-3" onClick={load}>
          {t('retry')}
        </button>
      </Empty>
    );
  }
  if (!data) return <AuthPage onSignedIn={load} />;
  return (
    <StoreProvider key={data.me.id} initial={data} onSignedOut={signedOut}>
      <CallProvider>
        <Shell />
      </CallProvider>
    </StoreProvider>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Root />
    </LanguageProvider>
  );
}
