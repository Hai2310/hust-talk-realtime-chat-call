import { useEffect, useMemo, useState } from 'react';
import { BellOff, Pin, Search, SquarePen, UsersRound, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useApp } from '../../state/store';
import { api } from '../../services/api';
import { conversationTitle, fold, matchesUser, partnerId, previewText, stamp } from '../../lib/format';
import { Avatar, cx, UserAvatar } from '../ui';
import type { Conversation, Message } from '../../types';

export function ConversationAvatar({ conv, size = 48 }: { conv: Conversation; size?: number }) {
  const { me, usersById } = useApp();
  if (conv.type === 'group') return <Avatar name={conv.name} src={conv.avatar} size={size} group />;
  return <UserAvatar user={usersById.get(partnerId(conv, me.id) || '')} size={size} presence />;
}

function Row({ conv, active, onClick }: { conv: Conversation; active: boolean; onClick: () => void }) {
  const { t, locale } = useLanguage();
  const { me, usersById, typing } = useApp();
  const last = conv.lastMessage;
  const isTyping = (typing[conv.id] || []).length > 0;
  const unread = conv.unreadCount > 0;

  let prefix = '';
  if (last && last.type !== 'system') {
    if (last.senderId === me.id) prefix = `${t('you')}: `;
    else if (conv.type === 'group') prefix = `${usersById.get(last.senderId)?.name.split(' ').at(-1)}: `;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active}
      className={cx('relative flex w-full items-center gap-3 px-4 py-2.5 text-left', active ? 'bg-red-tint' : 'hover:bg-wash')}
    >
      <ConversationAvatar conv={conv} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cx('truncate', unread ? 'font-bold' : 'font-semibold')}>{conversationTitle(conv, me.id, usersById)}</span>
          {conv.muted && <BellOff className="size-3.5 shrink-0 self-center text-muted" aria-label={t('mute')} />}
          <span className={cx('ml-auto shrink-0 text-xs tabular-nums', unread ? 'font-semibold text-red' : 'text-muted')}>
            {stamp(last?.createdAt || conv.updatedAt, locale)}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span className={cx('truncate text-[13px]', isTyping ? 'text-red' : unread ? 'font-semibold' : 'text-muted')}>
            {isTyping ? t('typingShort') : last ? prefix + previewText(last, t, usersById) : conv.description}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {conv.meeting && <span className="size-2 rounded-full bg-ok" title={t('meetingLive', { n: conv.meeting.participantIds.length })} />}
            {conv.pinned && <Pin className="size-3.5 rotate-45 text-muted" />}
            {unread && (
              <span className={cx('flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold', conv.muted ? 'bg-fill text-muted' : 'bg-red text-white')}>
                {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
              </span>
            )}
          </span>
        </span>
      </span>
    </button>
  );
}

export function ConversationList({ onNewChat, onNewGroup }: { onNewChat: () => void; onNewGroup: () => void }) {
  const { t, locale } = useLanguage();
  const { me, users, usersById, conversations, activeId, openConversation, openDirect } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [hits, setHits] = useState<Message[]>([]);
  const q = query.trim();

  // Message search runs on the server, a moment after typing stops
  useEffect(() => {
    setHits([]);
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api.search(q).then((r) => !cancelled && setHits(r.messages)).catch(console.warn);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  const sorted = useMemo(
    () => [...conversations].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)),
    [conversations]
  );

  const visible = sorted.filter((c) => {
    if (q) return fold(conversationTitle(c, me.id, usersById)).includes(fold(q));
    if (filter === 'unread') return c.unreadCount > 0;
    if (filter === 'groups') return c.type === 'group';
    return true;
  });

  const people = q ? users.filter((u) => u.id !== me.id && matchesUser(u, q)).slice(0, 8) : [];
  const heading = 'px-4 pt-4 pb-1 text-[13px] font-semibold text-muted';

  return (
    <section className="flex h-full w-full flex-col border-r border-line min-[900px]:w-84 min-[900px]:shrink-0">
      <header className="px-4 pt-3">
        <div className="flex items-center gap-1">
          <h1 className="page-title mr-auto">{t('navMessages')}</h1>
          <button type="button" className="icon-btn" onClick={onNewGroup} aria-label={t('newGroup')} title={t('newGroup')}>
            <UsersRound className="size-5" />
          </button>
          <button type="button" className="icon-btn !text-red" onClick={onNewChat} aria-label={t('newChat')} title={t('newChat')}>
            <SquarePen className="size-5" />
          </button>
        </div>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            className="field !h-10 !border-transparent !bg-fill !pr-9 !pl-9 text-sm focus:!border-red focus:!bg-white"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder={t('search')}
            aria-label={t('search')}
          />
          {query && (
            <button type="button" className="icon-btn !absolute top-0 right-0" onClick={() => setQuery('')} aria-label={t('close')}>
              <X className="size-4" />
            </button>
          )}
        </div>
        {!q && (
          <div className="mt-2 flex gap-1.5 pb-2">
            {(['all', 'unread', 'groups'] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cx('rounded-full px-3.5 py-1 text-[13px] font-medium', filter === key ? 'bg-red text-white' : 'text-muted hover:bg-fill')}
              >
                {t(key === 'all' ? 'filterAll' : key === 'unread' ? 'filterUnread' : 'filterGroups')}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {visible.map((c) => (
          <Row
            key={c.id}
            conv={c}
            active={c.id === activeId}
            onClick={() => {
              openConversation(c.id);
              setQuery('');
            }}
          />
        ))}

        {!q && visible.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-muted">{t(filter === 'unread' ? 'noUnread' : 'noConversations')}</p>
        )}

        {people.length > 0 && (
          <>
            <h2 className={heading}>{t('people')}</h2>
            {people.map((u) => (
              <button
                key={u.id}
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-wash"
                onClick={() => {
                  openDirect(u.id);
                  setQuery('');
                }}
              >
                <UserAvatar user={u} presence />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{u.name}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {[u.mssv, u.faculty].filter(Boolean).join(', ') || u.email}
                  </span>
                </span>
              </button>
            ))}
          </>
        )}

        {hits.length > 0 && (
          <>
            <h2 className={heading}>{t('messagesFound')}</h2>
            {hits.map((m) => {
              const conv = conversations.find((c) => c.id === m.conversationId);
              if (!conv) return null;
              return (
                <button key={m.id} type="button" className="block w-full px-4 py-2 text-left hover:bg-wash" onClick={() => openConversation(conv.id, m.id)}>
                  <span className="flex justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{conversationTitle(conv, me.id, usersById)}</span>
                    <span className="shrink-0 text-xs text-muted">{stamp(m.createdAt, locale)}</span>
                  </span>
                  <span className="block truncate text-[13px] text-muted">{previewText(m, t, usersById)}</span>
                </button>
              );
            })}
          </>
        )}

        {q && visible.length === 0 && people.length === 0 && hits.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-muted">{t('nothingFound')}</p>
        )}
      </div>
    </section>
  );
}
