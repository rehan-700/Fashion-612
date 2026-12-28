import { CartItem, Coupon, Order, PartnerSettings, StorePublicConfig } from '../types';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return '₹' + safe.toLocaleString('en-IN');
}

export function calculateDiscountPercent(mrp: number, price: number): number {
  if (!mrp || mrp <= price || price < 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function isCouponExpired(coupon: Coupon | null | undefined, now: Date = new Date()): boolean {
  if (!coupon || !coupon.expiresAt) return false;
  if (!isValidIsoDate(coupon.expiresAt)) return false;
  return getTodayISTIso(now) > coupon.expiresAt;
}

export function isCouponLimitReached(coupon: Coupon | null | undefined): boolean {
  if (!coupon) return false;
  const max = Math.max(0, Math.round(Number(coupon.maxUses) || 0));
  if (max === 0) return false;
  const used = Math.max(0, Math.round(Number(coupon.usedCount) || 0));
  return used >= max;
}

export interface CouponEligibilityResult {
  valid: boolean;
  reason?: string;
  eligibleSubtotal: number;
  discount: number;
}

export function evaluateCouponForItems(
  items: Array<{ productId: string; price: number; quantity: number }>,
  coupon: Coupon | null | undefined,
  now: Date = new Date()
): CouponEligibilityResult {
  const fullSubtotal = items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
    0
  );
  if (!coupon || !coupon.active) {
    return {
      valid: false,
      reason: 'Invalid or inactive coupon code.',
      eligibleSubtotal: 0,
      discount: 0,
    };
  }
  if (isCouponExpired(coupon, now)) {
    return {
      valid: false,
      reason: `Coupon ${coupon.code} expired on ${coupon.expiresAt}.`,
      eligibleSubtotal: 0,
      discount: 0,
    };
  }
  if (isCouponLimitReached(coupon)) {
    return {
      valid: false,
      reason: `Coupon ${coupon.code} has reached its maximum usage limit.`,
      eligibleSubtotal: 0,
      discount: 0,
    };
  }

  const restrictedIds = Array.isArray(coupon.productIds)
    ? coupon.productIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];

  const eligibleItems =
    restrictedIds.length > 0
      ? items.filter((item) => restrictedIds.includes(item.productId))
      : items;

  const eligibleSubtotal = eligibleItems.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
    0
  );

  if (restrictedIds.length > 0 && eligibleItems.length === 0) {
    return {
      valid: false,
      reason: `Coupon ${coupon.code} only applies to specific selected product(s) not in your bag.`,
      eligibleSubtotal: 0,
      discount: 0,
    };
  }

  const minCheckBase = restrictedIds.length > 0 ? eligibleSubtotal : fullSubtotal;
  if (minCheckBase < coupon.minOrder) {
    return {
      valid: false,
      reason:
        restrictedIds.length > 0
          ? `Add ${formatINR(coupon.minOrder - eligibleSubtotal)} more of eligible product(s) to use ${coupon.code}.`
          : `Add ${formatINR(coupon.minOrder - fullSubtotal)} more to use ${coupon.code}.`,
      eligibleSubtotal,
      discount: 0,
    };
  }

  if (eligibleSubtotal <= 0) {
    return {
      valid: false,
      reason: 'Add eligible items to your bag to use this coupon.',
      eligibleSubtotal: 0,
      discount: 0,
    };
  }

  const discount =
    coupon.type === 'percent'
      ? Math.min(eligibleSubtotal, Math.round((eligibleSubtotal * coupon.value) / 100))
      : Math.min(eligibleSubtotal, Math.round(coupon.value));

  return {
    valid: true,
    eligibleSubtotal,
    discount,
  };
}

export function calculateCouponDiscount(
  subtotal: number,
  coupon: Coupon | null,
  now: Date = new Date()
): number {
  if (!coupon || !coupon.active || subtotal <= 0) return 0;
  if (isCouponExpired(coupon, now)) return 0;
  if (isCouponLimitReached(coupon)) return 0;
  if (subtotal < coupon.minOrder) return 0;
  if (coupon.type === 'percent') {
    const raw = (subtotal * coupon.value) / 100;
    return Math.min(subtotal, Math.round(raw));
  }
  return Math.min(subtotal, Math.round(coupon.value));
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  mrpTotal: number;
  savingsFromMrp: number;
  discount: number;
  shippingFee: number;
  total: number;
  freeShippingRemaining: number;
}

