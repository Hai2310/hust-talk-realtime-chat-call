import React, { useEffect, useRef } from 'react';
import { Users, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { User, UserStatus } from '../types';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

// Initials on one of a few warm-to-cool inks, picked by name so it is stable.
const TONES = ['#a3121a', '#7a3b2e', '#8a5a00', '#2f6b4f', '#1f5f7a', '#4a4c8c', '#7c3a6b', '#4f4549'];

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const first = words.length > 1 ? words[words.length - 2][0] : '';
  return (first + (words.at(-1)?.[0] || '?')).toUpperCase();
};

const DOT: Record<UserStatus, string> = { online: 'bg-ok', away: 'bg-gold', busy: 'bg-red', offline: '' };

export function Avatar({
  name,
  src,
  size = 40,
  status,
  group,
}: {
  name: string;
  src?: string;
  size?: number;
  status?: UserStatus;
  group?: boolean;
}) {
  const tone = TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {src ? (
        <img src={src} alt="" referrerPolicy="no-referrer" className="size-full rounded-full object-cover" />
      ) : (
        <span
          aria-hidden
          className="flex size-full items-center justify-center rounded-full font-semibold text-white select-none"
          style={{ background: tone, fontSize: size * 0.36 }}
        >
          {group ? <Users style={{ width: size * 0.46, height: size * 0.46 }} /> : initials(name)}
        </span>
      )}
      {status && status !== 'offline' && (
        <span
          className={cx('absolute right-0 bottom-0 rounded-full ring-2 ring-white', DOT[status])}
          style={{ width: Math.max(9, size * 0.26), height: Math.max(9, size * 0.26) }}
        />
      )}
    </span>
  );
}

export const UserAvatar = ({ user, size, presence }: { user?: User; size?: number; presence?: boolean }) => (
  <Avatar name={user?.name || '?'} src={user?.avatar} size={size} status={presence ? user?.status : undefined} />
);

/** Native dialog: focus trapping and Escape come for free. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={cx('modal', wide && 'wide')}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <header className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
        <h2 className="truncate text-base font-semibold">{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t('close')}>
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer && <footer className="flex justify-end gap-2 border-t border-line p-3">{footer}</footer>}
    </dialog>
  );
}

/** The university emblem (public/logo.png, 2:3). Size it with a height class. */
export const Logo = ({ className, style }: { className?: string; style?: React.CSSProperties }) => (
  <img src="/logo.png" alt="" width={640} height={960} className={cx('w-auto select-none', className)} style={style} draggable={false} />
);

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <Logo className="mb-4 h-24" />
      <p className="max-w-xs font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-xs text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
      <span className="text-sm">{label}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-6 w-10 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-red peer-focus-visible:ring-3 peer-focus-visible:ring-red/30 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform after:content-[''] peer-checked:after:translate-x-4" />
    </label>
  );
}
