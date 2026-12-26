import { ArrowLeft, Eye, EyeOff, Mail, Shield, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StoreSiteTexts } from '../types';
import { BrandLogo } from './BrandLogo';

export interface AuthActionResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  code?: string;
  message?: string;
}

interface LoginViewProps {
  initialMode?: 'signin' | 'signup';
  isSignedIn: boolean;
  isAdmin: boolean;
  emailVerified?: boolean;
  userEmail?: string;
  siteTexts: StoreSiteTexts;
  onSignInGoogle: () => Promise<AuthActionResult>;
  onSignInEmail: (email: string, password: string) => Promise<AuthActionResult>;
  onSignUpEmail: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  onResetPassword: (email: string) => Promise<AuthActionResult>;
  onResendVerification?: () => Promise<AuthActionResult>;
  onSwitchMode?: (mode: 'signin' | 'signup') => void;
  onSignOut: () => Promise<void>;
  onOpenAdmin: () => void;
  onBack: () => void;
  onGoAccount: () => void;
}

export function LoginView({
  initialMode = 'signin',
  isSignedIn,
  isAdmin,
  emailVerified = true,
  userEmail,
  siteTexts,
  onSignInGoogle,
  onSignInEmail,
  onSignUpEmail,
  onResetPassword,
  onResendVerification,
  onSwitchMode,
  onSignOut,
  onOpenAdmin,
  onBack,
  onGoAccount,
}: LoginViewProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setNotice('');
  }, [initialMode]);

  const busy = googleLoading || emailLoading;

  const switchTo = (next: 'signin' | 'signup' | 'forgot') => {
    setMode(next);
    setError('');
    setNotice('');
    if (next === 'signin' || next === 'signup') {
      onSwitchMode?.(next);
    }
  };

  const handleGoogleLogin = async () => {
    if (busy) return;
    setError('');
    setNotice('');
    setGoogleLoading(true);
    try {
      const res = await onSignInGoogle();
      if (!res.ok) {
        if (res.cancelled) {
          setNotice('Sign-in popup closed. You can try again anytime.');
        } else if (res.error) {
          setError(res.error);
        }
      }
    } catch {
      setError('Could not complete Google sign-in. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setEmailLoading(true);
      try {
        const res = await onResetPassword(cleanEmail);
        if (res.ok) {
          setNotice(
            res.message ||
              'Password reset email sent. Check your inbox (and spam folder) to set a new password.'
          );
        } else {
          setError(res.error || 'Could not send reset email.');
        }
      } finally {
        setEmailLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    setEmailLoading(true);
    try {
      const res =
        mode === 'signup'
          ? await onSignUpEmail(name.trim(), cleanEmail, password)
          : await onSignInEmail(cleanEmail, password);
      if (res.ok) {
        if (res.message) setNotice(res.message);
      } else {
        setError(res.error || 'Could not sign in. Please check your details.');
      }
    } finally {
      setEmailLoading(false);
    }
  };

  return (
    <section className="min-h-[calc(100vh-4rem)] grid grid-cols-1 lg:grid-cols-2">
      {/* Left obsidian panel framing the exact uploaded logo cleanly */}
      <div className="bg-black text-white flex flex-col items-center justify-center px-6 py-10 sm:py-16">
        <div className="w-full max-w-[260px] aspect-[1672/941] flex items-center justify-center">
          <BrandLogo variant="auth" />
        </div>
        <p className="mt-5 text-sm text-white/75 max-w-xs text-center leading-relaxed">
          {siteTexts.loginSideTagline}
        </p>
      </div>

      {/* Right ivory sign-in panel */}
      <div className="bg-[#FAF9F6] flex flex-col items-center justify-center px-5 sm:px-8 py-10 sm:py-16">
        <div className="w-full max-w-sm">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#5C564E] hover:text-[#111111] mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Shop</span>
          </button>

          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
            {isSignedIn && isAdmin
              ? 'Partner Admin Account'
              : isSignedIn
              ? 'You are signed in'
              : mode === 'signup'
              ? 'Create Account'
              : mode === 'forgot'
              ? 'Reset Password'
              : siteTexts.loginHeading}
          </h1>
          <p className="text-sm text-[#5C564E] mb-6 leading-relaxed">
            {isSignedIn && isAdmin
              ? `${userEmail || 'This email'} is registered as a Fashion 612 Admin email.`
              : isSignedIn
              ? 'Access your orders, saved addresses, and wishlist.'
              : mode === 'signup'
              ? 'Create a Fashion 612 account with your email or Google.'
              : mode === 'forgot'
              ? 'Enter your email address and we will send you a password reset link.'
              : siteTexts.loginSubtitle}
          </p>

          {isSignedIn && isAdmin ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full py-3.5 bg-black text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                <span>Open Partner Admin Panel</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2.5 border border-[#E6E2DA] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : isSignedIn ? (
            <div className="space-y-3">
              {!emailVerified && onResendVerification && (
                <div className="bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-2">
                  <p>
                    Please verify your email address (<strong>{userEmail}</strong>) to unlock full account sync and order history.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await onResendVerification();
                      if (res.ok) setNotice(res.message || 'Verification email sent.');
                      else setError(res.error || 'Could not send verification email.');
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold underline cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Resend verification email</span>
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={onGoAccount}
                className="w-full py-3.5 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
              >
                Go to My Account
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2.5 border border-[#E6E2DA] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {mode !== 'forgot' && (
                <div className="grid grid-cols-2 border border-[#E6E2DA] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => switchTo('signin')}
                    className={`py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'signin' ? 'bg-black text-white' : 'text-[#5C564E] hover:text-[#111111]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTo('signup')}
                    className={`py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'signup' ? 'bg-black text-white' : 'text-[#5C564E] hover:text-[#111111]'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-[#111111] mb-1">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-[#111111] mb-1">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="auth-password" className="block text-xs font-medium text-[#111111]">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => switchTo('forgot')}
                          className="text-[11px] text-[#A68232] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                        className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 pr-10 text-sm focus:outline-none focus:border-[#111111]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C564E] hover:text-[#111111] p-1 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                >
                  {emailLoading
                    ? mode === 'forgot'
                      ? 'Sending reset link...'
                      : mode === 'signup'
                      ? 'Creating account...'
                      : 'Signing in...'
                    : mode === 'forgot'
                    ? 'Send Reset Link'
                    : mode === 'signup'
                    ? 'Create Account'
                    : 'Sign In'}
                </button>

                {mode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => switchTo('signin')}
                    className="w-full py-2 text-xs font-medium text-[#5C564E] hover:text-[#111111] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>

              {mode !== 'forgot' && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-[#E6E2DA]" />
                    <span className="px-3 text-[11px] uppercase tracking-wider text-[#5C564E]">or</span>
                    <div className="flex-1 border-t border-[#E6E2DA]" />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleLogin}
                    className="w-full py-3 px-4 bg-white border border-[#111111] text-[#111111] text-sm font-semibold flex items-center justify-center gap-3 hover:bg-[#F3F1EC] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.73h5.26c-.23 1.24-.92 2.29-1.96 2.99v2.48h3.17c1.86-1.71 2.93-4.23 2.93-7.2 0-.68-.06-1.34-.22-2z"
                      />
                      <path
                        fill="currentColor"
                        d="M12.17 22c2.65 0 4.87-.88 6.49-2.38l-3.17-2.48c-.88.59-2 .94-3.32.94-2.55 0-4.71-1.72-5.48-4.04H3.42v2.55C5.03 19.79 8.34 22 12.17 22z"
                      />
                      <path
                        fill="currentColor"
                        d="M6.69 14.04A5.99 5.99 0 0 1 6.38 12c0-.71.12-1.4.31-2.04V7.41H3.42A9.99 9.99 0 0 0 2.17 12c0 1.61.39 3.14 1.25 4.59l3.27-2.55z"
                      />
                      <path
                        fill="currentColor"
                        d="M12.17 5.92c1.44 0 2.73.5 3.75 1.47l2.81-2.81C17.04 2.99 14.82 2 12.17 2 8.34 2 5.03 4.21 3.42 7.41l3.27 2.55c.77-2.32 2.93-4.04 5.48-4.04z"
                      />
                    </svg>
                    <span>{googleLoading ? 'Signing in…' : 'Continue with Google'}</span>
                  </button>
                </>
              )}

              <p className="text-[11px] text-[#5C564E] text-center pt-1">
                You can also place Cash on Delivery orders as a guest without creating an account.
              </p>
            </div>
          )}

          {notice && (
            <p className="mt-4 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2.5 leading-relaxed break-words">
              {notice}
            </p>
          )}

          {error && (
            <p className="mt-4 text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2.5 leading-relaxed break-words">
              {error}
            </p>
          )}

          <div className="mt-7 pt-5 border-t border-[#E6E2DA] flex items-start gap-2.5 text-xs text-[#5C564E] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
            <p>{siteTexts.loginFooterNote}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
