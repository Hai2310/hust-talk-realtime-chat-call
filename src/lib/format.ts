import type { Translate } from '../i18n/LanguageContext';
import type { AppNotification, Conversation, Message, User } from '../types';

export const time = (iso: string, locale: string) =>
  new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(iso: string, locale: string, t: Translate): string {
  const days = Math.round((dayStart(new Date()) - dayStart(new Date(iso))) / 86_400_000);
  if (days === 0) return t('today');
  if (days === 1) return t('yesterday');
  return new Date(iso).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'numeric' });
}

/** Compact stamp for lists: time today, otherwise the date. */
export function stamp(iso: string, locale: string): string {
  const d = new Date(iso);
  return dayStart(d) === dayStart(new Date()) ? time(iso, locale) : d.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });
}

export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const partnerId = (conv: Conversation, meId: string) => conv.members.find((m) => m.userId !== meId)?.userId;

export function conversationTitle(conv: Conversation, meId: string, users: Map<string, User>): string {
  return conv.type === 'group' ? conv.name : users.get(partnerId(conv, meId) || '')?.name || conv.name;
}

export function callLabel(call: NonNullable<Message['call']>, mine: boolean, t: Translate): string {
  if (call.group) return t('log_meeting');
  if (call.status === 'rejected') return t('log_rejected');
  if (call.status === 'cancelled') return mine ? t('log_cancelled') : t('log_missed');
  if (call.status === 'missed') return mine ? t('log_noAnswer') : t('log_missed');
  return t(call.kind === 'video' ? 'log_video' : 'log_audio');
}

export function systemText(m: Message, users: Map<string, User>, t: Translate): string {
  if (!m.system) return m.content;
  return t(`sys_${m.system.event}`, {
    actor: users.get(m.senderId)?.name || '',
    targets: (m.system.targetIds || []).map((id) => users.get(id)?.name).join(', '),
    value: m.system.value || '',
  });
}

export function previewText(m: Message, t: Translate, users?: Map<string, User>): string {
  if (m.deletedAt) return t('recalled');
  if (m.type === 'system') return users ? systemText(m, users, t) : '';
  if (m.type === 'call' && m.call) return callLabel(m.call, false, t);
  if (m.type === 'audio') return t('voiceMessage');
  if (m.content) return m.content;
  if (m.type === 'image') return t('photo');
  return m.attachments?.[0]?.name || t('attachment');
}

export const notificationText = (n: AppNotification, actor: string, conv: string, t: Translate) =>
  t(`ntf_${n.type}`, { actor, conv, text: n.text || '' });

/** Lowercase without Vietnamese diacritics, so "dung" finds "Dũng". */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export const matchesUser = (u: User, query: string) =>
  fold(`${u.name} ${u.mssv || ''} ${u.email} ${u.faculty || ''}`).includes(fold(query.trim()));
