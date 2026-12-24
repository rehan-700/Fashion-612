import { ChevronDown, ChevronUp, LogOut, Shield, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { INDIAN_STATES } from '../constants';
import { StoreSiteTexts, UserProfile } from '../types';
import {
  isValidIndianPhone,
  isValidIndianPincode,
  normalizePhoneDigits,
} from '../utils/commerce';
import { upsertUserProfile } from '../services/store';
import { BrandLogo } from './BrandLogo';

interface AuthOnboardingGateProps {
  open: boolean;
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  profile: UserProfile | null;
  profileReady: boolean;
  siteTexts: StoreSiteTexts;
  intentMessage?: string;
  externalError?: string;
  onDismiss: () => void;
  onOpenAdmin: () => void;
  onSignInGoogle: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string; code?: string }>;
  onSignInRedirect: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCompleted: (updated: UserProfile) => void;
}

export function isOnboardingComplete(profile: UserProfile | null): boolean {
  if (!profile) return false;
  return Boolean(
    (profile.displayName || '').trim().length >= 2 &&
      isValidIndianPhone(profile.phone || '') &&
      (profile.address || '').trim().length >= 6 &&
      (profile.city || '').trim().length >= 2 &&
      isValidIndianPincode(profile.pincode || '') &&
      profile.termsAccepted === true
  );
}

