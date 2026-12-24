import { Instagram, MessageCircle } from 'lucide-react';
import { AppView, ProductCategory, StorePublicConfig, StoreSiteTexts } from '../types';
import { CATEGORIES } from '../constants';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  config: StorePublicConfig;
  siteTexts: StoreSiteTexts;
  onNavigate: (view: AppView) => void;
  onSelectCategory: (cat: ProductCategory | 'All') => void;
}

export function Footer({
  config,
  siteTexts,
  onNavigate,
  onSelectCategory,
}: FooterProps) {
  const waDigits = (config.whatsappNumber || '').replace(/\D/g, '') || '919876543210';
  const igClean = (config.instagramHandle || '').replace(/^@/, '').replace(/[^a-zA-Z0-9._]/g, '') || 'fashion612.in';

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
            <div className="flex items-center gap-4 mt-6">
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent('Hi Fashion 612! I have a question about your collection.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-medium text-[#DFBE6F] hover:text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Support</span>
              </a>
              <span className="text-white/25" aria-hidden="true">·</span>
              <a
                href={`https://instagram.com/${igClean}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-medium text-white/75 hover:text-[#DFBE6F] transition-colors"
              >
                <Instagram className="w-4 h-4" />
                <span>{config.instagramHandle}</span>
              </a>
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
              {CATEGORIES.map((cat) => (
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
              Shipping &amp; Pay
            </h3>
            <ul className="space-y-2.5 text-sm text-white/70">
              <li>Pan-India Delivery</li>
              <li>Cash on Delivery (COD)</li>
              <li>UPI Pre-paid Accepted</li>
              <li>7-Day Size Exchange</li>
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
