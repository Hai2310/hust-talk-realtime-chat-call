import { useRef, useState } from 'react';
import { Bell, BellOff, Camera, FileText, LogOut, MoreHorizontal, Pencil, Pin, PinOff, UserPlus, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useApp } from '../../state/store';
import { api } from '../../services/api';
import { conversationTitle, fileSize, partnerId } from '../../lib/format';
import { cx, Modal, UserAvatar } from '../ui';
import { ConversationAvatar } from './ConversationList';
import { PeoplePicker } from '../modals';
import type { Conversation, ConversationMember, Message } from '../../types';

type Section = 'members' | 'media' | 'files' | 'pins';

export function InfoPanel({ conv, messages, onClose }: { conv: Conversation; messages: Message[]; onClose: () => void }) {
  const { t } = useLanguage();
  const { me, usersById, users, fail, setFocusMessageId, openDirect } = useApp();
  const group = conv.type === 'group';
  const [section, setSection] = useState<Section>(group ? 'members' : 'media');
  const [dialog, setDialog] = useState<null | 'edit' | 'add' | 'leave' | { remove: string }>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const photo = useRef<HTMLInputElement>(null);

  const myRole = conv.members.find((m) => m.userId === me.id)?.role;
  const manager = group && myRole !== 'member';
  const partner = group ? undefined : usersById.get(partnerId(conv, me.id) || '');

  const attachments = messages.flatMap((m) => (m.type === 'audio' ? [] : m.attachments || [])).reverse();
  const media = attachments.filter((a) => a.type === 'image' || a.type === 'video');
  const files = attachments.filter((a) => a.type === 'file' || a.type === 'audio');
  const pins = messages.filter((m) => m.isPinned).reverse();

  const changePhoto = async (file?: File) => {
    if (!file) return;
    try {
      const uploaded = await api.upload(file, file.name);
      await api.updateGroup(conv.id, { avatar: uploaded.url });
    } catch (err) {
      fail(err);
    }
  };

  const close = () => {
    setDialog(null);
    setPicked([]);
  };

  const sections: Section[] = group ? ['members', 'media', 'files', 'pins'] : ['media', 'files', 'pins'];
  const emptyText = 'px-4 py-8 text-center text-[13px] text-muted';

  const quick = (icon: React.ReactNode, label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="flex w-20 flex-col items-center gap-1 text-xs text-muted">
      <span className="flex size-10 items-center justify-center rounded-full bg-fill text-ink hover:bg-red-tint hover:text-red">{icon}</span>
      <span className="text-center leading-tight">{label}</span>
    </button>
  );

  const roleActions = (member: ConversationMember) => {
    const canRemove = manager && member.userId !== me.id && member.role !== 'owner';
    if (!canRemove) return null;
    return (
      <div className="relative">
        <button type="button" className="icon-btn !size-8" onClick={() => setMenuFor(menuFor === member.userId ? null : member.userId)} aria-label={t('more')} aria-expanded={menuFor === member.userId}>
          <MoreHorizontal className="size-4" />
        </button>
        {menuFor === member.userId && (
          <div className="menu absolute right-0 w-52" onMouseLeave={() => setMenuFor(null)}>
            {myRole === 'owner' && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  api.setRole(conv.id, member.userId, member.role === 'admin' ? 'member' : 'admin').catch(fail);
                  setMenuFor(null);
                }}
              >
                {member.role === 'admin' ? t('revokeAdmin') : t('makeAdmin')}
              </button>
            )}
            <button
              type="button"
              className="menu-item text-red"
              onClick={() => {
                setDialog({ remove: member.userId });
                setMenuFor(null);
              }}
            >
              {t('removeMember')}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="flex flex-col border-line bg-white max-[1199px]:fixed max-[1199px]:inset-y-0 max-[1199px]:right-0 max-[1199px]:z-30 max-[1199px]:w-full max-[1199px]:max-w-sm max-[1199px]:shadow-pop min-[1200px]:w-80 min-[1200px]:shrink-0 min-[1200px]:border-l">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-line pr-2 pl-4">
        <h2 className="font-semibold">{t('info')}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t('close')}>
          <X className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col items-center px-4 pt-5 pb-4 text-center">
          <div className="relative">
            <ConversationAvatar conv={conv} size={80} />
            {manager && (
              <>
                <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => changePhoto(e.target.files?.[0])} />
                <button type="button" onClick={() => photo.current?.click()} aria-label={t('changePhoto')} title={t('changePhoto')} className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-white text-red shadow-pop">
                  <Camera className="size-4" />
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-lg font-bold">{conversationTitle(conv, me.id, usersById)}</p>
          <p className="text-[13px] text-muted">{group ? conv.description : partner?.statusMessage}</p>
          {partner && (
            <dl className="mt-3 w-full text-left text-[13px]">
              {([[t('mssv'), partner.mssv], [t('faculty'), partner.faculty], [t('email'), partner.email], [t('bio'), partner.bio]] as const).map(
                ([label, value]) =>
                  value && (
                    <div key={label} className="flex justify-between gap-4 py-1">
                      <dt className="shrink-0 text-muted">{label}</dt>
                      <dd className="min-w-0 text-right break-words">{value}</dd>
                    </div>
                  )
              )}
            </dl>
          )}
          <div className="mt-4 flex justify-center gap-1">
            {quick(conv.muted ? <BellOff className="size-4.5" /> : <Bell className="size-4.5" />, conv.muted ? t('unmute') : t('mute'), () => api.setPrefs(conv.id, { muted: !conv.muted }).catch(fail))}
            {quick(conv.pinned ? <PinOff className="size-4.5" /> : <Pin className="size-4.5" />, conv.pinned ? t('unpinChat') : t('pinChat'), () => api.setPrefs(conv.id, { pinned: !conv.pinned }).catch(fail))}
            {manager &&
              quick(<Pencil className="size-4.5" />, t('editGroup'), () => {
                setName(conv.name);
                setDescription(conv.description || '');
                setDialog('edit');
              })}
          </div>
        </div>

        <div className="sticky top-0 z-10 bg-white px-3 py-2">
          <div className="seg">
            {sections.map((s) => (
              <button key={s} type="button" aria-pressed={section === s} onClick={() => setSection(s)} className="!px-1">
                {t(s)}
              </button>
            ))}
          </div>
        </div>

        {section === 'members' && (
          <ul className="pb-3">
            {manager && (
              <li>
                <button type="button" className="flex w-full items-center gap-3 px-4 py-2 text-sm font-semibold text-red hover:bg-wash" onClick={() => setDialog('add')}>
                  <span className="flex size-9 items-center justify-center rounded-full bg-red-tint">
                    <UserPlus className="size-4" />
                  </span>
                  {t('addMembers')}
                </button>
              </li>
            )}
            {conv.members.map((m) => {
              const user = usersById.get(m.userId);
              return (
                <li key={m.userId} className="flex items-center gap-3 px-4 py-1.5">
                  <button type="button" disabled={m.userId === me.id} onClick={() => openDirect(m.userId)} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:!opacity-100">
                    <UserAvatar user={user} size={36} presence />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {user?.name} {m.userId === me.id && <span className="font-normal text-muted">({t('you')})</span>}
                      </span>
                      <span className={cx('block truncate text-xs', m.role === 'member' ? 'text-muted' : 'font-medium text-red')}>
                        {m.role === 'member' ? user?.mssv : t(m.role)}
                      </span>
                    </span>
                  </button>
                  {roleActions(m)}
                </li>
              );
            })}
            <li className="mt-2 border-t border-line pt-2">
              <button type="button" className="flex w-full items-center gap-3 px-4 py-2 text-sm font-semibold text-red hover:bg-wash" onClick={() => setDialog('leave')}>
                <LogOut className="ml-2 size-4" /> <span className="ml-1">{t('leaveGroup')}</span>
              </button>
            </li>
          </ul>
        )}

        {section === 'media' &&
          (media.length === 0 ? (
            <p className={emptyText}>{t('noMedia')}</p>
          ) : (
            <div className="grid grid-cols-3 gap-0.5 px-3 pb-3">
              {media.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-lg bg-fill">
                  {a.type === 'image' ? <img src={a.url} alt={a.name} className="size-full object-cover" /> : <video src={a.url} className="size-full object-cover" preload="metadata" />}
                </a>
              ))}
            </div>
          ))}

        {section === 'files' &&
          (files.length === 0 ? (
            <p className={emptyText}>{t('noFiles')}</p>
          ) : (
            <ul className="pb-3">
              {files.map((a) => (
                <li key={a.id}>
                  <a href={a.url} download={a.name} className="flex items-center gap-3 px-4 py-2 hover:bg-wash">
                    <FileText className="size-5 shrink-0 text-red" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{a.name}</span>
                      <span className="block text-xs text-muted">{fileSize(a.size)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ))}

        {section === 'pins' &&
          (pins.length === 0 ? (
            <p className={emptyText}>{t('noPins')}</p>
          ) : (
            <ul className="space-y-2 px-3 pb-3">
              {pins.map((m) => (
                <li key={m.id} className="flex items-start gap-1 rounded-xl bg-wash">
                  <button type="button" className="min-w-0 flex-1 p-3 text-left" onClick={() => setFocusMessageId(m.id)}>
                    <span className="block text-xs font-semibold text-red">{usersById.get(m.senderId)?.name}</span>
                    <span className="line-clamp-4 text-sm break-words">{m.content || m.attachments?.[0]?.name}</span>
                  </button>
                  <button type="button" className="icon-btn !size-8" onClick={() => api.pinMessage(m.id).catch(fail)} aria-label={t('unpin')} title={t('unpin')}>
                    <PinOff className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </div>

      {dialog === 'edit' && (
        <Modal title={t('editGroup')} onClose={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              api.updateGroup(conv.id, { name, description }).catch(fail);
              close();
            }}
          >
            <label className="label" htmlFor="g-name">{t('groupName')}</label>
            <input id="g-name" className="field" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            <label className="label mt-4" htmlFor="g-desc">{t('groupDesc')}</label>
            <input id="g-desc" className="field" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
            <button className="btn btn-primary mt-5 w-full">{t('save')}</button>
          </form>
        </Modal>
      )}

      {dialog === 'add' && (
        <Modal
          title={t('addMembers')}
          onClose={close}
          footer={
            <button
              type="button"
              className="btn btn-primary"
              disabled={!picked.length}
              onClick={() => {
                api.addMembers(conv.id, picked).catch(fail);
                close();
              }}
            >
              {t('addMembers')}
            </button>
          }
        >
          <PeoplePicker
            people={users.filter((u) => !conv.members.some((m) => m.userId === u.id))}
            selected={picked}
            onToggle={(id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])}
          />
        </Modal>
      )}

      {(dialog === 'leave' || (dialog && typeof dialog === 'object')) && (
        <Modal
          title={dialog === 'leave' ? t('leaveGroup') : t('removeMember')}
          onClose={close}
          footer={
            <>
              <button type="button" className="btn btn-soft" onClick={close}>{t('cancel')}</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  api.removeMember(conv.id, dialog === 'leave' ? me.id : dialog.remove).catch(fail);
                  close();
                }}
              >
                {dialog === 'leave' ? t('leaveGroup') : t('removeMember')}
              </button>
            </>
          }
        >
          <p>{dialog === 'leave' ? t('leaveConfirm') : t('removeConfirm', { name: usersById.get(dialog.remove)?.name || '' })}</p>
        </Modal>
      )}
    </aside>
  );
}
