import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { OrbitLogo } from './OrbitLogo';
import { PWAInstallButton } from './PWAInstallButton';
import type { AuthAccountInfo } from '../types';
import {
  validateForgotPasswordForm,
  validateLoginForm,
  validateSignupForm,
  type AuthViewMode,
} from '../utils/authFormLogic';

interface AuthViewProps {
  authUser: AuthAccountInfo | null;
  authBusy: boolean;
  authError: string | null;
  initialMode?: AuthViewMode;
  canReturnToApp?: boolean;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ verificationSent: boolean } | void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onContinueGuest: () => void;
  onBackToApp?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  authUser,
  authBusy,
  authError,
  initialMode = 'login',
  canReturnToApp = false,
  onEmailSignIn,
  onEmailSignUp,
  onSendPasswordReset,
  onGoogleSignIn,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onContinueGuest,
  onBackToApp,
}) => {
  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const switchMode = (nextMode: AuthViewMode) => {
    setMode(nextMode);
    setFieldErrors({});
    setStatusMessage(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setPassword('');
    setConfirmPassword('');
    if (nextMode !== 'forgot') {
      setResetSentTo(null);
    }
  };

  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusMessage(null);
    const check = validateLoginForm({ email, password });
    if (!check.valid) {
      setFieldErrors(check.errors);
      return;
    }
    setFieldErrors({});
    await onEmailSignIn(check.email, password);
  };

  const handleSignupSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusMessage(null);
    const check = validateSignupForm({
      displayName,
      email,
      password,
      confirmPassword,
      ageConfirmed,
    });
    if (!check.valid) {
      setFieldErrors(check.errors);
      return;
    }
    setFieldErrors({});
    await onEmailSignUp(check.email, password, check.displayName);
  };

  const handleForgotSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusMessage(null);
    setResetSentTo(null);
    const check = validateForgotPasswordForm(email);
    if (!check.valid) {
      setFieldErrors({ email: check.error || 'Please enter a valid email address.' });
      return;
    }
    setFieldErrors({});
    try {
      await onSendPasswordReset(check.email);
      setResetSentTo(check.email);
    } catch {
      // Error surfaced via authError prop
    }
  };

  const unverifiedEmailUser = Boolean(authUser && !authUser.emailVerified);

  return (
    <div className="min-h-screen bg-[#F8F7FC] text-[#201C2B] flex flex-col">
      <header className="w-full border-b border-[#E7E3F3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <OrbitLogo />
          <div className="flex items-center gap-3.5">
            <PWAInstallButton compact />
            {canReturnToApp && onBackToApp ? (
              <button
                type="button"
                onClick={onBackToApp}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to app
              </button>
            ) : (
              !unverifiedEmailUser && (
                <button
                  type="button"
                  onClick={onContinueGuest}
                  className="inline-flex min-h-[40px] items-center rounded-xl px-3.5 text-sm font-semibold text-[#6C4CF1] hover:bg-[#F3F0FF] whitespace-nowrap"
                >
                  Local preview
                </button>
              )
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C4CF1]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Global social circle · 18+
            </p>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-[#201C2B] sm:text-4xl">
              {unverifiedEmailUser
                ? 'Verify your email to unlock your account'
                : mode === 'signup'
                  ? 'Create your MastiLoop account'
                  : mode === 'forgot'
                    ? 'Reset your password'
                    : 'Log in to MastiLoop'}
            </h1>
            <p className="text-[15px] leading-relaxed text-[#716D7D]">
              {unverifiedEmailUser
                ? 'One quick confirmation keeps friend requests, chats, and voice/video calls safe across all devices.'
                : mode === 'signup'
                  ? 'Pick your ID and password to connect with friends, play quick mini-games, and call from anywhere.'
                  : mode === 'forgot'
                    ? 'Enter the email address linked to your account and we will send you a password reset link.'
                    : 'Sign in with your email and password or Google account. You can log out and switch accounts anytime.'}
            </p>
            <div className="hidden lg:block rounded-2xl border border-[#E7E3F3] bg-white p-4 space-y-2 text-sm text-[#524E5E]">
              <p className="font-semibold text-[#201C2B]">Easy account switching</p>
              <p className="text-xs leading-relaxed text-[#716D7D]">
                Create multiple accounts with separate IDs and passwords or Google logins, log out cleanly, and send friend requests between accounts.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-xs sm:p-8">
              {unverifiedEmailUser && authUser ? (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-[#DDD7EE] bg-[#F8F7FC] p-4 space-y-1.5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-[#201C2B]">
                      <Mail className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                      Verification link sent
                    </p>
                    <p className="text-sm text-[#524E5E] break-words">
                      Open the inbox for <span className="font-semibold text-[#201C2B]">{authUser.email}</span> and click the verification link (check Spam if needed).
                    </p>
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#F5C2C4] bg-[#FFF5F5] px-4 py-3 text-sm font-medium text-[#B4232A]"
                    >
                      {authError}
                    </div>
                  )}

                  {statusMessage && (
                    <div
                      role="status"
                      className="rounded-xl border border-[#CBEEDA] bg-[#F1FBF6] px-4 py-3 text-sm font-medium text-[#175B40]"
                    >
                      {statusMessage}
                    </div>
                  )}

                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void onRefreshVerification()}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 text-[15px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 transition-colors"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      {authBusy ? 'Checking…' : "I've verified — Continue"}
                    </button>

                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        setStatusMessage(null);
                        void onResendVerification().then(() => {
                          setStatusMessage(
                            `Fresh verification email sent to ${authUser.email || 'your email'}.`,
                          );
                        });
                      }}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60 transition-colors"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Resend verification email
                    </button>

                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void onSignOut()}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#F2D3D5] bg-[#FFF8F8] px-5 text-sm font-semibold text-[#B4232A] hover:bg-[#FFEDED] disabled:opacity-60 transition-colors"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Log out / Use another account
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {mode === 'login' && (
                    <form onSubmit={(e) => void handleLoginSubmit(e)} noValidate className="space-y-4">
                      <div>
                        <label
                          htmlFor="auth-login-email"
                          className="block text-sm font-semibold text-[#201C2B]"
                        >
                          Email ID
                        </label>
                        <input
                          id="auth-login-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="mt-1.5 min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white px-4 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs font-medium text-[#D93D43]">
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="auth-login-password"
                            className="block text-sm font-semibold text-[#201C2B]"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-xs font-semibold text-[#6C4CF1] hover:underline underline-offset-2"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative mt-1.5">
                          <input
                            id="auth-login-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white pl-4 pr-12 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {fieldErrors.password && (
                          <p className="mt-1 text-xs font-medium text-[#D93D43]">
                            {fieldErrors.password}
                          </p>
                        )}
                      </div>

                      {authError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-[#F5C2C4] bg-[#FFF5F5] px-4 py-3 text-sm font-medium text-[#B4232A]"
                        >
                          {authError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 text-[15px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 transition-colors"
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        {authBusy ? 'Logging in…' : 'Log in'}
                      </button>

                      <div className="relative py-1">
                        <div className="absolute inset-0 flex items-center" aria-hidden="true">
                          <div className="w-full border-t border-[#EFEBF9]" />
                        </div>
                        <div className="relative flex justify-center">
                          <span className="bg-white px-3 text-xs font-medium text-[#716D7D]">
                            or
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void onGoogleSignIn()}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#6C4CF1] bg-[#F3F0FF] px-5 text-[15px] font-semibold text-[#6C4CF1] hover:bg-[#E8E2FF] disabled:opacity-60 transition-colors"
                      >
                        Continue with Google
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-sm text-[#524E5E]">
                        <span>New to MastiLoop?</span>
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#6C4CF1] hover:underline underline-offset-2"
                        >
                          <UserPlus className="h-4 w-4" aria-hidden="true" />
                          Create an account
                        </button>
                      </div>
                    </form>
                  )}

                  {mode === 'signup' && (
                    <form onSubmit={(e) => void handleSignupSubmit(e)} noValidate className="space-y-4">
                      <div>
                        <label
                          htmlFor="auth-signup-name"
                          className="block text-sm font-semibold text-[#201C2B]"
                        >
                          Display name
                        </label>
                        <input
                          id="auth-signup-name"
                          type="text"
                          autoComplete="name"
                          maxLength={28}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="e.g. Aarav"
                          className="mt-1.5 min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white px-4 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                        />
                        {fieldErrors.displayName && (
                          <p className="mt-1 text-xs font-medium text-[#D93D43]">
                            {fieldErrors.displayName}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="auth-signup-email"
                          className="block text-sm font-semibold text-[#201C2B]"
                        >
                          Email ID
                        </label>
                        <input
                          id="auth-signup-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="mt-1.5 min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white px-4 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs font-medium text-[#D93D43]">
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="auth-signup-password"
                            className="block text-sm font-semibold text-[#201C2B]"
                          >
                            Password
                          </label>
                          <div className="relative mt-1.5">
                            <input
                              id="auth-signup-password"
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Min 6 characters"
                              className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white pl-4 pr-11 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          {fieldErrors.password && (
                            <p className="mt-1 text-xs font-medium text-[#D93D43]">
                              {fieldErrors.password}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="auth-signup-confirm"
                            className="block text-sm font-semibold text-[#201C2B]"
                          >
                            Confirm password
                          </label>
                          <div className="relative mt-1.5">
                            <input
                              id="auth-signup-confirm"
                              type={showConfirmPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter password"
                              className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white pl-4 pr-11 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((prev) => !prev)}
                              aria-label={
                                showConfirmPassword
                                  ? 'Hide confirm password'
                                  : 'Show confirm password'
                              }
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                            >
                              {showConfirmPassword ? (
                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          {fieldErrors.confirmPassword && (
                            <p className="mt-1 text-xs font-medium text-[#D93D43]">
                              {fieldErrors.confirmPassword}
                            </p>
                          )}
                        </div>
                      </div>

                      <label
                        className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors ${
                          ageConfirmed
                            ? 'border-[#2BAE7B] bg-[#F1FBF6]'
                            : fieldErrors.ageConfirmed
                              ? 'border-[#D93D43] bg-[#FFF5F5]'
                              : 'border-[#E7E3F3] bg-[#F8F7FC]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={ageConfirmed}
                          onChange={(e) => setAgeConfirmed(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#6C4CF1]"
                        />
                        <span className="font-medium text-[#201C2B]">
                          I confirm I am 18 years or older.
                        </span>
                      </label>
                      {fieldErrors.ageConfirmed && (
                        <p className="-mt-2 text-xs font-medium text-[#D93D43]">
                          {fieldErrors.ageConfirmed}
                        </p>
                      )}

                      {authError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-[#F5C2C4] bg-[#FFF5F5] px-4 py-3 text-sm font-medium text-[#B4232A]"
                        >
                          {authError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 text-[15px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 transition-colors"
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        {authBusy ? 'Creating account…' : 'Create account'}
                      </button>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void onGoogleSignIn()}
                        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60 transition-colors"
                      >
                        Continue with Google
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm text-[#524E5E]">
                        <span>Already have an account?</span>
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="font-semibold text-[#6C4CF1] hover:underline underline-offset-2"
                        >
                          Log in
                        </button>
                      </div>
                    </form>
                  )}

                  {mode === 'forgot' && (
                    <form onSubmit={(e) => void handleForgotSubmit(e)} noValidate className="space-y-4">
                      <div>
                        <label
                          htmlFor="auth-forgot-email"
                          className="block text-sm font-semibold text-[#201C2B]"
                        >
                          Account email ID
                        </label>
                        <input
                          id="auth-forgot-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="mt-1.5 min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-white px-4 text-[15px] text-[#201C2B] placeholder:text-[#9A95A8] focus:border-[#6C4CF1] focus:outline-none"
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs font-medium text-[#D93D43]">
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>

                      {resetSentTo && (
                        <div
                          role="status"
                          className="flex items-start gap-2.5 rounded-xl border border-[#CBEEDA] bg-[#F1FBF6] px-4 py-3 text-sm text-[#175B40]"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            Password reset link sent to <span className="font-semibold">{resetSentTo}</span>. Check your inbox and spam folder, then log in with your new password.
                          </span>
                        </div>
                      )}

                      {authError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-[#F5C2C4] bg-[#FFF5F5] px-4 py-3 text-sm font-medium text-[#B4232A]"
                        >
                          {authError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 text-[15px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 transition-colors"
                      >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                        {authBusy ? 'Sending reset link…' : 'Send reset link'}
                      </button>

                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] transition-colors"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Back to Log in
                      </button>
                    </form>
                  )}

                  <div className="mt-5 border-t border-[#EFEBF9] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#716D7D]">
                    <span>Want to explore without signing in?</span>
                    <button
                      type="button"
                      onClick={onContinueGuest}
                      className="font-semibold text-[#524E5E] underline underline-offset-2 hover:text-[#201C2B]"
                    >
                      Continue in local preview
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