export function calculateCartTotals(
  items: CartItem[],
  coupon: Coupon | null,
  shippingFee: number,
  freeShippingThreshold: number
): CartTotals {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const mrpTotal = items.reduce(
    (sum, item) => sum + Math.max(item.mrp, item.price) * item.quantity,
    0
  );
  const savingsFromMrp = Math.max(0, mrpTotal - subtotal);
  const discount = coupon ? evaluateCouponForItems(items, coupon).discount : 0;
  const afterDiscount = Math.max(0, subtotal - discount);
  const appliedShipping =
    itemCount === 0 || afterDiscount >= freeShippingThreshold ? 0 : shippingFee;
  const total = afterDiscount + appliedShipping;
  const freeShippingRemaining = Math.max(
    0,
    freeShippingThreshold - afterDiscount
  );

  return {
    itemCount,
    subtotal,
    mrpTotal,
    savingsFromMrp,
    discount,
    shippingFee: appliedShipping,
    total,
    freeShippingRemaining,
  };
}

export function isValidIndianPincode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function isValidIndianPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 || (digits.length === 12 && digits.startsWith('91'));
}

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(0, 10);
}

export function isValidCouponCode(code: string): boolean {
  return /^[A-Z0-9_-]{3,24}$/.test(code.trim().toUpperCase());
}

export function isValidProductId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 100);
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 450000;
  }
  if (trimmed.length > 1000) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeSafeExternalUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeInstagramUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    return normalizeSafeExternalUrl(trimmed);
  }
  const handle = trimmed.replace(/^@/, '').replace(/[^a-zA-Z0-9._]/g, '');
  if (!handle) return null;
  return `https://instagram.com/${handle}`;
}

export function sanitizeSpreadsheetCell(value: string): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function secureRandomCode(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < length; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return suffix;
}

export function generateOrderNumber(now: Date = new Date()): string {
  const year = now.getFullYear();
  return `F612-${year}-${secureRandomCode(6)}`;
}

export function generateTrackingCode(
  existingCodes: Iterable<string> = [],
  now: Date = new Date()
): string {
  const existing = new Set<string>();
  for (const c of existingCodes) {
    if (c) existing.add(c.trim().toUpperCase());
  }
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = `F612-TRK-${yyyy}${mm}${dd}-${secureRandomCode(6)}`;
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  return `F612-TRK-${yyyy}${mm}${dd}-${secureRandomCode(8)}`;
}

export function isValidTrackingCode(code: string): boolean {
  return /^F612-TRK-[0-9]{8}-[A-HJ-NP-Z2-9]{6,8}$/.test((code || '').trim().toUpperCase());
}

export function buildWhatsAppDirectUrl(phone: string, message: string): string {
  const full = formatWhatsAppDigits(phone);
  if (!full) return '';
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

export function calculatePartnerSplit(
  netProfit: number,
  settings: PartnerSettings
): { partnerOneShare: number; partnerTwoShare: number } {
  const p1 = Math.round((netProfit * settings.partnerOneSplit) / 100);
  const p2 = Math.round(netProfit - p1);
  return { partnerOneShare: p1, partnerTwoShare: p2 };
}

export function isPlaceholderPhone(phone?: string | null): boolean {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return false;
  return (
    digits === '9876543210' ||
    digits === '919876543210' ||
    digits === '09876543210' ||
    /^91?0{8,}$/.test(digits)
  );
}

export function cleanRealPhone(phone?: string | null): string {
  const trimmed = (phone || '').trim();
  if (!trimmed || isPlaceholderPhone(trimmed)) return '';
  return trimmed;
}

/**
 * Normalizes any Indian mobile number format (10 digits, 0-prefix, +91, 0091,
 * 910-prefix, or doubled 9191) to clean WhatsApp E.164 digits without '+' (e.g. '918828806839').
 */
export function formatWhatsAppDigits(phone?: string | null): string {
  const raw = cleanRealPhone(phone);
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 14 && digits.startsWith('9191')) digits = digits.slice(2);
  if (digits.length === 13 && digits.startsWith('910')) digits = `91${digits.slice(3)}`;
  if (digits.length === 11 && digits.startsWith('0')) digits = `91${digits.slice(1)}`;
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  const tail10 = digits.slice(-10);
  if (/^[6-9]\d{9}$/.test(tail10) && (digits.startsWith('91') || digits.startsWith('0'))) {
    return `91${tail10}`;
  }
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
}

