export const MIN_REGISTER_PASSWORD_LENGTH = 8;
const MAX_REGISTER_PASSWORD_BYTES = 72;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const registrationIssues = {
  name: ['nameRequired'],
  email: ['emailRequired', 'emailInvalid', 'emailInUse'],
  mssv: ['mssvRequired', 'mssvInUse'],
  password: ['passwordRequired', 'passwordTooShort', 'passwordTooLong'],
} as const;

export type RegistrationField = keyof typeof registrationIssues;
export type RegistrationIssue = (typeof registrationIssues)[RegistrationField][number];
export type RegistrationErrors = Partial<Record<RegistrationField, RegistrationIssue>>;

export function readRegistrationErrors(body: unknown): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (typeof body !== 'object' || body === null) return errors;
  const values = body as Record<string, unknown>;
  for (const field of Object.keys(registrationIssues) as RegistrationField[]) {
    const value = values[field];
    const codes: readonly string[] = registrationIssues[field];
    if (typeof value === 'string' && codes.includes(value)) errors[field] = value as RegistrationIssue;
  }
  return errors;
}

export function validateRegistration(input: Partial<Record<RegistrationField, unknown>>) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const mssv = typeof input.mssv === 'string' ? input.mssv.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const errors: RegistrationErrors = {};

  if (!name) errors.name = 'nameRequired';
  if (!email) errors.email = 'emailRequired';
  else if (!emailPattern.test(email)) errors.email = 'emailInvalid';
  if (!mssv) errors.mssv = 'mssvRequired';
  if (!password) errors.password = 'passwordRequired';
  else if (password.length < MIN_REGISTER_PASSWORD_LENGTH) errors.password = 'passwordTooShort';
  else if (new TextEncoder().encode(password).length > MAX_REGISTER_PASSWORD_BYTES) errors.password = 'passwordTooLong';

  return { values: { name, email, mssv, password }, errors };
}
