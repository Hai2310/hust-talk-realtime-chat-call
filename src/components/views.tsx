// The non-chat pages: people, call history and alerts.
import { useEffect, useState } from 'react';
import { AtSign, MessageCircle, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, SmilePlus, Users, Video } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { useApp } from '../state/store';
import { useCalls } from '../state/calls';
import { api } from '../services/api';
import { callLabel, conversationTitle, dayLabel, duration, matchesUser, notificationText, partnerId, time } from '../lib/format';
import { cx, Empty, UserAvatar } from './ui';
import { ConversationAvatar } from './chat/ConversationList';
import type { CallKind, CallRecord } from '../types';

export function Page({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex h-full min-w-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-line">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h1 className="page-title">{title}</h1>
          {actions}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto h-full max-w-3xl">{children}</div>
      </div>
    </section>
  );
}

function useRing() {
  const { openDirect } = useApp();
  const { startCall } = useCalls();
  return async (userId: string, kind: CallKind) => {
    const conv = await openDirect(userId);
    if (conv) startCall(conv.id, userId, kind);
  };
}

export function ContactsView() {
  const { t } = useLanguage();
  const { me, users, openDirect } = useApp();
  const ring = useRing();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<'all' | 'student' | 'lecturer'>('all');

  const list = users
    .filter((u) => u.id !== me.id && (role === 'all' || u.role === role) && matchesUser(u, query))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  return (
    <Page
      title={t('navContacts')}
      actions={
        <div className="seg">
          {(['all', 'student', 'lecturer'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}>
              {t(r === 'all' ? 'filterAll' : r === 'student' ? 'students' : 'lecturers')}
            </button>
          ))}
        </div>
      }
    >
      <div className="px-4 py-3">
        <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchContacts')} aria-label={t('searchContacts')} />
      </div>
      {list.length === 0 && <p className="py-10 text-center text-sm text-muted">{t('nothingFound')}</p>}
      <ul className="divide-y divide-line px-4">
        {list.map((u) => (
          <li key={u.id} className="flex items-center gap-3 py-3">
            <UserAvatar user={u} size={48} presence />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {u.name}
                {u.role === 'lecturer' && <span className="ml-2 rounded-md bg-red-tint px-1.5 py-0.5 text-xs font-medium text-red">{t('lecturers')}</span>}
              </p>
              <p className="truncate text-[13px] text-muted">{[u.mssv, u.faculty].filter(Boolean).join(', ') || u.email}</p>
              {u.statusMessage && <p className="truncate text-[13px]">{u.statusMessage}</p>}
            </div>
            <button type="button" className="icon-btn" onClick={() => openDirect(u.id)} aria-label={t('message')} title={t('message')}>
              <MessageCircle className="size-5" />
            </button>
            <button type="button" className="icon-btn !text-red" onClick={() => ring(u.id, 'audio')} aria-label={t('callAudio')} title={t('callAudio')}>
              <Phone className="size-5" />
            </button>
            <button type="button" className="icon-btn !text-red" onClick={() => ring(u.id, 'video')} aria-label={t('callVideo')} title={t('callVideo')}>
              <Video className="size-5" />
            </button>
          </li>
        ))}
      </ul>
    </Page>
  );
}

