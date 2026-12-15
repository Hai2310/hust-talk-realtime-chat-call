import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown, Copy, Download, FileText, Forward, MoreHorizontal, Pencil, Phone, PhoneMissed, Pin, PinOff, Reply, SmilePlus, Undo2, Users, Video,
} from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useApp } from '../../state/store';
import { api } from '../../services/api';
import { callLabel, dayLabel, duration, fileSize, systemText, time } from '../../lib/format';
import { cx, Modal, UserAvatar } from '../ui';
import { isDelivered } from '../../../shared/receipts';
import { VoiceMessage } from './VoiceMessage';
import type { Conversation, Message } from '../../types';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const GROUP_GAP_MS = 5 * 60_000;

interface Props {
  conv: Conversation;
  messages: Message[];
  onReply: (m: Message) => void;
  onEdit: (m: Message) => void;
  onForward: (m: Message) => void;
  onCallBack: (kind: 'audio' | 'video') => void;
}

function RichText({ text, mine }: { text: string; mine: boolean }) {
  return (
    <p className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
      {text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
        i % 2 ? (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className={cx('underline', !mine && 'text-red')}>
            {part}
          </a>
        ) : (
          part
        )
      )}
    </p>
  );
}

function Attachments({ message, mine, onImage }: { message: Message; mine: boolean; onImage: (url: string) => void }) {
  const { t } = useLanguage();
  const list = message.attachments || [];
  if (message.type === 'audio') return <VoiceMessage url={list[0].url} length={list[0].duration} mine={mine} />;
  const images = list.filter((a) => a.type === 'image');
  return (
    <div className="flex flex-col gap-1">
      {images.length > 0 && (
        <div className={cx('grid gap-1', images.length > 1 && 'grid-cols-2')}>
          {images.map((a) => (
            <button key={a.id} type="button" onClick={() => onImage(a.url)} className="overflow-hidden rounded-2xl bg-fill">
              <img src={a.url} alt={a.name} className={cx('object-cover', images.length > 1 ? 'aspect-square w-36' : 'max-h-72 max-w-full')} />
            </button>
          ))}
        </div>
      )}
      {list
        .filter((a) => a.type !== 'image')
        .map((a) =>
          a.type === 'video' ? (
            <video key={a.id} src={a.url} controls preload="metadata" className="max-h-72 max-w-full rounded-2xl bg-black" />
          ) : a.type === 'audio' ? (
            <audio key={a.id} src={a.url} controls className="max-w-full" />
          ) : (
            <a key={a.id} href={a.url} download={a.name} className="flex w-72 max-w-full items-center gap-3 rounded-2xl border border-line bg-white p-3 text-ink hover:bg-wash">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-red-tint text-red">
                <FileText className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{a.name}</span>
                <span className="block text-xs text-muted">{fileSize(a.size)}</span>
              </span>
              <Download className="size-4 shrink-0 text-muted" aria-label={t('download')} />
            </a>
          )
        )}
    </div>
  );
}

