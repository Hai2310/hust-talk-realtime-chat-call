import React, { useState } from 'react';
import { RegistrationError, type RegisterInput } from '../../services/api';
import {
  validateRegistration,
  type RegistrationErrors,
  type RegistrationField,
  type RegistrationIssue,
} from '../../../shared/registration';
import { useLanguage } from '../../i18n/LanguageContext';
import { HustOfficialLogo } from '../common/HustOfficialLogo';
import { LanguageToggle } from '../common/LanguageToggle';
import {
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  Lock,
  Mail,
  User as UserIcon,
  GraduationCap,
  X,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

type FormField = RegistrationField | 'confirmPassword';
type FormIssue = RegistrationIssue | 'confirmationRequired' | 'confirmationMismatch';
type FormErrors = Partial<Record<FormField, FormIssue>>;

const issueLabels = {
  nameRequired: 'nameRequiredError',
  mssvRequired: 'idRequiredError',
  emailRequired: 'registerEmailRequired',
  emailInvalid: 'registerEmailInvalid',
  emailInUse: 'registerEmailInUse',
  mssvInUse: 'registerMssvInUse',
  passwordRequired: 'registerPasswordRequired',
  passwordTooShort: 'registerPasswordTooShort',
  passwordTooLong: 'registerPasswordTooLong',
  confirmationRequired: 'registerConfirmationRequired',
  confirmationMismatch: 'registerConfirmationMismatch',
} as const satisfies Record<FormIssue, string>;

const inputValidationStyles =
  'aria-invalid:border-red-500 aria-invalid:focus:border-red-600 motion-safe:transition-colors motion-safe:duration-200';

function focusInvalidField(form: HTMLFormElement, fields: FormErrors) {
  const first = Array.from(form.elements).find(
    (element) => element instanceof HTMLInputElement && fields[element.name as FormField],
  );
  if (first instanceof HTMLInputElement) requestAnimationFrame(() => first.focus());
}

interface AuthPageProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (data: RegisterInput) => Promise<void>;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onLogin, onRegister }) => {
  const { t, language } = useLanguage();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [mssv, setMssv] = useState('');
  const [faculty, setFaculty] = useState('Trường CNTT & TT (SoICT)');
  const [rememberMe, setRememberMe] = useState(true);

  // Visibility toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registrationSubmitted, setRegistrationSubmitted] = useState(false);
  const [serverFields, setServerFields] = useState<RegistrationErrors>({});
  const [legacyConflict, setLegacyConflict] = useState(false);

  // Forgot Password Modal
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const HUST_FACULTIES = [
    'Trường CNTT & TT (SoICT)',
    'Trường Điện - Điện tử (SEEE)',
    'Trường Cơ khí (SME)',
    'Trường Hóa & Khoa học Sự sống (SCLS)',
    'Trường Vật liệu (SMSE)',
    'Khoa Kỹ thuật Y sinh (BME)',
    'Khoa Toán - Tin',
    'Khoa Vật lý Kỹ thuật',
    'Viện Kinh tế & Quản lý (SEM)',
  ];

  const { errors: invalidRegistration, values: registration } = validateRegistration({ name, email, mssv, password });
  const validationErrors: FormErrors = { ...invalidRegistration };
  if (!confirmPassword) validationErrors.confirmPassword = 'confirmationRequired';
  else if (confirmPassword !== password) validationErrors.confirmPassword = 'confirmationMismatch';

  const fieldErrors: FormErrors = tab === 'register' && registrationSubmitted
    ? { ...serverFields, ...validationErrors }
    : {};

  function fieldAttributes(field: FormField) {
    const id = `auth-${field}`;
    const unresolvedConflict = legacyConflict && (field === 'email' || field === 'mssv');
    const describedBy = fieldErrors[field] || (field === 'password' && tab === 'register')
      ? `${id}-message`
      : unresolvedConflict ? 'auth-form-error' : undefined;
    return {
      id,
      name: field,
      'aria-invalid': Boolean(fieldErrors[field] || unresolvedConflict),
      'aria-describedby': describedBy,
    };
  }

  function fieldMessage(field: FormField) {
    const issue = fieldErrors[field];
    if (!issue && field !== 'password') return null;
    return (
      <p
        id={`auth-${field}-message`}
        className={`mt-1.5 text-xs ${issue ? 'text-red-700' : 'text-hust-text-muted'}`}
      >
        {t(issue ? issueLabels[issue] : 'registerPasswordHint')}
      </p>
    );
  }