export function AuthOnboardingGate({
  open,
  authReady,
  user,
  isAdmin,
  profile,
  profileReady,
  siteTexts,
  intentMessage = '',
  externalError = '',
  onDismiss,
  onOpenAdmin,
  onSignInGoogle,
  onSignInRedirect,
  onSignOut,
  onCompleted,
}: AuthOnboardingGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authErrorCode, setAuthErrorCode] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTermsDetail, setShowTermsDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (user && !isAdmin) {
      setDisplayName(profile?.displayName || user.displayName || '');
      setPhone(profile?.phone || '');
      setAddress(profile?.address || '');
      setCity(profile?.city || '');
      setStateName(profile?.state || 'Maharashtra');
      setPincode(profile?.pincode || '');
      setTermsAccepted(Boolean(profile?.termsAccepted));
    }
  }, [user, isAdmin, profile]);

  const needsSignIn = !user;
  const needsAdminNotice = Boolean(user && profileReady && isAdmin);
  const needsOnboarding = Boolean(user && profileReady && !isAdmin && !isOnboardingComplete(profile));
  const shouldShow =
    open &&
    (
      !authReady ||
      needsSignIn ||
      !profileReady ||
      needsAdminNotice ||
      needsOnboarding
    );

  useEffect(() => {
    if (!shouldShow) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (needsSignIn || needsAdminNotice)) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [shouldShow, needsSignIn, needsAdminNotice, onDismiss]);

  if (!shouldShow) return null;

  const displayedAuthError = authError || externalError;
  const canDismiss = !user || isAdmin || !authReady;

  const handleSaveOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isAdmin) return;
    setFormError('');

    if (displayName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!isValidIndianPhone(phone)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (address.trim().length < 6) {
      setFormError('Please enter your complete delivery address.');
      return;
    }
    if (city.trim().length < 2) {
      setFormError('Please enter your city.');
      return;
    }
    if (!isValidIndianPincode(pincode)) {
      setFormError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    if (!termsAccepted) {
      setFormError(
        'Please tick the Terms & Conditions checkbox to confirm your details are used strictly for your orders.'
      );
      return;
    }

    setSaving(true);
    const cleanedPhone = normalizePhoneDigits(phone);
    try {
      await upsertUserProfile(user, {
        displayName: displayName.trim(),
        phone: cleanedPhone,
        address: address.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        termsAccepted: true,
      });
      onCompleted({
        userId: user.uid,
        email: (user.email || '').toLowerCase(),
        displayName: displayName.trim(),
        phone: cleanedPhone,
        address: address.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        termsAccepted: true,
        termsAcceptedAt: profile?.termsAcceptedAt || new Date(),
        createdAt: profile?.createdAt || new Date(),
      });
    } catch {
      setFormError('Could not save your details right now. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={
        needsAdminNotice
          ? 'Admin account notice'
          : !user
          ? 'Sign in to Fashion 612'
          : 'Complete your Fashion 612 profile'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget && canDismiss) {
          onDismiss();
        }
      }}
    >
      <div className="w-full max-w-md bg-[#FAF9F6] shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Brand Header with Close button for browsing freely */}
        <div className="relative shrink-0 bg-black px-5 py-4 flex items-center justify-center border-b border-white/10">
          <BrandLogo variant="header" />
          {canDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-white/80 hover:text-[#DFBE6F] cursor-pointer"
              aria-label="Close sign-in popup and explore website"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-[#DFBE6F] px-2 py-1 cursor-pointer"
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {!authReady || (user && !profileReady) ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-7 h-7 border-2 border-[#C9A24B] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-[#5C564E]">
                {!authReady ? 'Preparing Fashion 612...' : 'Loading your account details...'}
              </p>
              {!authReady && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="mt-2 px-4 py-2 text-xs text-[#5C564E] underline cursor-pointer"
                >
                  Explore Collection
                </button>
              )}
            </div>
          ) : needsAdminNotice ? (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 mx-auto bg-black text-[#DFBE6F] flex items-center justify-center">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#A68232] mb-1">
                  Separate Admin Account
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#111111]">
                  Partner Admin Account Detected
                </h2>
                <p className="text-xs text-[#5C564E] leading-relaxed mt-2">
                  <strong className="text-[#111111]">{user?.email}</strong> is registered as a Fashion 612 Admin email. Admin emails can only be used in the Partner Admin panel and cannot be used to shop or place orders on the customer side.
                </p>
              </div>
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onDismiss();
                    onOpenAdmin();
                  }}
                  className="w-full py-3 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                >
                  Open Partner Admin Panel
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-2.5 border border-[#E6E2DA] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                >
                  Sign Out &amp; Use a Customer Email
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="w-full py-2 text-xs text-[#5C564E] hover:text-[#111111] cursor-pointer"
                >
                  Close &amp; Browse Storefront
                </button>
              </div>
            </div>
          ) : !user ? (
            <div className="text-center space-y-4">
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#A68232] mb-1">
                  Since 2026
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#111111]">
                  {siteTexts.loginHeading}
                </h2>
                <p className="text-xs text-[#5C564E] leading-relaxed mt-2">
                  {intentMessage ||
                    'Sign in to save orders and buy directly. Or close this window to explore our collection freely first.'}
                </p>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={async () => {
                  setAuthError('');
                  setAuthErrorCode('');
                  setSigningIn(true);
                  try {
                    const res = await onSignInGoogle();
                    if (!res.ok) {
                      if (res.error) setAuthError(res.error);
                      if (res.code) setAuthErrorCode(res.code);
                    }
                  } finally {
                    setSigningIn(false);
                  }
                }}
                className="w-full py-3.5 px-5 bg-black text-white text-sm font-semibold flex items-center justify-center gap-3 hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1H12v2.9h5.35c-.25 1.5-1.75 4.4-5.35 4.4-3.2 0-5.85-2.65-5.85-5.9s2.65-5.9 5.85-5.9c1.85 0 3.05.8 3.75 1.45l2.55-2.45C16.7 4.1 14.55 3.1 12 3.1 7.05 3.1 3 7.15 3 12.1s4.05 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.6-.05-1.05-.15-1.5l.85.3Z"
                  />
                </svg>
                <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
              </button>

              {authErrorCode !== 'auth/unauthorized-domain' && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={async () => {
                    setAuthError('');
                    setSigningIn(true);
                    try {
                      await onSignInRedirect();
                    } finally {
                      setSigningIn(false);
                    }
                  }}
                  className="w-full py-2.5 border border-[#E6E2DA] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer disabled:opacity-60"
                >
                  Popup blocked on phone? Use Redirect Sign-In
                </button>
              )}

              <button
                type="button"
                onClick={onDismiss}
                className="w-full py-2.5 text-xs font-semibold text-[#5C564E] hover:text-[#111111] border border-transparent hover:border-[#E6E2DA] transition-colors cursor-pointer"
              >
                Explore Without Signing In
              </button>

              {displayedAuthError && (
                <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2 text-left leading-relaxed break-words">
                  {displayedAuthError}
                </p>
              )}

              <div className="pt-3 border-t border-[#E6E2DA] flex items-start gap-2 text-left text-[11px] text-[#5C564E] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
                <span>{siteTexts.loginFooterNote}</span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveOnboarding} className="space-y-3.5">
              <div>
                <p className="text-[11px] tracking-[0.16em] uppercase text-[#A68232] mb-0.5">
                  One-Time Setup
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#111111]">
                  Complete Your Delivery Details
                </h2>
                <p className="text-xs text-[#5C564E] mt-1 leading-relaxed">
                  Fill this once to place orders. Later from <strong>Profile</strong>, you can update only your name, mobile number, and address.
                </p>
              </div>

              <div>
                <label htmlFor="ob-name" className="block text-xs font-medium text-[#111111] mb-1">
                  Full Name *
                </label>
                <input
                  id="ob-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Priya Nair"
                  className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div>
                <label htmlFor="ob-phone" className="block text-xs font-medium text-[#111111] mb-1">
                  Mobile Number *
                </label>
                <input
                  id="ob-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit Indian mobile number"
                  className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div>
                <label htmlFor="ob-addr" className="block text-xs font-medium text-[#111111] mb-1">
                  Full Delivery Address *
                </label>
                <textarea
                  id="ob-addr"
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House / Flat no., Building, Street, Landmark"
                  className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ob-city" className="block text-xs font-medium text-[#111111] mb-1">
                    City *
                  </label>
                  <input
                    id="ob-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Mumbai"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="ob-pin" className="block text-xs font-medium text-[#111111] mb-1">
                    PIN Code *
                  </label>
                  <input
                    id="ob-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="400001"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ob-state" className="block text-xs font-medium text-[#111111] mb-1">
                  State *
                </label>
                <select
                  id="ob-state"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-[#E6E2DA] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111111]">
                    {siteTexts.termsTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTermsDetail((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A68232] hover:underline cursor-pointer shrink-0"
                  >
                    <span>{showTermsDetail ? 'Hide' : 'Read Terms'}</span>
                    {showTermsDetail ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {showTermsDetail && (
                  <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-2.5 text-[11px] text-[#5C564E] whitespace-pre-line leading-relaxed max-h-36 overflow-y-auto">
                    {siteTexts.termsBody}
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-[11px] text-[#3B3630] leading-relaxed cursor-pointer">
                  <input
                    id="ob-terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 accent-black shrink-0"
                  />
                  <span>{siteTexts.termsCheckboxLabel}</span>
                </label>
              </div>

              {formError && (
                <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save & Continue'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
