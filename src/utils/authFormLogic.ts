export type AuthViewMode = 'login' | 'signup' | 'forgot';

export interface LoginValidationInput {
  email: string;
  password: string;
}

export interface SignupValidationInput {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
  ageConfirmed: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAuthEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidAuthEmail(raw: string): boolean {
  const email = normalizeAuthEmail(raw);
  return email.length >= 5 && email.length <= 254 && EMAIL_PATTERN.test(email);
}

export function validateLoginForm(input: LoginValidationInput): {
  valid: boolean;
  email: string;
  errors: Record<string, string>;
} {
  const email = normalizeAuthEmail(input.email);
  const errors: Record<string, string> = {};

  if (!isValidAuthEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!input.password) {
    errors.password = 'Please enter your password.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    email,
    errors,
  };
}

export function validateSignupForm(input: SignupValidationInput): {
  valid: boolean;
  email: string;
  displayName: string;
  errors: Record<string, string>;
} {
  const email = normalizeAuthEmail(input.email);
  const displayName = input.displayName.trim();
  const errors: Record<string, string> = {};

  if (displayName.length < 2 || displayName.length > 28) {
    errors.displayName = 'Display name must be between 2 and 28 characters.';
  }
  if (!isValidAuthEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (input.password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }
  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  if (!input.ageConfirmed) {
    errors.ageConfirmed = 'Please confirm you are 18 years or older.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    email,
    displayName,
    errors,
  };
}

export function validateForgotPasswordForm(rawEmail: string): {
  valid: boolean;
  email: string;
  error?: string;
} {
  const email = normalizeAuthEmail(rawEmail);
  if (!isValidAuthEmail(email)) {
    return {
      valid: false,
      email,
      error: 'Enter the email address for your account to receive a reset link.',
    };
  }
  return { valid: true, email };
}

export function formatFirebaseAuthError(error: unknown, fallback: string): string {
  const code = (error as { code?: string })?.code ?? '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Incorrect email or password. Try again or use Forgot password.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Log in or reset your password instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Wait a minute and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in needs to be enabled in Firebase Console (Authentication -> Sign-in method -> Email/Password).';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled before finishing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This app domain is not yet authorized in Firebase Authentication.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Firebase. Check your connection and try again.';
  }
  if (rawMessage && !rawMessage.startsWith('{')) {
    return rawMessage;
  }
  return fallback;
}
