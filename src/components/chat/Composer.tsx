import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FileText, Loader2, Mic, Paperclip, Pencil, Reply, SendHorizontal, Smile, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useApp } from '../../state/store';
import { api, ApiError } from '../../services/api';
import { socket } from '../../services/socket';
import { duration, fileSize } from '../../lib/format';
import { cx } from '../ui';
import type { Conversation, Message } from '../../types';

const EMOJI = [
  '😀', '😁', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤔', '😅', '😉',
  '🙂', '😴', '😭', '😢', '😡', '😱', '🤯', '🥳', '👍', '👎', '👏', '🙏',
  '💪', '🤝', '👌', '✌️', '❤️', '💔', '🔥', '✨', '🎉', '💯', '🎓', '📚',
  '💻', '🔬', '⚙️', '☕', '🍜', '🌟', '✅', '❌', '⏰', '📌', '🚀', '👀',
];
const MAX_FILES = 10;

/** Unsent text per conversation, kept for the life of the tab. */
const drafts = new Map<string, string>();

export interface ComposerHandle {
  addFiles: (files: Iterable<File>) => void;
}

interface Props {
  conv: Conversation;
  replyTo: Message | null;
  editing: Message | null;
  onClear: () => void;
}

export const Composer = forwardRef<ComposerHandle, Props>(function Composer({ conv, replyTo, editing, onClear }, ref) {
  const { t } = useLanguage();
  const { usersById, send, notice, fail } = useApp();
  const [text, setText] = useState(() => drafts.get(conv.id) || '');
  const [files, setFiles] = useState<{ file: File; preview?: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<{ rec: MediaRecorder; chunks: Blob[]; started: number; keep: boolean } | null>(null);
  const typingState = useRef<{ sentAt: number; timer?: ReturnType<typeof setTimeout> }>({ sentAt: 0 });
  const filesRef = useRef(files);
  filesRef.current = files;

  useImperativeHandle(ref, () => ({
    addFiles: (incoming) => {
      const next = [...incoming].map((file) => ({ file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined }));
      setFiles((list) => [...list, ...next].slice(0, MAX_FILES));
      area.current?.focus();
    },
  }));

  const stopTyping = () => {
    clearTimeout(typingState.current.timer);
    if (typingState.current.sentAt) socket.emit('typing', { conversationId: conv.id, isTyping: false });
    typingState.current.sentAt = 0;
  };

  const change = (value: string) => {
    setText(value);
    if (editing) return;
    drafts.set(conv.id, value);
    if (!value.trim()) return stopTyping();
    if (Date.now() - typingState.current.sentAt > 2000) {
      typingState.current.sentAt = Date.now();
      socket.emit('typing', { conversationId: conv.id, isTyping: true });
    }
    clearTimeout(typingState.current.timer);
    typingState.current.timer = setTimeout(stopTyping, 2500);
  };

  useEffect(() => {
    if (editing) setText(editing.content);
    else setText(drafts.get(conv.id) || '');
    if (editing || replyTo) area.current?.focus();
  }, [editing?.id, replyTo?.id]);

  // Leaving the conversation: stop typing, drop the recording, free previews
  useEffect(
    () => () => {
      stopTyping();
      if (recorder.current) {
        recorder.current.keep = false;
        recorder.current.rec.stop();
      }
      filesRef.current.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
    },
    []
  );

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = '0';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text, recordSeconds === null]);

  useEffect(() => {
    if (!emojiOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !picker.current?.contains(e.target as Node)) setEmojiOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [emojiOpen]);

  const removeFile = (index: number) => {
    const gone = files[index];
    if (gone.preview) URL.revokeObjectURL(gone.preview);
    setFiles(files.filter((_, i) => i !== index));
  };

  const submit = async () => {
    const content = text.trim();
    if (uploading) return;
    if (editing) {
      if (!content) return;
      api.editMessage(editing.id, content).catch(fail);
      onClear();
      return;
    }
    if (!content && files.length === 0) return;

    if (files.length) {
      setUploading(true);
      try {
        const attachments = await Promise.all(files.map((f) => api.upload(f.file, f.file.name)));
        // Images travel together; every other file gets its own message
        const images = attachments.filter((a) => a.type === 'image');
        const others = attachments.filter((a) => a.type !== 'image');
        if (images.length) send(conv.id, { content, attachments: images, replyTo });
        others.forEach((a, i) => send(conv.id, { content: i === 0 && !images.length ? content : '', attachments: [a], replyTo: i === 0 && !images.length ? replyTo : null }));
        files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
        setFiles([]);
      } catch (err) {
        fail(err);
        return;
      } finally {
        setUploading(false);
      }
    } else {
      send(conv.id, { content, replyTo });
    }
    drafts.delete(conv.id);
    setText('');
    stopTyping();
    onClear();
    area.current?.focus();
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const state = { rec, chunks: [] as Blob[], started: Date.now(), keep: false };
      recorder.current = state;
      const timer = setInterval(() => setRecordSeconds((Date.now() - state.started) / 1000), 250);
      rec.ondataavailable = (e) => state.chunks.push(e.data);
      rec.onstop = async () => {
        clearInterval(timer);
        stream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        setRecordSeconds(null);
        if (!state.keep) return;
        setUploading(true);
        try {
          const type = rec.mimeType || 'audio/webm';
          const blob = new Blob(state.chunks, { type });
          const attachment = await api.upload(blob, `voice-${Date.now()}.${type.includes('mp4') ? 'm4a' : 'webm'}`);
          // Browsers label audio-only webm uploads inconsistently
          attachment.type = 'audio';
          attachment.duration = Math.max(1, Math.round((Date.now() - state.started) / 1000));
          send(conv.id, { attachments: [attachment], type: 'audio', replyTo });
          onClear();
        } catch (err) {
          fail(err instanceof ApiError ? err : new Error('voice'));
        } finally {
          setUploading(false);
        }
      };
      rec.start();
      setRecordSeconds(0);
    } catch {
      notice(t('micDenied'));
    }
  };

  const finishRecording = (keep: boolean) => {
    if (!recorder.current) return;
    recorder.current.keep = keep;
    recorder.current.rec.stop();
  };

  const context = editing || replyTo;
  const canSend = !!text.trim() || files.length > 0;

  return (
    <div className="border-t border-line px-2 py-2 sm:px-4 sm:py-3">
      <div className="mx-auto max-w-4xl">
        {context && (
          <div className="rise mb-2 flex items-center gap-3 rounded-[10px] bg-wash py-1 pr-1 pl-3">
            {editing ? <Pencil className="size-4 shrink-0 text-red" /> : <Reply className="size-4 shrink-0 text-red" />}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-red">
                {editing ? t('editing') : t('replyingTo', { name: usersById.get(replyTo!.senderId)?.name || '' })}
              </p>
              <p className="truncate text-[13px] text-muted">{context.content || context.attachments?.[0]?.name}</p>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                if (editing) setText(drafts.get(conv.id) || '');
                onClear();
              }}
              aria-label={t('cancel')}
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {files.length > 0 && (
          <ul className="mb-2 flex gap-2 overflow-x-auto pt-2 pr-2">
            {files.map((f, i) => (
              <li key={`${f.file.name}-${i}`} className="relative shrink-0">
                {f.preview ? (
                  <img src={f.preview} alt={f.file.name} className="size-16 rounded-[10px] object-cover" />
                ) : (
                  <span className="flex h-16 w-44 items-center gap-2 rounded-[10px] bg-fill px-3">
                    <FileText className="size-5 shrink-0 text-red" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">{f.file.name}</span>
                      <span className="block text-xs text-muted">{fileSize(f.file.size)}</span>
                    </span>
                  </span>
                )}
                <button type="button" onClick={() => removeFile(i)} aria-label={t('removeFile')} className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-ink text-white">
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {recordSeconds !== null ? (
          <div className="flex items-center gap-3 rounded-full bg-red-tint py-1 pr-1 pl-4" role="status">
            <span className="typing-dot size-2.5 rounded-full bg-red" />
            <span className="text-sm font-medium text-red">{t('recording')}</span>
            <span className="mr-auto text-sm tabular-nums">{duration(recordSeconds)}</span>
            <button type="button" className="icon-btn" onClick={() => finishRecording(false)} aria-label={t('cancel')} title={t('cancel')}>
              <Trash2 className="size-5" />
            </button>
            <button type="button" className="btn btn-primary !rounded-full" onClick={() => finishRecording(true)}>
              <SendHorizontal className="size-4" /> {t('send')}
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-1">
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                const picked = [...(e.target.files || [])];
                e.target.value = '';
                setFiles((list) =>
                  [...list, ...picked.map((file) => ({ file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined }))].slice(0, MAX_FILES)
                );
              }}
            />
            {!editing && (
              <button type="button" className="icon-btn !size-11" onClick={() => fileInput.current?.click()} aria-label={t('attach')} title={t('attach')}>
                <Paperclip className="size-5" />
              </button>
            )}
            <div className="flex min-w-0 flex-1 items-end rounded-[22px] border border-transparent bg-fill focus-within:border-red focus-within:bg-white">
              <textarea
                ref={area}
                rows={1}
                value={text}
                maxLength={5000}
                onChange={(e) => change(e.target.value)}
                onPaste={(e) => {
                  const pasted = [...e.clipboardData.files];
                  if (!pasted.length) return;
                  e.preventDefault();
                  setFiles((list) => [...list, ...pasted.map((file) => ({ file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined }))].slice(0, MAX_FILES));
                }}
                onKeyDown={(e: React.KeyboardEvent) => {
                  // Do not send while a Vietnamese input method is composing
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                  if (e.key === 'Escape' && context) {
                    if (editing) setText(drafts.get(conv.id) || '');
                    onClear();
                  }
                }}
                placeholder={t('composerPlaceholder')}
                aria-label={t('composerPlaceholder')}
                className="min-w-0 flex-1 resize-none bg-transparent py-2.5 pl-4 leading-6 focus:outline-none"
              />
              <div className="relative" ref={picker}>
                <button type="button" className="icon-btn !rounded-full" aria-pressed={emojiOpen} onClick={() => setEmojiOpen(!emojiOpen)} aria-label={t('emoji')} title={t('emoji')}>
                  <Smile className="size-5" />
                </button>
                {emojiOpen && (
                  <div className="menu absolute right-0 bottom-full mb-2 grid max-h-56 w-72 grid-cols-8 overflow-y-auto">
                    {EMOJI.map((emoji) => (
                      <button key={emoji} type="button" className="h-8 rounded-lg text-xl hover:bg-wash" onClick={() => change(text + emoji)}>
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {canSend || editing || uploading ? (
              <button
                type="button"
                onClick={submit}
                disabled={uploading || !canSend}
                className="btn btn-primary !size-11 !rounded-full !p-0"
                aria-label={editing ? t('save') : t('send')}
                title={editing ? t('save') : t('send')}
              >
                {uploading ? <Loader2 className={cx('size-5 animate-spin')} /> : <SendHorizontal className="size-5" />}
              </button>
            ) : (
              <button type="button" onClick={startRecording} className="icon-btn !size-11 !text-red" aria-label={t('record')} title={t('record')}>
                <Mic className="size-5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
