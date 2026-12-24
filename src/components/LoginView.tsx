import { ArrowLeft, Shield, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { StoreSiteTexts } from '../types';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  userEmail?: string;
  siteTexts: StoreSiteTexts;
  externalError?: string;
  onSignInGoogle: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string; code?: string }>;
  onSignInRedirect: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenAdmin: () => void;
  onBack: () => void;
  onGoAccount: () => void;
}

export function LoginView({
  isSignedIn,
  isAdmin,
  userEmail,
  siteTexts,
  externalError,
  onSignInGoogle,
  onSignInRedirect,
  onSignOut,
  onOpenAdmin,
  onBack,
  onGoAccount,
}: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');

  const handleLogin = async () => {
    if (loading) return;
    setError('');
    setErrorCode('');
    setLoading(true);
    try {
      const res = await onSignInGoogle();
      if (!res.ok) {
        if (res.error) setError(res.error);
        if (res.code) setErrorCode(res.code);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRedirect = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await onSignInRedirect();
    } finally {
      setLoading(false);
    }
  };

  const shownError = error || externalError || '';

  return (
    <section className="min-h-[calc(100vh-4rem)] grid grid-cols-1 lg:grid-cols-2">
      {/* Left obsidian panel framing the exact uploaded logo seamlessly */}
      <div className="bg-black text-white flex flex-col items-center justify-center px-6 py-12 sm:py-20">
        <BrandLogo variant="auth" />
        <p className="mt-6 text-sm text-white/70 max-w-xs text-center leading-relaxed">
          {siteTexts.loginSideTagline}
        </p>
      </div>

      {/* Right ivory sign-in panel */}
      <div className="bg-[#FAF9F6] flex flex-col items-center justify-center px-6 py-12 sm:py-20">
        <div className="w-full max-w-sm">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#5C564E] hover:text-[#111111] mb-8 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Collection</span>
          </button>

          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
            {isSignedIn && isAdmin
              ? 'Partner Admin Account'
              : isSignedIn
              ? 'You are signed in'
              : siteTexts.loginHeading}
          </h1>
          <p className="text-sm text-[#5C564E] mb-8 leading-relaxed">
            {isSignedIn && isAdmin
              ? `${userEmail || 'This email'} is registered as a Fashion 612 Admin email. Admin accounts can only access the Partner Admin panel and cannot be used for customer shopping or orders.`
              : isSignedIn
              ? 'Access your order history, saved shipping details, and wishlist.'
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
                Sign Out &amp; Use a Customer Account
              </button>
            </div>
          ) : isSignedIn ? (
            <button
              type="button"
              onClick={onGoAccount}
              className="w-full py-3.5 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
            >
              Go to My Profile
            </button>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={handleLogin}
                className="w-full py-3.5 px-4 bg-black text-white text-sm font-semibold flex items-center justify-center gap-3 hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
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
                <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              {errorCode !== 'auth/unauthorized-domain' && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRedirect}
                  className="w-full py-2.5 px-4 border border-[#E6E2DA] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer disabled:opacity-60"
                >
                  Popup blocked on phone? Use Redirect Sign-In
                </button>
              )}

              <p className="text-[11px] text-[#5C564E] text-center pt-1">
                Partner Admins: sign in with your authorized partner email to open the Admin panel automatically. Admin emails cannot shop on the customer side.
              </p>
            </div>
          )}

          {shownError && (
            <p className="mt-4 text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2.5 leading-relaxed break-words">
              {shownError}
            </p>
          )}

          <div className="mt-8 pt-6 border-t border-[#E6E2DA] flex items-start gap-2.5 text-xs text-[#5C564E] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
            <p>{siteTexts.loginFooterNote}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