function Actions({ message, mine, onReply, onEdit, onForward, onRecall }: {
  message: Message;
  mine: boolean;
  onReply: () => void;
  onEdit: () => void;
  onForward: () => void;
  onRecall: () => void;
}) {
  const { t } = useLanguage();
  const { notice, fail } = useApp();
  const [open, setOpen] = useState<null | 'react' | 'more'>(null);
  const [above, setAbove] = useState(true);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const toggle = (which: 'react' | 'more') => {
    // Open downwards when the row sits near the top of the list
    setAbove((root.current?.getBoundingClientRect().top || 999) > 340);
    setOpen(open === which ? null : which);
  };
  const pick = (fn: () => void) => () => {
    setOpen(null);
    fn();
  };
  const place = cx('absolute', above ? 'bottom-full mb-1' : 'top-full mt-1', mine ? 'right-0' : 'left-0');
  const small = 'icon-btn !size-8';

  return (
    <div
      ref={root}
      className={cx(
        'relative flex shrink-0 self-center transition-opacity group-hover:opacity-100 focus-within:opacity-100',
        open ? 'opacity-100' : 'opacity-0 pointer-coarse:opacity-100',
        mine && 'flex-row-reverse'
      )}
    >
      <button type="button" className={cx(small, 'pointer-coarse:!hidden')} onClick={() => toggle('react')} aria-label={t('react')} title={t('react')}>
        <SmilePlus className="size-4" />
      </button>
      <button type="button" className={cx(small, 'pointer-coarse:!hidden')} onClick={onReply} aria-label={t('reply')} title={t('reply')}>
        <Reply className="size-4" />
      </button>
      <button type="button" className={small} onClick={() => toggle('more')} aria-label={t('more')} title={t('more')} aria-expanded={open === 'more'}>
        <MoreHorizontal className="size-4" />
      </button>

      {open && (
        <div className={cx('menu', place)}>
          <div className={cx('flex', open === 'more' && 'mb-1 border-b border-line pb-1 pointer-fine:hidden')}>
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="size-9 rounded-lg text-xl hover:bg-wash"
                onClick={pick(() => api.react(message.id, emoji).catch(fail))}
              >
                {emoji}
              </button>
            ))}
          </div>
          {open === 'more' && (
            <>
              <button type="button" className="menu-item" onClick={pick(onReply)}>
                <Reply className="size-4" /> {t('reply')}
              </button>
              {message.content && (
                <button type="button" className="menu-item" onClick={pick(() => navigator.clipboard.writeText(message.content).then(() => notice(t('copied')), fail))}>
                  <Copy className="size-4" /> {t('copy')}
                </button>
              )}
              <button type="button" className="menu-item" onClick={pick(onForward)}>
                <Forward className="size-4" /> {t('forward')}
              </button>
              <button type="button" className="menu-item" onClick={pick(() => api.pinMessage(message.id).catch(fail))}>
                {message.isPinned ? <PinOff className="size-4" /> : <Pin className="size-4" />} {message.isPinned ? t('unpin') : t('pin')}
              </button>
              {mine && message.type === 'text' && (
                <button type="button" className="menu-item" onClick={pick(onEdit)}>
                  <Pencil className="size-4" /> {t('edit')}
                </button>
              )}
              {mine && (
                <button type="button" className="menu-item text-red" onClick={pick(onRecall)}>
                  <Undo2 className="size-4" /> {t('recall')}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function MessageList({ conv, messages, onReply, onEdit, onForward, onCallBack }: Props) {
  const { t, locale } = useLanguage();
  const { me, usersById, typing, retry, fail, focusMessageId, setFocusMessageId, hasMore, loadOlder } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [recalling, setRecalling] = useState<Message | null>(null);

  const toBottom = () => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  };

  const onScroll = () => {
    const el = box.current!;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    pinnedToBottom.current = distance < 80;
    setShowJump(distance > 300);
  };

  // Stay at the bottom while images load or messages arrive, unless scrolled up
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => pinnedToBottom.current && toBottom());
    observer.observe(content.current!);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const lastMine = messages.at(-1)?.senderId === me.id;
  useLayoutEffect(() => {
    if (pinnedToBottom.current || lastMine) toBottom();
  }, [messages.length]);

  const jumpTo = (id: string) => {
    const el = box.current?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`);
    if (!el) return;
    pinnedToBottom.current = false;
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  };

  useEffect(() => {
    if (focusMessageId && messages.some((m) => m.id === focusMessageId)) {
      jumpTo(focusMessageId);
      setFocusMessageId(null);
    }
  }, [focusMessageId, messages]);

  const pinned = messages.filter((m) => m.isPinned).at(-1);
  const typers = (typing[conv.id] || []).map((id) => usersById.get(id)?.name).filter(Boolean);

  // "Seen" goes under my newest message only
  const lastOwn = [...messages].reverse().find((m) => m.senderId === me.id && m.type !== 'system' && m.type !== 'call');
  const readers = lastOwn
    ? conv.members.filter((m) => m.userId !== me.id && m.lastReadAt && m.lastReadAt >= lastOwn.createdAt)
    : [];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {pinned && (
        <button type="button" onClick={() => jumpTo(pinned.id)} className="flex items-center gap-3 border-b border-line px-4 py-2 text-left hover:bg-wash">
          <Pin className="size-4 shrink-0 rotate-45 fill-gold text-[#b98900]" />
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-red">{t('pinnedMessage')}</span>
            <span className="block truncate text-[13px]">{pinned.content || pinned.attachments?.[0]?.name}</span>
          </span>
        </button>
      )}

      <div ref={box} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        <div ref={content} className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-end px-3 py-4 sm:px-5">
          {messages.length === 0 && <p className="m-auto text-sm text-muted">{t('firstMessage')}</p>}
          {hasMore[conv.id] && (
            <button type="button" className="btn btn-outline mx-auto mb-4 !h-8 !px-3" onClick={() => loadOlder(conv.id)}>
              {t('loadOlder')}
            </button>
          )}

          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const next = messages[i + 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const joins = (a?: Message, b?: Message) =>
              !!a && !!b && a.senderId === b.senderId && a.type !== 'system' && a.type !== 'call' && b.type !== 'system' && b.type !== 'call' &&
              Date.parse(b.createdAt) - Date.parse(a.createdAt) < GROUP_GAP_MS;
            const first = newDay || !joins(prev, m);
            const last = !joins(m, next);
            const mine = m.senderId === me.id;
            const sender = usersById.get(m.senderId);
            const day = newDay && <p className="my-4 text-center text-xs font-medium text-muted">{dayLabel(m.createdAt, locale, t)}</p>;

            if (m.type === 'system') {
              return (
                <React.Fragment key={m.id}>
                  {day}
                  <p className="my-2 text-center text-[13px] text-muted">{systemText(m, usersById, t)}</p>
                </React.Fragment>
              );
            }

            const missed = m.call && m.call.status !== 'completed';
            const reactions = m.reactions || [];
            const mediaOnly = !m.content && !m.deletedAt && (m.type === 'image' || m.type === 'file') && !m.replyTo;

            return (
              <React.Fragment key={m.clientId || m.id}>
                {day}
                <div data-mid={m.id} className={cx('group flex items-end gap-2 rounded-xl', first ? 'mt-3' : 'mt-0.5', mine && 'flex-row-reverse')}>
                  {!mine && <span className="w-8 shrink-0">{last && <UserAvatar user={sender} size={32} />}</span>}

                  <div className={cx('flex max-w-[78%] min-w-0 flex-col sm:max-w-[68%]', mine ? 'items-end' : 'items-start')}>
                    {!mine && first && conv.type === 'group' && <span className="mb-0.5 ml-3 text-xs font-medium text-muted">{sender?.name}</span>}
                    {m.forwarded && !m.deletedAt && (
                      <span className="mb-0.5 flex items-center gap-1 px-2 text-xs text-muted">
                        <Forward className="size-3" /> {t('forwarded')}
                      </span>
                    )}

                    {m.type === 'call' && m.call ? (
                      <button
                        type="button"
                        disabled={m.call.group}
                        onClick={() => onCallBack(m.call!.kind)}
                        className="flex items-center gap-3 rounded-2xl border border-line py-2.5 pr-5 pl-3 text-left enabled:hover:bg-wash disabled:!opacity-100"
                      >
                        <span className={cx('flex size-9 items-center justify-center rounded-full', missed ? 'bg-red text-white' : 'bg-red-tint text-red')}>
                          {m.call.group ? <Users className="size-4" /> : missed ? <PhoneMissed className="size-4" /> : m.call.kind === 'video' ? <Video className="size-4" /> : <Phone className="size-4" />}
                        </span>
                        <span>
                          <span className="block text-sm font-semibold">{callLabel(m.call, mine, t)}</span>
                          <span className="block text-xs text-muted tabular-nums">
                            {time(m.createdAt, locale)}
                            {m.call.duration > 0 && `, ${duration(m.call.duration)}`}
                          </span>
                        </span>
                      </button>
                    ) : (
                      <div
                        title={time(m.createdAt, locale)}
                        className={cx(
                          'min-w-0 max-w-full rounded-[18px]',
                          !mediaOnly && 'px-3.5 py-2',
                          m.deletedAt
                            ? 'border border-line text-sm text-muted italic'
                            : mediaOnly
                              ? ''
                              : mine
                                ? 'bg-red text-white'
                                : 'bg-fill',
                          !mediaOnly && !first && (mine ? 'rounded-tr-[5px]' : 'rounded-tl-[5px]'),
                          !mediaOnly && !last && (mine ? 'rounded-br-[5px]' : 'rounded-bl-[5px]'),
                          m.pending === 'sending' && 'opacity-60'
                        )}
                      >
                        {m.replyTo && !m.deletedAt && (
                          <button
                            type="button"
                            onClick={() => jumpTo(m.replyTo!.id)}
                            className={cx('mb-1.5 block w-full max-w-full rounded-[10px] px-2.5 py-1 text-left text-[13px]', mine ? 'bg-white/18' : 'bg-white')}
                          >
                            <span className={cx('flex items-center gap-1 font-semibold', !mine && 'text-red')}>
                              <Reply className="size-3" /> {usersById.get(m.replyTo.senderId)?.name}
                            </span>
                            <span className="line-clamp-2 break-words opacity-80">{m.replyTo.content || t('attachment')}</span>
                          </button>
                        )}
                        {m.deletedAt ? (
                          t('recalled')
                        ) : (
                          <>
                            {m.attachments && <Attachments message={m} mine={mine} onImage={setImage} />}
                            {m.content && <RichText text={m.content} mine={mine} />}
                          </>
                        )}
                      </div>
                    )}

                    {reactions.length > 0 && (
                      <div className="z-1 -mt-1 flex flex-wrap gap-1 px-2">
                        {[...new Set(reactions.map((r) => r.emoji))].map((emoji) => {
                          const who = reactions.filter((r) => r.emoji === emoji);
                          const own = who.some((r) => r.userId === me.id);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              aria-pressed={own}
                              title={who.map((r) => usersById.get(r.userId)?.name).join(', ')}
                              onClick={() => api.react(m.id, emoji).catch(fail)}
                              className={cx('flex items-center gap-1 rounded-full border bg-white px-1.5 text-[13px] shadow-sm', own ? 'border-red/50 text-red' : 'border-line')}
                            >
                              {emoji}
                              {who.length > 1 && <span className="text-xs font-semibold">{who.length}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {(last || m.pending === 'failed' || m.editedAt) && (
                      <span className="mt-0.5 px-2 text-xs text-muted tabular-nums">
                        {m.pending === 'failed' ? (
                          <button type="button" className="font-semibold text-red underline" onClick={() => retry(m)}>
                            {t('sendFailed')}. {t('retry')}
                          </button>
                        ) : (
                          <>
                            {time(m.createdAt, locale)}
                            {m.editedAt && !m.deletedAt && `, ${t('edited')}`}
                            {m.id === lastOwn?.id && (
                              <span className="ml-2">
                                {m.pending === 'sending'
                                  ? t('sending')
                                  : readers.length === 0
                                    ? isDelivered(m, conv.members.map((x) => x.userId))
                                      ? t('delivered')
                                      : t('sent')
                                    : conv.type === 'direct'
                                      ? t('seen')
                                      : t('seenBy', { names: readers.map((r) => usersById.get(r.userId)?.name.split(' ').at(-1)).join(', ') })}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  {!m.deletedAt && !m.pending && m.type !== 'call' && (
                    <Actions
                      message={m}
                      mine={mine}
                      onReply={() => onReply(m)}
                      onEdit={() => onEdit(m)}
                      onForward={() => onForward(m)}
                      onRecall={() => setRecalling(m)}
                    />
                  )}
                </div>
              </React.Fragment>
            );
          })}

          {typers.length > 0 && (
            <p className="mt-3 flex items-center gap-2 pl-10 text-[13px] text-muted" role="status">
              <span className="flex gap-1 rounded-full bg-fill px-3 py-2.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="typing-dot size-1.5 rounded-full bg-muted" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </span>
              {typers.length === 1 ? t('isTyping', { name: typers[0]! }) : t('severalTyping')}
            </p>
          )}
        </div>
      </div>

      {showJump && (
        <button
          type="button"
          onClick={() => {
            pinnedToBottom.current = true;
            toBottom();
          }}
          className="absolute right-4 bottom-3 flex size-10 items-center justify-center rounded-full bg-white text-red shadow-pop"
          aria-label={t('latest')}
          title={t('latest')}
        >
          <ArrowDown className="size-5" />
        </button>
      )}

      {image && (
        <Modal title={t('photo')} wide onClose={() => setImage(null)} footer={<a className="btn btn-outline" href={image} download><Download className="size-4" /> {t('download')}</a>}>
          <img src={image} alt="" className="mx-auto max-h-[65dvh] max-w-full object-contain" />
        </Modal>
      )}

      {recalling && (
        <Modal
          title={t('recall')}
          onClose={() => setRecalling(null)}
          footer={
            <>
              <button type="button" className="btn btn-soft" onClick={() => setRecalling(null)}>{t('cancel')}</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  api.recall(recalling.id).catch(fail);
                  setRecalling(null);
                }}
              >
                {t('recall')}
              </button>
            </>
          }
        >
          <p>{t('recallConfirm')}</p>
        </Modal>
      )}
    </div>
  );
}
