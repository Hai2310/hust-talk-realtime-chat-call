import { MIN_REGISTER_PASSWORD_LENGTH } from '../../shared/registration';
import React, { useRef, useState } from 'react';
import { Camera, LogOut } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { useApp } from '../state/store';
import { api } from '../services/api';
import { soundSetting, sounds } from '../services/soundEffects';
import { Switch, UserAvatar } from './ui';
import { Page } from './views';
import type { Me } from '../types';

export function SettingsView() {
  const { t, language, setLanguage } = useLanguage();
  const { me, setMe, notice, fail, signOut } = useApp();
  const [form, setForm] = useState({ name: me.name, faculty: me.faculty || '', statusMessage: me.statusMessage || '', bio: me.bio || '' });
  const [passwords, setPasswords] = useState({ current: '', next: '' });
  const [sound, setSound] = useState(soundSetting.on);
  const canNotify = 'Notification' in window;
  const [permission, setPermission] = useState(canNotify ? Notification.permission : 'denied');
  const photo = useRef<HTMLInputElement>(null);

  const update = async (data: Partial<Me>, message?: string) => {
    try {
      const { me: next } = await api.updateMe(data);
      setMe(next);
      if (message) notice(message);
    } catch (err) {
      fail(err);
    }
  };

  const changePhoto = async (file?: File) => {
    if (!file) return;
    try {
      const uploaded = await api.upload(file, file.name);
      await update({ avatar: uploaded.url }, t('saved'));
    } catch (err) {
      fail(err);
    }
  };

  const input = (key: keyof typeof form, label: string, max: number) => (
    <div>
      <label className="label" htmlFor={`s-${key}`}>{label}</label>
      <input id={`s-${key}`} className="field" maxLength={max} required={key === 'name'} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </div>
  );

  const heading = 'mb-3 text-base font-semibold';

  return (
    <Page title={t('navSettings')}>
      <div className="divide-y divide-line px-4">
        <section className="py-5">
          <h2 className={heading}>{t('profile')}</h2>
          <div className="mb-5 flex items-center gap-4">
            <UserAvatar user={me} size={72} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{me.name}</p>
              <p className="truncate text-[13px] text-muted">{[me.mssv, me.email].filter(Boolean).join(', ')}</p>
              <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => changePhoto(e.target.files?.[0])} />
              <button type="button" className="btn btn-outline mt-2 !h-8" onClick={() => photo.current?.click()}>
                <Camera className="size-4" /> {t('changePhoto')}
              </button>
            </div>
          </div>

          <p className="label">{t('statusLabel')}</p>
          <div className="seg mb-4">
            {(['online', 'away', 'busy'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={me.preferredStatus === s} onClick={() => update({ preferredStatus: s })}>
                {t(s)}
              </button>
            ))}
          </div>

          <form
            className="space-y-3"
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault();
              update(form, t('saved'));
            }}
          >
            {input('name', t('fullName'), 80)}
            {input('faculty', t('faculty'), 120)}
            {input('statusMessage', t('statusMessage'), 120)}
            {input('bio', t('bio'), 300)}
            <button className="btn btn-primary">{t('saveProfile')}</button>
          </form>
        </section>

        <section className="py-5">
          <h2 className={heading}>{t('preferences')}</h2>
          <div className="flex items-center justify-between gap-4 py-2">
            <span className="text-sm">{t('language')}</span>
            <div className="seg">
              <button type="button" aria-pressed={language === 'vi'} onClick={() => setLanguage('vi')}>Tiếng Việt</button>
              <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button>
            </div>
          </div>
          <Switch
            label={t('sounds')}
            checked={sound}
            onChange={(on) => {
              soundSetting.set(on);
              setSound(on);
              if (on) sounds.message();
            }}
          />
          {canNotify && (
            <Switch
              label={t('desktopNotify')}
              checked={permission === 'granted'}
              onChange={async () => {
                // Permission can only be revoked from the browser itself
                const next = await Notification.requestPermission();
                setPermission(next);
                if (next === 'denied') notice(t('notifyBlocked'));
              }}
            />
          )}
          <Switch label={t('showOnline')} checked={me.showOnline} onChange={(on) => update({ showOnline: on })} />
        </section>

        <section className="py-5">
          <h2 className={heading}>{t('security')}</h2>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.changePassword(passwords.current, passwords.next);
                setPasswords({ current: '', next: '' });
                notice(t('saved'));
              } catch (err) {
                fail(err);
              }
            }}
          >
            <div>
              <label className="label" htmlFor="p-cur">{t('currentPassword')}</label>
              <input id="p-cur" type="password" autoComplete="current-password" required className="field" value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="p-new">{t('newPassword')}</label>
              <input id="p-new" type="password" autoComplete="new-password" required minLength={MIN_REGISTER_PASSWORD_LENGTH} className="field" value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
            </div>
            <button className="btn btn-outline">{t('changePassword')}</button>
          </form>
        </section>

        <section className="py-5">
          <button type="button" className="btn btn-danger -ml-4" onClick={signOut}>
            <LogOut className="size-4" /> {t('signOut')}
          </button>
        </section>
      </div>
    </Page>
  );
}