export function CallsView() {
  const { t, locale } = useLanguage();
  const { me, calls, conversations, usersById, openConversation } = useApp();
  const { startCall, joinMeeting } = useCalls();
  const ring = useRing();
  const [missedOnly, setMissedOnly] = useState(false);

  const missed = (c: CallRecord) => !c.group && c.callerId !== me.id && (c.status === 'missed' || c.status === 'cancelled');
  const list = calls.filter((c) => !missedOnly || missed(c));

  return (
    <Page
      title={t('navCalls')}
      actions={
        <div className="seg">
          <button type="button" aria-pressed={!missedOnly} onClick={() => setMissedOnly(false)}>{t('filterAll')}</button>
          <button type="button" aria-pressed={missedOnly} onClick={() => setMissedOnly(true)}>{t('filterMissed')}</button>
        </div>
      }
    >
      {list.length === 0 ? (
        <Empty title={t('noCalls')} />
      ) : (
        <ul className="divide-y divide-line px-4">
          {list.map((c) => {
            const conv = conversations.find((x) => x.id === c.conversationId);
            const mine = c.callerId === me.id;
            const other = usersById.get(c.participantIds.find((id) => id !== me.id) || '');
            const Icon = c.group ? Users : missed(c) ? PhoneMissed : mine ? PhoneOutgoing : PhoneIncoming;
            const name = c.group ? (conv ? conversationTitle(conv, me.id, usersById) : t('log_meeting')) : other?.name;
            return (
              <li key={c.id} className="flex items-center gap-3 py-3">
                {c.group && conv ? <ConversationAvatar conv={conv} /> : <UserAvatar user={other} size={48} />}
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => conv && openConversation(conv.id)}>
                  <span className={cx('block truncate font-semibold', missed(c) && 'text-red')}>{name}</span>
                  <span className="flex items-center gap-1.5 text-[13px] text-muted">
                    <Icon className={cx('size-3.5 shrink-0', missed(c) && 'text-red')} />
                    <span className="truncate">
                      {callLabel(c, mine, t)}, {dayLabel(c.createdAt, locale, t)} {time(c.createdAt, locale)}
                      {c.duration > 0 && `, ${duration(c.duration)}`}
                    </span>
                  </span>
                </button>
                {c.group ? (
                  conv && (
                    <button type="button" className="icon-btn !text-red" onClick={() => joinMeeting(conv.id)} aria-label={t('startMeeting')} title={t('startMeeting')}>
                      <Video className="size-5" />
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    className="icon-btn !text-red"
                    onClick={() => {
                      const partner = conv && partnerId(conv, me.id);
                      if (conv && partner) startCall(conv.id, partner, c.kind);
                      else if (other) ring(other.id, c.kind);
                    }}
                    aria-label={t('callAgain')}
                    title={t('callAgain')}
                  >
                    {c.kind === 'video' ? <Video className="size-5" /> : <Phone className="size-5" />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

const ALERT_ICON = { missed_call: PhoneMissed, added_to_group: Users, reaction: SmilePlus, mention: AtSign, meeting: Video };

export function NotificationsView() {
  const { t, locale } = useLanguage();
  const { me, notifications, setNotifications, conversations, usersById, openConversation } = useApp();
  // Remember which ones were new when the page was opened
  const [fresh] = useState(() => new Set(notifications.filter((n) => !n.read).map((n) => n.id)));
  const unread = notifications.some((n) => !n.read);

  useEffect(() => {
    if (!unread) return;
    api.readNotifications().then(() => setNotifications((list) => list.map((n) => ({ ...n, read: true }))), console.warn);
  }, [unread]);

  return (
    <Page title={t('navNotifications')}>
      {notifications.length === 0 ? (
        <Empty title={t('noNotifications')} />
      ) : (
        <ul>
          {notifications.map((n) => {
            const conv = conversations.find((c) => c.id === n.conversationId);
            const Icon = ALERT_ICON[n.type];
            return (
              <li key={n.id}>
                <button
                  type="button"
                  disabled={!conv}
                  onClick={() => conv && openConversation(conv.id)}
                  className={cx('flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-wash', fresh.has(n.id) && 'bg-red-tint')}
                >
                  <span className="relative">
                    <UserAvatar user={usersById.get(n.actorId)} size={44} />
                    <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-red text-white ring-2 ring-white">
                      <Icon className="size-3" />
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm">
                      {notificationText(n, usersById.get(n.actorId)?.name || '', conv ? conversationTitle(conv, me.id, usersById) : '', t)}
                    </span>
                    <span className="block text-xs text-muted">
                      {dayLabel(n.createdAt, locale, t)} {time(n.createdAt, locale)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
