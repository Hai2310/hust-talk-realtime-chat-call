import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIN_REGISTER_PASSWORD_LENGTH, readRegistrationErrors, validateRegistration } from '../shared/registration';

const valid = { name: ' An ', email: 'AN@Example.com ', mssv: '20201234', password: 'matkhau-dai' };

test('valid input is trimmed and the email lower-cased', () => {
  const { values, errors } = validateRegistration(valid);
  assert.deepEqual(errors, {});
  assert.equal(values.name, 'An');
  assert.equal(values.email, 'an@example.com');
});

test('each bad field reports its own code', () => {
  const { errors } = validateRegistration({ name: '', email: 'khong-hop-le', mssv: '', password: 'ngan' });
  assert.deepEqual(errors, {
    name: 'nameRequired',
    email: 'emailInvalid',
    mssv: 'mssvRequired',
    password: 'passwordTooShort',
  });
  assert.ok(MIN_REGISTER_PASSWORD_LENGTH >= 8);
});

test('only known codes survive when reading a server response', () => {
  assert.deepEqual(readRegistrationErrors({ email: 'emailInUse', name: '<script>', password: 42 }), { email: 'emailInUse' });
  assert.deepEqual(readRegistrationErrors(null), {});
});
