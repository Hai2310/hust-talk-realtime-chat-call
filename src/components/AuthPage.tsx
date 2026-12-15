import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Mic, PhoneOff, Users, Video } from 'lucide-react';
import { useLanguage, type TKey } from '../i18n/LanguageContext';
import { api, ApiError, session } from '../services/api';
import { MIN_REGISTER_PASSWORD_LENGTH, readRegistrationErrors, type RegistrationErrors } from '../../shared/registration';
import { prepareGoogle } from '../services/google';
import { Avatar, Logo } from './ui';

const FACULTIES = [
  'Trường CNTT & TT',
  'Trường Điện - Điện tử',
  'Trường Cơ khí',
  'Trường Hóa và Khoa học sự sống',
  'Trường Vật liệu',
  'Trường Kinh tế',
  'Khoa Toán - Tin',
  'Khoa Vật lý Kỹ thuật',
  'Khoa Kỹ thuật Y sinh',
];

// Matches server/seed.ts
const DEMO_PASSWORD = '123456';
const DEMOS = [
  { name: 'Minh Hải', mssv: '20235678' },
  { name: 'Thu Trang', mssv: '20221456' },
  { name: 'Đức Anh', mssv: '20233112' },
  { name: 'Nguyễn Văn Dũng', mssv: 'GV201088' },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-4.5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.7 6c4.5-4.2 6.8-10.3 6.8-17.7z" />
      <path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 010-9.2l-7.9-6.2a24 24 0 000 21.6l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.200C6.500 42.600 14.600 48 24 48z" />
    </svg>
  );
}

