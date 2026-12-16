import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFirebaseAuthError,
  isValidAuthEmail,
  normalizeAuthEmail,
  validateForgotPasswordForm,
  validateLoginForm,
  validateSignupForm,
} from './authFormLogic';

test('normalizeAuthEmail and isValidAuthEmail validate standard emails', () => {
  assert.equal(normalizeAuthEmail('  Maya@Example.COM '), 'maya@example.com');
  assert.equal(isValidAuthEmail('maya@example.com'), true);
  assert.equal(isValidAuthEmail('invalid-email'), false);
  assert.equal(isValidAuthEmail('a@b'), false);
});

test('validateLoginForm catches invalid email and empty password', () => {
  const bad = validateLoginForm({ email: 'not-an-email', password: '' });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.password);

  const good = validateLoginForm({ email: ' User@Mail.com ', password: 'secret123' });
  assert.equal(good.valid, true);
  assert.equal(good.email, 'user@mail.com');
  assert.deepEqual(good.errors, {});
});

test('validateSignupForm enforces display name, email, 6+ char password, confirmation, and 18+ gate', () => {
  const bad = validateSignupForm({
    displayName: 'A',
    email: 'bad',
    password: '123',
    confirmPassword: '456',
    ageConfirmed: false,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.displayName);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.password);
  assert.ok(bad.errors.confirmPassword);
  assert.ok(bad.errors.ageConfirmed);

  const good = validateSignupForm({
    displayName: 'Purnima Shrestha',
    email: 'purnima@example.com',
    password: 'password123',
    confirmPassword: 'password123',
    ageConfirmed: true,
  });
  assert.equal(good.valid, true);
  assert.equal(good.displayName, 'Purnima Shrestha');
  assert.deepEqual(good.errors, {});
});

test('validateForgotPasswordForm and formatFirebaseAuthError return clear messages', () => {
  assert.equal(validateForgotPasswordForm('').valid, false);
  assert.equal(validateForgotPasswordForm('user@example.com').valid, true);

  assert.match(
    formatFirebaseAuthError({ code: 'auth/wrong-password' }, 'Fallback'),
    /Incorrect email or password/,
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }, 'Fallback'),
    /Email\/Password sign-in needs to be enabled/,
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/email-already-in-use' }, 'Fallback'),
    /already exists/,
  );
});
