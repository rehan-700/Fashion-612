import { ArrowLeft, Instagram, Mail, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { LegalPageId, StorePublicConfig, StoreSiteTexts } from '../types';
import {
  buildWhatsAppDirectUrl,
  formatIndianPhoneDisplay,
  formatWhatsAppDigits,
  normalizeInstagramUrl,
} from '../utils/commerce';

interface LegalPageViewProps {
  page: LegalPageId;
  storeConfig: StorePublicConfig;
  siteTexts: StoreSiteTexts;
  onSelectPage: (page: LegalPageId) => void;
  onBack: () => void;
}

const NAV_ITEMS: Array<{ id: LegalPageId; label: string }> = [
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact Us' },
  { id: 'shipping', label: 'Shipping Policy' },
  { id: 'returns', label: 'Return & Refund' },
  { id: 'cancellation', label: 'Cancellation Policy' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms & Conditions' },
];

export function LegalPageView({
  page,
  storeConfig,
  siteTexts,
  onSelectPage,
  onBack,
}: LegalPageViewProps) {
  const p1Url = buildWhatsAppDirectUrl(
    storeConfig.partnerOnePhone || storeConfig.whatsappNumber,
    `Hi ${storeConfig.partnerOneName || 'Fashion 612'}! I need help with an order.`
  );
  const p2Url = buildWhatsAppDirectUrl(
    storeConfig.partnerTwoPhone || '',
    `Hi ${storeConfig.partnerTwoName || 'Fashion 612'}! I need help with an order.`
  );
  const hasDistinctP2 =
    Boolean(p2Url) &&
    formatWhatsAppDigits(storeConfig.partnerTwoPhone) !==
      formatWhatsAppDigits(storeConfig.partnerOnePhone || storeConfig.whatsappNumber);

  const renderContent = () => {
    switch (page) {
      case 'about':
        return (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              About Fashion 612
            </h1>
            <p className="text-sm text-[#5C564E] leading-relaxed">
              {siteTexts.storyBody}
            </p>
            <p className="text-sm text-[#5C564E] leading-relaxed">
              Every style in our catalog carries a permanent Fashion 612 Product Code (for example, <span className="font-mono text-[#111111]">F612-000001</span>) so customers can easily reference pieces for support, sizing queries, or re-orders.
            </p>
          </div>
        );
      case 'contact':
        return (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
                Contact Us
              </h1>
              <p className="text-sm text-[#5C564E] mt-1">
                Reach our team directly on WhatsApp for sizing help, order tracking, exchanges, or delivery questions.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {p1Url && (
                <a
                  href={p1Url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#FAF9F6] border border-[#E6E2DA] hover:border-[#C9A24B] p-4 flex items-start gap-3 transition-colors"
                >
                  <MessageCircle className="w-5 h-5 text-[#A68232] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">
                      {storeConfig.partnerOneName || 'Fashion 612 Support'}
                    </p>
                    <p className="text-xs text-[#5C564E] tabular-nums mt-0.5">
                      {formatIndianPhoneDisplay(storeConfig.partnerOnePhone || storeConfig.whatsappNumber)}
                    </p>
                    <p className="text-xs text-[#A68232] mt-1.5 font-medium">
                      Chat on WhatsApp
                    </p>
                  </div>
                </a>
              )}
              {hasDistinctP2 && (
                <a
                  href={p2Url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#FAF9F6] border border-[#E6E2DA] hover:border-[#C9A24B] p-4 flex items-start gap-3 transition-colors"
                >
                  <MessageCircle className="w-5 h-5 text-[#A68232] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">
                      {storeConfig.partnerTwoName || 'Partner Support'}
                    </p>
                    <p className="text-xs text-[#5C564E] tabular-nums mt-0.5">
                      {formatIndianPhoneDisplay(storeConfig.partnerTwoPhone)}
                    </p>
                    <p className="text-xs text-[#A68232] mt-1.5 font-medium">
                      Chat on WhatsApp
                    </p>
                  </div>
                </a>
              )}
              {storeConfig.businessEmail && (
                <a
                  href={`mailto:${storeConfig.businessEmail}`}
                  className="bg-[#FAF9F6] border border-[#E6E2DA] hover:border-[#C9A24B] p-4 flex items-start gap-3 transition-colors"
                >
                  <Mail className="w-5 h-5 text-[#A68232] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">Email Support</p>
                    <p className="text-xs text-[#5C564E] mt-0.5 break-all">
                      {storeConfig.businessEmail}
                    </p>
                  </div>
                </a>
              )}
              {normalizeInstagramUrl(storeConfig.instagramHandle) && (
                <a
                  href={normalizeInstagramUrl(storeConfig.instagramHandle) || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#FAF9F6] border border-[#E6E2DA] hover:border-[#C9A24B] p-4 flex items-start gap-3 transition-colors"
                >
                  <Instagram className="w-5 h-5 text-[#A68232] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">Instagram</p>
                    <p className="text-xs text-[#5C564E] mt-0.5">
                      {storeConfig.instagramHandle}
                    </p>
                  </div>
                </a>
              )}
            </div>
            {storeConfig.cityAddress && (
              <div className="flex items-start gap-2 text-xs text-[#5C564E] pt-1">
                <MapPin className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
                <span>{storeConfig.cityAddress}</span>
              </div>
            )}
            <p className="text-xs text-[#5C564E]">
              Support hours: {storeConfig.supportHours || 'Monday – Sunday, 10:00 AM – 8:00 PM IST'}
            </p>
          </div>
        );
      case 'shipping':
        return (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Shipping Policy
            </h1>
            <ul className="space-y-2.5 text-sm text-[#5C564E] list-disc pl-5 leading-relaxed">
              <li>We deliver across serviceable Indian PIN codes.</li>
              <li>Free delivery is applied on orders above ₹{storeConfig.freeShippingThreshold}; orders below that threshold carry a flat shipping charge of ₹{storeConfig.shippingFee}.</li>
              <li>Orders are typically packed within 1–3 working days and delivered in 4–7 working days depending on your location.</li>
              <li>Every order receives a unique Fashion 612 tracking code (<span className="font-mono text-[#111111]">F612-TRK-...</span>) visible inside My Orders.</li>
              <li>Cash on Delivery (COD) is available on all orders.</li>
            </ul>
          </div>
        );
      case 'returns':
        return (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Return &amp; Refund Policy
            </h1>
            <ul className="space-y-2.5 text-sm text-[#5C564E] list-disc pl-5 leading-relaxed">
              <li>Return or size-exchange requests can be submitted within 7 days of delivery from My Orders or via WhatsApp support.</li>
              <li>Returned garments must be unused, unwashed, with original tags and packaging intact.</li>
              <li>Returned items are inspected manually by our team before any refund is processed or inventory is restocked.</li>
              <li>Approved COD refunds are coordinated directly with the customer after inspection completes.</li>
            </ul>
          </div>
        );
      case 'cancellation':
        return (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Cancellation Policy
            </h1>
            <ul className="space-y-2.5 text-sm text-[#5C564E] list-disc pl-5 leading-relaxed">
              <li>Orders may be cancelled directly from <strong>My Orders</strong> while in <strong>Pending</strong> status before dispatch confirmation.</li>
              <li>Once an order has moved to Processing or Shipped, please contact support on WhatsApp for assistance.</li>
              <li>Reserved inventory for cancelled pre-dispatch orders is automatically released after confirmation.</li>
            </ul>
          </div>
        );
      case 'privacy':
        return (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Privacy Policy
            </h1>
            <div className="bg-[#FFF9ED] border border-[#C9A24B]/50 p-3.5 flex items-start gap-2.5 text-xs text-[#3B3630]">
              <ShieldCheck className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
              <span>Your name, mobile number, email, and delivery address are strictly private and visible only to you and authorized Fashion 612 administrators.</span>
            </div>
            <p className="text-sm text-[#5C564E] leading-relaxed whitespace-pre-line">
              {siteTexts.termsBody}
            </p>
          </div>
        );
      case 'terms':
        return (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              {siteTexts.termsTitle || 'Terms & Conditions'}
            </h1>
            <p className="text-sm text-[#5C564E] leading-relaxed whitespace-pre-line">
              {siteTexts.termsBody}
            </p>
          </div>
        );
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564E] hover:text-[#111111] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Store</span>
      </button>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <nav aria-label="Store policies" className="md:col-span-3 flex md:flex-col gap-1 overflow-x-auto scrollbar-none pb-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPage(item.id)}
              className={`px-3 py-2 text-left text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                page === item.id
                  ? 'bg-black text-[#DFBE6F]'
                  : 'bg-[#F3F1EC] text-[#5C564E] hover:text-[#111111]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <article className="md:col-span-9 bg-white border border-[#E6E2DA] p-6 sm:p-8">
          {renderContent()}
        </article>
      </div>
    </section>
  );
}