export function AuthPage({ onSignedIn }: { onSignedIn: () => void }) {
  const { t, language, setLanguage } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ identifier: '', name: '', mssv: '', email: '', faculty: FACULTIES[0], password: '', confirm: '' });
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [issues, setIssues] = useState<RegistrationErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [google, setGoogle] = useState<{ signIn: (language: string) => Promise<string> }>();
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    api.config().then((c) => {
      if (c.firebase) prepareGoogle(c.firebase).then((signIn) => setGoogle({ signIn }), console.warn);
      setDemo(c.demo);
    }, console.warn);
  }, []);

  const enter = async (request: () => ReturnType<typeof api.login>) => {
    setBusy(true);
    setError('');
    setIssues({});
    try {
      const { token } = await request();
      session.set(token, remember);
      onSignedIn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'validation') {
        setIssues(readRegistrationErrors(err.fields));
        return setBusy(false);
      }
      const key = `err_${err instanceof ApiError ? err.code : 'unknown'}` as TKey;
      setError(t(key) === key ? t('err_unknown') : t(key));
      setBusy(false);
    }
  };

  const withGoogle = async () => {
    setError('');
    let credential: string;
    try {
      credential = await google!.signIn(language);
    } catch (err) {
      const code = (err as { code?: string }).code;
      // Closing the popup is not an error
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      console.warn(err);
      return setError(t(code === 'auth/popup-blocked' ? 'err_popup_blocked' : 'err_google_failed'));
    }
    enter(() => api.google(credential));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') return enter(() => api.login(form.identifier, form.password));
    if (form.password !== form.confirm) return setError(t('err_password_mismatch'));
    enter(() => api.register(form));
  };

  const issue = (key: keyof RegistrationErrors) =>
    issues[key] && (
      <p id={`a-${key}-issue`} className="mt-1 text-[13px] text-red-deep">
        {t(`reg_${issues[key]}` as TKey)}
      </p>
    );

  const field = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`a-${key}`}>{label}</label>
      <input
        id={`a-${key}`}
        className="field"
        required
        value={form[key]}
        aria-invalid={key in issues}
        aria-describedby={key in issues ? `a-${key}-issue` : undefined}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        {...props}
      />
      {issue(key as keyof RegistrationErrors)}
    </div>
  );

  const passwordType = show ? 'text' : 'password';

  const at = (seconds: number) => ({ '--d': `${seconds}s` }) as React.CSSProperties;

  return (
    <div className="relative flex h-full flex-col overflow-y-auto bg-white min-[900px]:flex-row min-[900px]:overflow-hidden">
      <aside className="relative flex shrink-0 flex-col bg-red text-white min-[900px]:w-[46%]">
        {/* The emblem is the brand mark: small, top left, with the name beside it */}
        <div className="flex items-center gap-4 p-6 min-[900px]:p-10 min-[900px]:pb-0">
          <Logo className="h-[72px] min-[900px]:h-20" />
          <div>
            <p className="text-2xl leading-none font-bold tracking-[-0.02em]">HustMess</p>
            <p className="mt-1.5 text-sm text-white/80">{t('university')}</p>
          </div>
        </div>
        <h2 className="px-6 pt-7 pb-8 text-[28px] leading-[1.1] font-bold tracking-[-0.025em] text-balance min-[900px]:max-w-[13em] min-[900px]:px-10 min-[900px]:pt-[clamp(24px,6vh,64px)] min-[900px]:pb-0 min-[900px]:text-[clamp(32px,3.6vw,58px)]">
          {t('tagline')}
        </h2>

        {/* The product itself, rising out of the bottom edge */}
        <div
          aria-hidden
          className="preview rise absolute bottom-0 left-10 w-[min(480px,calc(100%-80px))] flex-col overflow-hidden rounded-t-[22px] bg-white text-ink shadow-pop"
          style={at(0.25)}
        >
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1f6079] text-white">
              <Users className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">K68 · Lập trình mạng</p>
              <p className="text-xs text-muted">{t('heroMembers')}</p>
            </div>
            <Video className="size-5 text-red" />
          </div>
          <div className="flex flex-col gap-2 px-4 pt-8 pb-6">
            <div className="pop max-w-[82%] self-start" style={at(1.0)}>
              <p className="mb-0.5 ml-1 text-xs text-muted">Thu Trang</p>
              <p className="rounded-[18px] rounded-bl-[5px] bg-fill px-3.5 py-2 text-[15px]">{t('heroIn')}</p>
            </div>
            <p className="pop max-w-[82%] self-end rounded-[18px] rounded-br-[5px] bg-red px-3.5 py-2 text-[15px] text-white" style={at(1.7)}>
              {t('heroOut')}
            </p>
            <div className="pop flex items-center gap-3 rounded-[14px] border border-line p-2.5" style={at(2.5)}>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red-tint text-red">
                <Video className="size-[18px]" />
              </span>
              <p className="flex-1 text-sm font-medium">{t('heroMeeting')}</p>
              <span className="rounded-[10px] bg-red px-3.5 py-1.5 text-sm font-semibold text-white">{t('join')}</span>
            </div>
            <p className="pop flex gap-1.5 self-start rounded-[18px] rounded-bl-[5px] bg-fill px-4 py-3.5" style={at(3.2)}>
              {[0, 0.18, 0.36].map((d) => (
                <span key={d} className="blink size-2 rounded-full bg-ink" style={at(3.2 + d)} />
              ))}
            </p>
          </div>
        </div>

        {/* A call in progress, overlapping the chat */}
        <div
          aria-hidden
          className="preview pop absolute right-10 bottom-[18vh] w-[220px] flex-col items-center rounded-[22px] bg-night px-5 pt-7 pb-5 text-white shadow-pop  max-[1499px]:!hidden"
          style={at(0.9)}
        >
          <span className="relative grid size-20 place-items-center rounded-full bg-[#4a4a8f] text-2xl font-bold ring-4 ring-gold">
            <span className="ring-pulse absolute inset-0 rounded-full border-2 border-gold" />
            TT
          </span>
          <p className="mt-3 font-semibold">Thu Trang</p>
          <p className="text-sm text-white/70">0:42</p>
          <div className="mt-5 flex gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-white/15"><Mic className="size-[18px]" /></span>
            <span className="grid size-10 place-items-center rounded-full bg-white/15"><Video className="size-[18px]" /></span>
            <span className="grid size-10 place-items-center rounded-full bg-red"><PhoneOff className="size-[18px]" /></span>
          </div>
        </div>
      </aside>

      <main className="flex flex-1 flex-col min-[900px]:overflow-y-auto">
        <div className="flex justify-end p-4">
          <button type="button" className="btn btn-outline !h-8 !px-3" onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}>
            {language === 'vi' ? 'English' : 'Tiếng Việt'}
          </button>
        </div>

        <div className="m-auto w-full max-w-sm px-6 pt-2 pb-10">
          <h1 className="page-title">{t(mode === 'login' ? 'signIn' : 'signUp')}</h1>
          {mode === 'login' && <p className="mt-1 mb-6 text-muted">{t('signInHint')}</p>}
          {mode === 'register' && <div className="mb-5" />}

          {google && (
            <button type="button" className="btn btn-outline mb-4 h-11 w-full" disabled={busy} onClick={withGoogle}>
              <GoogleIcon /> {t('googleSignIn')}
            </button>
          )}
          {google && (
            <div className="mb-4 flex items-center gap-3 text-[13px] text-muted">
              <span className="h-px flex-1 bg-line" />
              {t('orWith')}
              <span className="h-px flex-1 bg-line" />
            </div>
          )}

          <form onSubmit={submit} className="space-y-3.5">
            {mode === 'login' ? (
              field('identifier', t('identifier'), { autoComplete: 'username' })
            ) : (
              <>
                {field('name', t('fullName'), { autoComplete: 'name', maxLength: 80 })}
                {field('mssv', t('mssv'), { maxLength: 30 })}
                <div>
                  <label className="label" htmlFor="a-faculty">{t('faculty')}</label>
                  <select id="a-faculty" className="field" value={form.faculty} onChange={(e) => setForm({ ...form, faculty: e.target.value })}>
                    {FACULTIES.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>
                {field('email', t('email'), { type: 'email', autoComplete: 'email' })}
              </>
            )}

            <div>
              <label className="label" htmlFor="a-password">{t('password')}</label>
              <div className="relative">
                <input
                  id="a-password"
                  className="field !pr-11"
                  type={passwordType}
                  required
                  minLength={mode === 'register' ? MIN_REGISTER_PASSWORD_LENGTH : undefined}
                  aria-invalid={'password' in issues}
                  aria-describedby={'password' in issues ? 'a-password-issue' : undefined}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <button type="button" className="icon-btn !absolute top-0.5 right-0.5" onClick={() => setShow(!show)} aria-label={t(show ? 'hidePassword' : 'showPassword')}>
                  {show ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                </button>
              </div>
              {issue('password')}
            </div>
            {mode === 'register' && field('confirm', t('confirmPassword'), { type: passwordType, autoComplete: 'new-password' })}

            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-red" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              {t('rememberMe')}
            </label>

            {error && (
              <p role="alert" className="rounded-[10px] bg-red-tint px-3 py-2 text-sm text-red-deep">
                {error}
              </p>
            )}

            <button className="btn btn-primary h-11 w-full" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {t(mode === 'login' ? 'signIn' : 'signUp')}
            </button>
          </form>

          <button
            type="button"
            className="mt-4 w-full text-center text-sm font-semibold text-red hover:underline"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
          >
            {t(mode === 'login' ? 'signUp' : 'signIn')}
          </button>

          {demo && mode === 'login' && (
            <div className="mt-7 border-t border-line pt-5">
              <p className="text-sm font-semibold">{t('demoTitle')}</p>
              <p className="mb-3 text-[13px] text-muted">{t('demoHint')}</p>
              <div className="grid grid-cols-2 gap-2">
                {DEMOS.map((d) => (
                  <button key={d.mssv} type="button" disabled={busy} onClick={() => enter(() => api.login(d.mssv, DEMO_PASSWORD))} className="flex min-w-0 items-center gap-2 rounded-[10px] border border-line p-2 text-left hover:border-red hover:bg-red-tint">
                    <Avatar name={d.name} size={28} />
                    <span className="truncate text-[13px] font-medium">{d.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
