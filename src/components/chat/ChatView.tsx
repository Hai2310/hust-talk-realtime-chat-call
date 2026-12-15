import { useRef, useState } from 'react';
import { ArrowLeft, Info, Phone, Search, Video, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useApp } from '../../state/store';
import { useCalls } from '../../state/calls';
import { conversationTitle, fold, partnerId, stamp } from '../../lib/format';
import { ConversationAvatar } from './ConversationList';
import { MessageList } from './MessageList';
import { Composer, type ComposerHandle } from './Composer';
import { InfoPanel } from './InfoPanel';
import { ForwardModal } from '../modals';
import type { Conversation, Message } from '../../types';

export function ChatView({ conv, infoOpen, setInfoOpen }: { conv: Conversation; infoOpen: boolean; setInfoOpen: (v: boolean) => void }) {
  const { t, locale } = useLanguage();
  const { me, usersById, messages, setActiveId, setFocusMessageId } = useApp();
  const { startCall, joinMeeting, call } = useCalls();
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const composer = useRef<ComposerHandle>(null);

  const list = messages[conv.id] || [];
  const title = conversationTitle(conv, me.id, usersById);
  const partner = conv.type === 'direct' ? usersById.get(partnerId(conv, me.id) || '') : undefined;
  const subtitle = !partner
    ? t('membersCount', { n: conv.members.length })
    : partner.status !== 'offline'
      ? t(partner.status)
      : partner.lastSeen
        ? t('lastSeen', { time: stamp(partner.lastSeen, locale) })
        : t('offline');

  const ring = (kind: 'audio' | 'video') => partner && startCall(conv.id, partner.id, kind);

  const results = query && query.trim()
    ? list.filter((m) => !m.deletedAt && fold(`${m.content} ${m.attachments?.map((a) => a.name).join(' ') || ''}`).includes(fold(query.trim()))).reverse()
    : [];

  return (
    <div className="flex min-w-0 flex-1">
      <section
        className="relative flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          composer.current?.addFiles(e.dataTransfer.files);
        }}
      >
        <header className="flex h-16 shrink-0 items-center gap-1 border-b border-line px-2 sm:px-4">
          <button type="button" className="icon-btn min-[900px]:!hidden" onClick={() => setActiveId(null)} aria-label={t('back')}>
            <ArrowLeft className="size-5" />
          </button>
          <button type="button" onClick={() => setInfoOpen(!infoOpen)} className="mr-auto flex min-w-0 items-center gap-3 text-left">
            <ConversationAvatar conv={conv} size={40} />
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold">{title}</span>
              <span className="block truncate text-[13px] text-muted">{subtitle}</span>
            </span>
          </button>
          {partner ? (
            <>
              <button type="button" className="icon-btn !text-red" onClick={() => ring('audio')} aria-label={t('callAudio')} title={t('callAudio')}>
                <Phone className="size-5" />
              </button>
              <button type="button" className="icon-btn !text-red" onClick={() => ring('video')} aria-label={t('callVideo')} title={t('callVideo')}>
                <Video className="size-5.5" />
              </button>
            </>
          ) : (
            <button type="button" className="icon-btn !text-red" onClick={() => joinMeeting(conv.id)} aria-label={t('startMeeting')} title={t('startMeeting')}>
              <Video className="size-5.5" />
            </button>
          )}
          <button type="button" className="icon-btn max-sm:!hidden" aria-pressed={query !== null} onClick={() => setQuery(query === null ? '' : null)} aria-label={t('searchInChat')} title={t('searchInChat')}>
            <Search className="size-5" />
          </button>
          <button type="button" className="icon-btn" aria-pressed={infoOpen} onClick={() => setInfoOpen(!infoOpen)} aria-label={t('info')} title={t('info')}>
            <Info className="size-5" />
          </button>
        </header>

        {conv.meeting && call?.conversationId !== conv.id && (
          <div className="flex items-center gap-3 bg-red-tint px-4 py-2">
            <span className="typing-dot size-2.5 shrink-0 rounded-full bg-red" />
            <p className="mr-auto min-w-0 truncate text-sm font-medium">
              {t('meetingLive', { n: conv.meeting.participantIds.length })}
            </p>
            <button type="button" className="btn btn-primary !h-8" onClick={() => joinMeeting(conv.id)}>
              {t('join')}
            </button>
          </div>
        )}

        {query !== null && (
          <div className="border-b border-line px-4 py-2">
            <div className="flex gap-2">
              <input autoFocus className="field !h-9 text-sm" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQuery(null)} placeholder={t('searchInChat')} aria-label={t('searchInChat')} />
              <button type="button" className="icon-btn !size-9" onClick={() => setQuery(null)} aria-label={t('close')}>
                <X className="size-4" />
              </button>
            </div>
            {query.trim() && (
              <ul className="mt-1 max-h-48 overflow-y-auto">
                {results.length === 0 && <li className="py-2 text-[13px] text-muted">{t('nothingFound')}</li>}
                {results.map((m) => (
                  <li key={m.id}>
                    <button type="button" className="flex w-full gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-wash" onClick={() => setFocusMessageId(m.id)}>
                      <span className="shrink-0 font-semibold">{usersById.get(m.senderId)?.name}</span>
                      <span className="min-w-0 flex-1 truncate">{m.content || m.attachments?.[0]?.name}</span>
                      <span className="shrink-0 text-muted">{stamp(m.createdAt, locale)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <MessageList
          conv={conv}
          messages={list}
          onReply={(m) => {
            setEditing(null);
            setReplyTo(m);
          }}
          onEdit={(m) => {
            setReplyTo(null);
            setEditing(m);
          }}
          onForward={setForwarding}
          onCallBack={ring}
        />

        <Composer
          ref={composer}
          conv={conv}
          replyTo={replyTo}
          editing={editing}
          onClear={() => {
            setReplyTo(null);
            setEditing(null);
          }}
        />

        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-red bg-red-tint/90 font-semibold text-red">
            {t('dropFiles')}
          </div>
        )}
      </section>

      {infoOpen && <InfoPanel conv={conv} messages={list} onClose={() => setInfoOpen(false)} />}
      {forwarding && <ForwardModal message={forwarding} onClose={() => setForwarding(null)} />}
    </div>
  );
}