  function clearServerField(field: RegistrationField) {
    setServerFields((previous) => ({ ...previous, [field]: undefined }));
    if ((field === 'email' || field === 'mssv') && legacyConflict) {
      setLegacyConflict(false);
      setErrorMsg('');
    }
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    setErrorMsg('');
    setLegacyConflict(false);
    setServerFields({});

    if (tab === 'register') {
      setRegistrationSubmitted(true);
      if (Object.keys(validationErrors).length) {
        focusInvalidField(form, validationErrors);
        return;
      }
    } else if (!email.trim() || !password) {
      setErrorMsg(language === 'vi' ? 'Vui lòng nhập email và mật khẩu.' : 'Please enter email and password.');
      return;
    }

    setSubmitting(true);
    try {
      if (tab === 'login') {
        await onLogin(email.trim(), password);
      } else {
        await onRegister({ ...registration, faculty });
      }
    } catch (error) {
      if (error instanceof RegistrationError && Object.keys(error.fields).length) {
        setServerFields(error.fields);
        focusInvalidField(form, error.fields);
      } else if (error instanceof RegistrationError && error.isConflict) {
        setLegacyConflict(true);
        setErrorMsg(t('registerIdentifiersInUse'));
        const emailInput = form.elements.namedItem('email');
        if (emailInput instanceof HTMLInputElement) requestAnimationFrame(() => emailInput.focus());
      } else {
        const fallback = language === 'vi' ? 'Yêu cầu thất bại. Vui lòng thử lại.' : 'Request failed. Please try again.';
        setErrorMsg(error instanceof Error ? error.message : fallback);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col justify-between selection:bg-[#B5121B]/20 select-none relative overflow-x-hidden">
      {/* Background ambient red glow and HUST Crest Watermark */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#B5121B]/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-[#D72638]/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -top-12 -right-12 opacity-5 pointer-events-none w-96 h-96 flex items-center justify-center">
        <HustOfficialLogo size="xl" />
      </div>

      {/* Top Navbar */}
      <header className="p-4 sm:px-8 flex items-center justify-between max-w-7xl mx-auto w-full z-10">
        <HustOfficialLogo size="sm" showWordmark={true} />
        <div className="flex items-center gap-3">
          <LanguageToggle />
        </div>
      </header>

      {/* Main Authentication Card */}
      <main className="flex-1 flex items-center justify-center p-4 z-10 my-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl shadow-gray-200/60 border border-[#E6E8ED] p-6 sm:p-8 relative overflow-hidden">
          {/* Top HUST Red Accent Gradient */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#D72638] via-[#B5121B] to-[#8F0D16]" />

          {/* Official HUST Emblem centered */}
          <div className="flex flex-col items-center justify-center mb-5 text-center">
            <div className="p-2.5 rounded-2xl bg-[#FFF0F1]/80 border border-[#B5121B]/25 mb-3 shadow-xs">
              <HustOfficialLogo size="lg" className="mx-auto" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#B5121B]/10 text-[#B5121B] text-[10px] font-bold tracking-wider uppercase border border-[#B5121B]/20 mb-1.5">
              <span>ĐẠI HỌC BÁCH KHOA HÀ NỘI</span>
            </div>
            <h1 className="text-xl font-black text-[#18202B] tracking-tight">
              {tab === 'login' ? t('loginTitle') : t('signUpBtn')}
            </h1>
            <p className="text-xs text-[#667085] mt-0.5 font-medium">
              HustMess • {t('loginSub')}
            </p>
          </div>

          {/* Tab Switcher Pills */}
          <div className="flex p-1 bg-[#F1F3F6] rounded-2xl text-xs font-semibold mb-5">
            <button
              disabled={submitting}
              onClick={() => {
                setTab('login');
                setErrorMsg('');
                setLegacyConflict(false);
                setRegistrationSubmitted(false);
                setServerFields({});
              }}
              className={`flex-1 py-2 rounded-xl transition-all ${
                tab === 'login'
                  ? 'bg-white text-[#B5121B] shadow-xs'
                  : 'text-[#667085] hover:text-[#18202B]'
              }`}
            >
              {t('signInBtn')}
            </button>
            <button
              disabled={submitting}
              onClick={() => {
                setTab('register');
                setErrorMsg('');
                setLegacyConflict(false);
                setRegistrationSubmitted(false);
                setServerFields({});
              }}
              className={`flex-1 py-2 rounded-xl transition-all ${
                tab === 'register'
                  ? 'bg-white text-[#B5121B] shadow-xs'
                  : 'text-[#667085] hover:text-[#18202B]'
              }`}
            >
              {t('signUpBtn')}
            </button>
          </div>

          {/* Error Message if any */}
          {errorMsg && (
            <div id="auth-form-error" role="alert" className="flex items-center gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs mb-4">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} noValidate={tab === 'register'} className="space-y-3.5">
            {tab === 'register' && (
              <>
                {/* Full name */}
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-[#18202B] mb-1">
                    {t('fullNameLabel')} *
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                    <input
                      {...fieldAttributes('name')}
                      type="text"
                      required
                      readOnly={submitting}
                      value={name}
                      onChange={(e) => { setName(e.target.value); clearServerField('name'); }}
                      placeholder="Nguyễn Văn A"
                      className={`w-full pl-10 pr-3.5 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white ${inputValidationStyles}`}
                    />
                  </div>
                  {fieldMessage('name')}
                </div>

                {/* MSSV / ID & Faculty */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="auth-mssv" className="block text-xs font-semibold text-[#18202B] mb-1">
                      {t('mssvLabel')} <span className="text-[#B5121B]">*</span>
                    </label>
                    <div className="relative">
                      <GraduationCap className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
                      <input
                        {...fieldAttributes('mssv')}
                        type="text"
                        required
                        readOnly={submitting}
                        value={mssv}
                        onChange={(e) => { setMssv(e.target.value); clearServerField('mssv'); }}
                        placeholder={t('mssvPlaceholder')}
                        className={`w-full pl-9 pr-2.5 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white font-mono ${inputValidationStyles}`}
                      />
                    </div>
                    {fieldMessage('mssv')}
                  </div>
                  <div>
                    <label htmlFor="auth-faculty" className="block text-xs font-semibold text-[#18202B] mb-1">
                      {t('facultyLabel')}
                    </label>
                    <select
                      id="auth-faculty"
                      disabled={submitting}
                      value={faculty}
                      onChange={(e) => setFaculty(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
                    >
                      {HUST_FACULTIES.map((fac) => (
                        <option key={fac} value={fac}>
                          {fac}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            {/* Email */}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-[#18202B] mb-1">
                {t('emailLabel')} *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                <input
                  {...fieldAttributes('email')}
                  type="email"
                  required
                  readOnly={submitting}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearServerField('email'); }}
                  placeholder={t('emailPlaceholder')}
                  className={`w-full pl-10 pr-3.5 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white ${inputValidationStyles}`}
                />
              </div>
              {fieldMessage('email')}
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="text-xs font-semibold text-[#18202B]">
                  {t('passwordLabel')} *
                </label>
                {tab === 'login' && (
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-[11px] font-medium text-[#B5121B] hover:underline"
                  >
                    {t('forgotPassword')}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                <input
                  {...fieldAttributes('password')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                  required
                  readOnly={submitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearServerField('password');
                  }}
                  placeholder="••••••••"
                  className={`w-full pl-10 pr-10 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white ${inputValidationStyles}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#18202B]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {tab === 'register' && fieldMessage('password')}
            </div>

            {/* Confirm Password in Register Mode */}
            {tab === 'register' && (
              <div>
                <label htmlFor="auth-confirmPassword" className="block text-xs font-semibold text-[#18202B] mb-1">
                  {t('confirmPasswordLabel')} *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                  <input
                    {...fieldAttributes('confirmPassword')}
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    readOnly={submitting}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full pl-10 pr-10 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white ${inputValidationStyles}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#18202B]"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldMessage('confirmPassword')}
              </div>
            )}

            {/* Remember Me */}
            {tab === 'login' && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="rememberMe"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-[#B5121B] rounded cursor-pointer"
                />
                <label
                  htmlFor="rememberMe"
                  className="text-xs text-[#667085] cursor-pointer select-none"
                >
                  {t('rememberMe')}
                </label>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-[#D72638] via-[#B5121B] to-[#8F0D16] text-white hover:opacity-95 shadow-md shadow-[#B5121B]/30 active:scale-[0.99] transition-all flex items-center justify-center gap-2 mt-4 cursor-pointer"
            >
              <span>{tab === 'login' ? t('signInBtn') : t('signUpBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 select-none animate-in fade-in zoom-in-95">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-[#E6E8ED] p-6 relative">
            <button
              onClick={() => {
                setShowForgotModal(false);
                setForgotSent(false);
              }}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#667085] hover:text-[#18202B]"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-base font-bold text-[#18202B] mb-1">
              {t('forgotPassword')}
            </h3>
            <p className="text-xs text-[#667085] mb-4">
              {language === 'vi'
                ? 'Nhập email sinh viên của bạn để nhận liên kết khôi phục mật khẩu.'
                : 'Enter your student email to receive a password reset link.'}
            </p>

            {forgotSent ? (
              <div className="p-4 rounded-2xl bg-green-50 border border-green-200 text-center">
                <CheckCircle2 className="w-8 h-8 text-green-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-green-800">
                  {language === 'vi' ? 'Đã gửi liên kết khôi phục!' : 'Reset link sent!'}
                </p>
                <p className="text-[11px] text-green-700 mt-1">
                  {language === 'vi'
                    ? 'Vui lòng kiểm tra hòm thư sinh viên của bạn.'
                    : 'Please check your student email inbox.'}
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (forgotEmail) setForgotSent(true);
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#18202B] mb-1">
                    {t('emailLabel')}
                  </label>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder={t('emailPlaceholder')}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-[#F7F8FA] border border-[#E6E8ED] focus:outline-none focus:border-[#B5121B] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#B5121B] text-white hover:bg-[#8F0D16] transition-colors cursor-pointer"
                >
                  {language === 'vi' ? 'Gửi liên kết khôi phục' : 'Send Reset Link'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="p-4 text-center text-xs text-[#667085] z-10">
        <p>HustMess — {t('tagline')}</p>
        <p className="text-[10px] mt-0.5 opacity-80">{t('universityName')} © 2025</p>
      </footer>
    </div>
  );
};