/** Formats an Indian number cleanly for UI display, e.g. '+91 88288 06839'. */
export function formatIndianPhoneDisplay(phone?: string | null): string {
  const digits = formatWhatsAppDigits(phone);
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return `+${digits}`;
}

export function resolveLivePartnerContact(
  storeConfig: Pick<StorePublicConfig, 'whatsappNumber' | 'partnerOneName' | 'partnerOnePhone' | 'partnerTwoName' | 'partnerTwoPhone'>,
  adminId?: 'partner1' | 'partner2',
  fallbackName?: string,
  fallbackPhone?: string
): { name: string; phone: string } {
  const isP2 = adminId === 'partner2';
  const liveName = isP2
    ? (storeConfig.partnerTwoName || fallbackName || 'Partner 2').trim()
    : (storeConfig.partnerOneName || fallbackName || 'Partner 1').trim();
  const livePartnerPhone = isP2
    ? cleanRealPhone(storeConfig.partnerTwoPhone)
    : cleanRealPhone(storeConfig.partnerOnePhone);
  const storeWa = cleanRealPhone(storeConfig.whatsappNumber);
  const snapPhone = cleanRealPhone(fallbackPhone);
  const chosen = livePartnerPhone || storeWa || snapPhone || '';
  return {
    name: liveName,
    phone: formatWhatsAppDigits(chosen) || '',
  };
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  order: Pick<
    Order,
    | 'orderNumber'
    | 'trackingId'
    | 'customerName'
    | 'phone'
    | 'address'
    | 'city'
    | 'state'
    | 'pincode'
    | 'items'
    | 'total'
    | 'paymentMethod'
    | 'paymentRef'
  >
): string {
  const digits = formatWhatsAppDigits(whatsappNumber);
  if (!digits) return '';
  const lines = [
    `Hello Fashion 612! I just placed an order.`,
    ``,
    `Order ID: ${order.orderNumber}`,
    ...(order.trackingId ? [`Tracking Code: ${order.trackingId}`] : []),
    `Name: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `Payment: ${order.paymentMethod}${order.paymentRef ? ` (Ref: ${order.paymentRef})` : ''}`,
    ``,
    `Items:`,
    ...order.items.map(
      (i) =>
        `- ${i.name} — Colour: ${i.color || 'Standard'}, Size: ${i.size}, Qty: ${i.quantity} — ${formatINR(i.price * i.quantity)}`
    ),
    ``,
    `Total: ${formatINR(order.total)}`,
    `Deliver to: ${order.address}, ${order.city}, ${order.state} - ${order.pincode}`,
  ];
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppProductUrl(
  whatsappNumber: string,
  productName: string,
  price: number,
  size: string,
  color?: string
): string {
  const digits = formatWhatsAppDigits(whatsappNumber);
  if (!digits) return '';
  const colourPart = color && color.trim() ? `Colour: ${color.trim()}, ` : '';
  const msg = `Hi Fashion 612! I'm interested in *${productName}* (${formatINR(price)}, ${colourPart}Size: ${size}). Is it available?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function buildWhatsAppStatusUrl(
  customerPhone: string,
  order: Pick<Order, 'orderNumber' | 'customerName' | 'status' | 'courierName' | 'trackingId'>
): string {
  const full = formatWhatsAppDigits(customerPhone);
  const trackingPart = order.trackingId ? ` (Tracking Code: ${order.trackingId})` : '';
  const statusLabels: Record<Order['status'], string> = {
    placed: `received and is pending confirmation${trackingPart}`,
    pending: `received and is pending confirmation${trackingPart}`,
    confirmed: `confirmed and is being prepared for dispatch${trackingPart}`,
    processing: `currently being processed and packed${trackingPart}`,
    shipped: `shipped${order.courierName ? ` via ${order.courierName}` : ''}${order.trackingId ? ` (Tracking / AWB: ${order.trackingId})` : ''}`,
    out_for_delivery: `out for delivery today${order.courierName ? ` via ${order.courierName}` : ''}. Please keep the exact cash ready if it is a COD order`,
    delivered: `delivered${trackingPart}. Thank you for shopping with Fashion 612!`,
    cancelled: 'cancelled as requested',
    returned: 'marked as returned. Our team will contact you after inspection regarding refund or restock status',
  };
  const msg = `Hi ${order.customerName}, your Fashion 612 order *${order.orderNumber}* has been ${statusLabels[order.status]}.`;
  return `https://wa.me/${full}?text=${encodeURIComponent(msg)}`;
}

export function slugifyProductId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'item'}-${suffix}`;
}

export function normalizeCategoryName(raw: string): string {
  return (raw || '').trim().replace(/\s+/g, ' ').slice(0, 40);
}

export function slugifyCategoryId(name: string): string {
  const base = normalizeCategoryName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'category';
}

export function resolveCategoryNames(
  defaultCategories: string[],
  customCategories: Array<{ name: string }>,
  productCategories: string[] = [],
  hiddenCategories: string[] = []
): string[] {
  const hiddenSet = new Set(
    (hiddenCategories || []).map((h) => normalizeCategoryName(h).toLowerCase()).filter(Boolean)
  );
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (raw: string, allowHidden = false) => {
    const clean = normalizeCategoryName(raw);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!allowHidden && hiddenSet.has(key)) return;
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };
  defaultCategories.forEach((c) => push(c, false));
  customCategories.forEach((c) => push(c.name, true));
  productCategories.forEach((c) => push(c, true));
  return result;
}

export function formatFriendlyError(error: unknown, fallback = 'Something went wrong. Please check your inputs and try again.'): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Never expose raw FirestoreErrorInfo JSON or internal authInfo to the UI
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: string;
        path?: string;
        authInfo?: { emailVerified?: boolean; userId?: string };
      };
      const msg = (parsed.error || '').toLowerCase();
      if (msg.includes('exceeds the maximum allowed size') || msg.includes('maximum size')) {
        return 'This product photo is too large for one database record. Please re-upload a smaller JPG, PNG, or WebP photo.';
      }
      if (msg.includes('missing or insufficient permissions')) {
        if (!parsed.authInfo?.userId) {
          return 'You are not signed in. Please sign in with your admin account and try again.';
        }
        if (parsed.authInfo?.emailVerified === false) {
          return 'Your email is not verified yet. Please verify your email or sign in with Google to save products.';
        }
        if (parsed.path?.includes('/gallery')) {
          return 'Product photos could not be saved. Make sure each photo is a valid JPG, PNG, or WebP (or public https:// link under 1000 characters) and retry.';
        }
        if (parsed.path?.includes('/variants')) {
          return 'Product details saved, but variant stock could not be saved. Check Stock Qty (0–1,00,000) and size/colour names.';
        }
        if (parsed.path?.startsWith('productCosts/')) {
          return 'Optional private supplier note could not be saved.';
        }
        if (parsed.path?.startsWith('counters/')) {
          return 'Could not assign a Fashion 612 product code. Please refresh and sign in again with your admin account.';
        }
        if (parsed.path?.startsWith('products/')) {
          return 'Database rejected this product save. Please check the product photo (JPG/PNG/WebP or https:// link), Selling Price, MRP (≥ Price), and Name/SKU, and make sure you are signed in as an admin.';
        }
        if (parsed.path?.startsWith('categories/')) {
          return 'Could not save category. Ensure the name is 2–40 characters and you are signed in as an admin.';
        }
        return 'Permission denied. Please confirm you are signed in with an authorized admin account and all fields are valid.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      return fallback;
    }
  }

  return trimmed.slice(0, 420);
}

export const MAX_PRODUCT_SIZES = 20;

export function parseManualSizes(
  rawInput: string,
  existingSizes: string[],
  maxCount = MAX_PRODUCT_SIZES
): { nextSizes: string[]; added: string[]; error?: string } {
  const tokens = (rawInput || '')
    .split(',')
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

  if (tokens.length === 0) {
    return { nextSizes: existingSizes, added: [], error: 'Enter a size (e.g. 38, 2.4, UK 7, or 28, 30, 32).' };
  }

  const seen = new Set(existingSizes.map((s) => s.toLowerCase()));
  const nextSizes = [...existingSizes];
  const added: string[] = [];
  let tooLong = false;
  let hitCap = false;

  for (const token of tokens) {
    if (token.length > 32) {
      tooLong = true;
      continue;
    }
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    if (nextSizes.length >= maxCount) {
      hitCap = true;
      break;
    }
    seen.add(key);
    nextSizes.push(token);
    added.push(token);
  }

  if (tooLong && added.length === 0) {
    return { nextSizes, added, error: 'Each size must be 32 characters or fewer.' };
  }
  if (hitCap) {
    return { nextSizes, added, error: `Maximum ${maxCount} sizes allowed per product.` };
  }
  return { nextSizes, added };
}

export function buildOrderTrackingKey(orderNumber: string, phone: string): string {
  const cleanOrder = (orderNumber || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  const phone10 = normalizePhoneDigits(phone || '');
  if (!cleanOrder || phone10.length !== 10) return '';
  return `${cleanOrder}_${phone10}`;
}

export function parseSizeChartRows(raw?: string): { headers: string[]; rows: string[][] } | null {
  const text = (raw || '').trim();
  if (!text) return null;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const sep = lines[0].includes('|') ? '|' : lines[0].includes('\t') ? '\t' : ',';
  const splitLine = (line: string) =>
    line
      .split(sep)
      .map((cell) => cell.trim())
      .filter((cell, idx, arr) => !(cell === '' && (idx === 0 || idx === arr.length - 1)));
  const headers = splitLine(lines[0]);
  if (headers.length < 2) return null;
  const rows = lines
    .slice(1)
    .map(splitLine)
    .filter((r) => r.length >= 2 && r.some((cell) => cell.length > 0));
  if (rows.length === 0) return null;
  return { headers, rows };
}

export function mapAuthErrorMessage(error: unknown, fallback = 'Sign in failed. Please try again.'): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed. Please try again when ready.';
    case 'auth/cancelled-popup-request':
      return 'Previous sign-in window was cancelled. Please try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site or use Email sign-in below.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password did not match. Double-check your details or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Please sign in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Please use Google sign-in for now.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    default:
      return formatFriendlyError(error, fallback);
  }
}

// -----------------------------------------------------------------------------
// Product Delivery Estimate Helpers (India IST, Automatic & Manual Daily Modes)
// -----------------------------------------------------------------------------
export function getTodayISTIso(now: Date = new Date()): string {
  // Format YYYY-MM-DD in Asia/Kolkata (UTC+5:30)
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidIsoDate(val?: string | null): val is string {
  if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = isValidIsoDate(isoDate) ? isoDate : getTodayISTIso();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Math.round(days)));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysBetweenIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const ms = Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd);
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

export function formatDeliveryDateLabel(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export interface ProductDeliveryEstimate {
  mode: 'auto' | 'manual';
  targetDate: string;
  formattedDate: string;
  daysRemaining: number;
  isExpired: boolean;
  headline: string;
  subline: string;
}

export function computeProductDeliveryInfo(
  input: {
    maxDeliveryDays?: number;
    deliveryMode?: 'auto' | 'manual';
    deliveryDate?: string;
  },
  now: Date = new Date()
): ProductDeliveryEstimate | null {
  const todayIso = getTodayISTIso(now);
  const mode: 'auto' | 'manual' = input.deliveryMode === 'manual' ? 'manual' : 'auto';

  if (mode === 'manual' && isValidIsoDate(input.deliveryDate)) {
    const targetDate = input.deliveryDate;
    const daysRemaining = diffDaysBetweenIso(todayIso, targetDate);
    const formattedDate = formatDeliveryDateLabel(targetDate);
    if (daysRemaining < 0) {
      return {
        mode,
        targetDate,
        formattedDate,
        daysRemaining,
        isExpired: true,
        headline: 'Delivery timeline updating soon',
        subline: 'Message us on WhatsApp to confirm the exact arrival date for your PIN code.',
      };
    }
    const dayWord = daysRemaining === 0 ? 'today' : daysRemaining === 1 ? 'tomorrow' : `in max ${daysRemaining} days`;
    return {
      mode,
      targetDate,
      formattedDate,
      daysRemaining,
      isExpired: false,
      headline:
        daysRemaining === 0
          ? `Expected delivery today (${formattedDate})`
          : `Reaches till ${formattedDate}`,
      subline:
        daysRemaining === 0
          ? 'Please keep your phone reachable for delivery.'
          : `Estimated delivery ${dayWord} across India.`,
    };
  }

  const maxDays = Number(input.maxDeliveryDays || 0);
  if (Number.isFinite(maxDays) && maxDays >= 1 && maxDays <= 90) {
    const cleanDays = Math.round(maxDays);
    const targetDate = addDaysToIsoDate(todayIso, cleanDays);
    const formattedDate = formatDeliveryDateLabel(targetDate);
    return {
      mode: 'auto',
      targetDate,
      formattedDate,
      daysRemaining: cleanDays,
      isExpired: false,
      headline: `Reaches till ${formattedDate}`,
      subline: `Max ${cleanDays} day${cleanDays === 1 ? '' : 's'} delivery across India.`,
    };
  }

  return null;
}

