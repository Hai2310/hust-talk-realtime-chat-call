import { useState } from 'react';
import { Check } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { useApp } from '../state/store';
import { api } from '../services/api';
import { conversationTitle, fold, matchesUser } from '../lib/format';
import { cx, Modal, UserAvatar } from './ui';
import { ConversationAvatar } from './chat/ConversationList';
import type { Message, User } from '../types';

/** Searchable list of people; `selected` turns it into a multi-select. */
export function PeoplePicker({ people, selected, onToggle }: { people: User[]; selected?: string[]; onToggle: (id: string) => void }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const visible = people.filter((u) => matchesUser(u, query));
  return (
    <div>
      <input autoFocus className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchContacts')} aria-label={t('searchContacts')} />
      <ul className="mt-2 max-h-72 overflow-y-auto">
        {visible.length === 0 && <li className="py-6 text-center text-sm text-muted">{t('nothingFound')}</li>}
        {visible.map((u) => {
          const on = selected?.includes(u.id);
          return (
            <li key={u.id}>
              <button type="button" aria-pressed={selected ? on : undefined} onClick={() => onToggle(u.id)} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-wash">
                <UserAvatar user={u} size={36} presence />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{u.name}</span>
                  <span className="block truncate text-xs text-muted">{[u.mssv, u.faculty].filter(Boolean).join(', ') || u.email}</span>
                </span>
                {selected && (
                  <span className={cx('flex size-5 items-center justify-center rounded-full border', on ? 'border-red bg-red text-white' : 'border-line')}>
                    {on && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function NewChatModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const { me, users, openDirect } = useApp();
  return (
    <Modal title={t('newChat')} onClose={onClose}>
      <PeoplePicker
        people={users.filter((u) => u.id !== me.id)}
        onToggle={(id) => {
          openDirect(id);
          onClose();
        }}
      />
    </Modal>
  );
}

export function NewGroupModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const { me, users, openConversation, fail } = useApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const { conversation } = await api.createGroup(name, description, picked);
      openConversation(conversation.id);
      onClose();
    } catch (err) {
      fail(err);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t('newGroup')}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" disabled={busy || !name.trim() || !picked.length} onClick={create}>
          {t('create')}
          {picked.length > 0 && ` (${picked.length + 1})`}
        </button>
      }
    >
      <label className="label" htmlFor="n-name">{t('groupName')}</label>
      <input id="n-name" className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <label className="label mt-3" htmlFor="n-desc">{t('groupDesc')}</label>
      <input id="n-desc" className="field" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
      <p className="label mt-4">{t('chooseMembers')}</p>
      <PeoplePicker
        people={users.filter((u) => u.id !== me.id)}
        selected={picked}
        onToggle={(id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])}
      />
    </Modal>
  );
}

export function ForwardModal({ message, onClose }: { message: Message; onClose: () => void }) {
  const { t } = useLanguage();
  const { me, usersById, conversations, notice, fail } = useApp();
  const [query, setQuery] = useState('');
  const targets = conversations
    .filter((c) => fold(conversationTitle(c, me.id, usersById)).includes(fold(query)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <Modal title={t('forwardTo')} onClose={onClose}>
      <input autoFocus className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} />
      <ul className="mt-2 max-h-72 overflow-y-auto">
        {targets.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-wash"
              onClick={() => {
                api.send(c.id, { forwardOfId: message.id }).then(() => notice(t('forwardDone')), fail);
                onClose();
              }}
            >
              <ConversationAvatar conv={c} size={36} />
              <span className="truncate text-sm font-semibold">{conversationTitle(c, me.id, usersById)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
