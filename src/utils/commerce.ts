import { CartItem, Coupon, Order, PartnerSettings, StorePublicConfig } from '../types';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return '₹' + safe.toLocaleString('en-IN');
}

export function calculateDiscountPercent(mrp: number, price: number): number {
  if (!mrp || mrp <= price || price < 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function calculateCouponDiscount(
  subtotal: number,
  coupon: Coupon | null
): number {
  if (!coupon || !coupon.active || subtotal <= 0) return 0;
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
  const discount = calculateCouponDiscount(subtotal, coupon);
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
    return trimmed.length <= 250000;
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
  const cleaned = (phone || '').replace(/\D/g, '');
  const full = cleaned.length === 10 ? `91${cleaned}` : cleaned;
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
  return digits === '9876543210' || digits === '919876543210' || /^91?0{8,}$/.test(digits);
}

export function cleanRealPhone(phone?: string | null): string {
  const trimmed = (phone || '').trim();
  if (!trimmed || isPlaceholderPhone(trimmed)) return '';
  return trimmed;
}

export function formatWhatsAppDigits(phone?: string | null): string {
  const cleaned = cleanRealPhone(phone).replace(/\D/g, '');
  if (!cleaned) return '';
  return cleaned.length === 10 ? `91${cleaned}` : cleaned;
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
  return {
    name: liveName,
    phone: livePartnerPhone || storeWa || snapPhone || '',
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
        `- ${i.name} (${i.size}${i.color ? `, ${i.color}` : ''}) x${i.quantity} = ${formatINR(i.price * i.quantity)}`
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
  size: string
): string {
  const digits = formatWhatsAppDigits(whatsappNumber);
  if (!digits) return '';
  const msg = `Hi Fashion 612! I'm interested in *${productName}* (${formatINR(price)}, Size: ${size}). Is it available?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function buildWhatsAppStatusUrl(
  customerPhone: string,
  order: Pick<Order, 'orderNumber' | 'customerName' | 'status' | 'courierName' | 'trackingId'>
): string {
  const cleaned = customerPhone.replace(/\D/g, '');
  const full = cleaned.length === 10 ? `91${cleaned}` : cleaned;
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
  productCategories: string[] = []
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (raw: string) => {
    const clean = normalizeCategoryName(raw);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };
  defaultCategories.forEach(push);
  customCategories.forEach((c) => push(c.name));
  productCategories.forEach(push);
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
      const parsed = JSON.parse(trimmed) as { error?: string; path?: string };
      const msg = (parsed.error || '').toLowerCase();
      if (msg.includes('missing or insufficient permissions')) {
        if (parsed.path?.startsWith('products/')) {
          return 'Could not save product. Please verify all fields are within allowed limits (Selling Price ₹1–₹5,00,000, MRP ₹1–₹10,00,000, Cost ₹0–₹5,00,000, Name/SKU 2+ chars) and that you are signed in as an admin.';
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

  return trimmed.slice(0, 260);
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
