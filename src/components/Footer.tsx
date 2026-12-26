import { useState } from 'react';
import { Check, ExternalLink, Instagram, MessageCircle, Share2, Youtube } from 'lucide-react';
import { AppView, LegalPageId, ProductCategory, StorePublicConfig, StoreSiteTexts } from '../types';
import { CATEGORIES, STORE_SHARE_URL } from '../constants';
import {
  buildWhatsAppDirectUrl,
  formatIndianPhoneDisplay,
  formatWhatsAppDigits,
  normalizeInstagramUrl,
  normalizeSafeExternalUrl,
} from '../utils/commerce';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  config: StorePublicConfig;
  siteTexts: StoreSiteTexts;
  categories?: ProductCategory[];
  onNavigate: (view: AppView) => void;
  onSelectCategory: (cat: ProductCategory | 'All') => void;
  onOpenLegal?: (page: LegalPageId) => void;
}

export function Footer({
  config,
  siteTexts,
  categories,
  onNavigate,
  onSelectCategory,
  onOpenLegal,
}: FooterProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const categoryList = categories && categories.length > 0 ? categories : CATEGORIES;

  const handleShareStore = async () => {
    const shareData = {
      title: 'Fashion 612 — Curated Indian Fashion',
      text: 'Shop curated kurtis, sarees, lehengas, co-ord sets & menswear at Fashion 612.',
      url: STORE_SHARE_URL,
    };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Fallback to copy below if cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(STORE_SHARE_URL);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      // ignore
    }
  };
  const defaultWaUrl = buildWhatsAppDirectUrl(
    config.whatsappNumber,
    'Hi Fashion 612! I have a question about your collection.'
  );
  const p1Url = buildWhatsAppDirectUrl(
    config.partnerOnePhone || '',
    `Hi ${config.partnerOneName || 'Fashion 612'}! I have a question about your collection.`
  );
  const p2Url = buildWhatsAppDirectUrl(
    config.partnerTwoPhone || '',
    `Hi ${config.partnerTwoName || 'Fashion 612'}! I have a question about your collection.`
  );

  // Show distinct partner contact buttons when configured; fall back to primary store WhatsApp
  const contactLinks: Array<{ label: string; phone: string; href: string }> = [];
  if (p1Url) {
    contactLinks.push({
      label: config.partnerOneName || 'Partner 1',
      phone: formatIndianPhoneDisplay(config.partnerOnePhone),
      href: p1Url,
    });
  }
  if (
    p2Url &&
    formatWhatsAppDigits(config.partnerTwoPhone) !== formatWhatsAppDigits(config.partnerOnePhone)
  ) {
    contactLinks.push({
      label: config.partnerTwoName || 'Partner 2',
      phone: formatIndianPhoneDisplay(config.partnerTwoPhone),
      href: p2Url,
    });
  }
  if (contactLinks.length === 0 && defaultWaUrl) {
    contactLinks.push({
      label: 'WhatsApp Support',
      phone: formatIndianPhoneDisplay(config.whatsappNumber),
      href: defaultWaUrl,
    });
  }

  // Strictly hide any social media icon/link if its handle or URL is not configured
  const igUrl = normalizeInstagramUrl(config.instagramHandle);
  const fbUrl = normalizeSafeExternalUrl(config.facebookUrl);
  const ytUrl = normalizeSafeExternalUrl(config.youtubeUrl);
  const otherUrl = normalizeSafeExternalUrl(config.otherSocialUrl);
  const hasAnySocial = Boolean(igUrl || fbUrl || ytUrl || otherUrl);

  const formatDisplayHandle = (raw: string) => {
    const trimmed = raw.trim();
    if (/^https?:\/\//i.test(trimmed)) return 'Instagram';
    return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
  };

  return (
    <footer className="bg-black text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8">
          <div className="md:col-span-5 flex flex-col items-start">
            <div className="bg-black -ml-2 mb-4">
              <BrandLogo variant="footer" />
            </div>
            <p className="text-sm text-white/70 leading-relaxed max-w-sm">
              {siteTexts.footerDescription}
            </p>

            {/* Partner WhatsApp contacts & business contact details */}
            {(contactLinks.length > 0 || config.businessEmail || config.cityAddress) && (
              <div className="space-y-2 mt-6 text-xs">
                {contactLinks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {contactLinks.map((c) => (
                      <a
                        key={c.href}
                        href={c.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-[#DFBE6F] hover:text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {c.label}
                          {c.phone ? ` (${c.phone})` : ''}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
                {config.businessEmail && (
                  <p className="text-white/75">
                    <a
                      href={`mailto:${config.businessEmail}`}
                      className="hover:text-[#DFBE6F] transition-colors"
                    >
                      {config.businessEmail}
                    </a>
                  </p>
                )}
                {config.cityAddress && (
                  <p className="text-white/65">{config.cityAddress}</p>
                )}
                {config.supportHours && (
                  <p className="text-white/55">Support: {config.supportHours}</p>
                )}
              </div>
            )}

            {/* Social Media Links — completely hidden if admin hasn't added them */}
            {hasAnySocial && (
              <div className="flex flex-wrap items-center gap-4 mt-3.5">
                {igUrl && (
                  <a
                    href={igUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-[#DFBE6F] transition-colors"
                  >
                    <Instagram className="w-4 h-4 shrink-0" />
                    <span>{formatDisplayHandle(config.instagramHandle)}</span>
                  </a>
                )}
                {fbUrl && (
                  <a
                    href={fbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-[#DFBE6F] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Facebook</span>
                  </a>
                )}
                {ytUrl && (
                  <a
                    href={ytUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-[#DFBE6F] transition-colors"
                  >
                    <Youtube className="w-4 h-4 shrink-0" />
                    <span>YouTube</span>
                  </a>
                )}
                {otherUrl && (
                  <a
                    href={otherUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-[#DFBE6F] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>{config.otherSocialLabel?.trim() || 'Social'}</span>
                  </a>
                )}
              </div>
            )}

            <div className="mt-5">
              <button
                type="button"
                onClick={handleShareStore}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 text-[11px] font-medium text-white/85 hover:border-[#DFBE6F] hover:text-[#DFBE6F] transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#DFBE6F]" />
                    <span>Link Copied ({STORE_SHARE_URL})</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Store Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#DFBE6F] uppercase mb-4">
              Collections
            </h3>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <button
                  type="button"
                  onClick={() => onSelectCategory('All')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  All Pieces
                </button>
              </li>
              {categoryList.map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-[#DFBE6F] uppercase mb-4">
              Customer Care
            </h3>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Track Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  My Account
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('about')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('contact')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Sign In / Sign Up
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-[#DFBE6F] uppercase mb-4">
              Policies &amp; Pay
            </h3>
            <ul className="space-y-2.5 text-sm text-white/70">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('shipping')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Shipping Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('returns')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Return &amp; Refund
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('cancellation')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Cancellation Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('privacy')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('terms')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>
              </li>
              <li className="text-xs text-[#DFBE6F] pt-1">
                Cash on Delivery (COD) Available
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55">
          <p>{siteTexts.footerCopyright}</p>
          <p>{siteTexts.footerSubline}</p>
        </div>
      </div>
    </footer>
  );
}
