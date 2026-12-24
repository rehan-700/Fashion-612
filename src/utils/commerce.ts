import { CartItem, Coupon, Order, PartnerSettings } from '../types';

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
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSpreadsheetCell(value: string): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function generateOrderNumber(now: Date = new Date()): string {
  const year = now.getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `F612-${year}-${suffix}`;
}

export function calculatePartnerSplit(
  netProfit: number,
  settings: PartnerSettings
): { partnerOneShare: number; partnerTwoShare: number } {
  const p1 = Math.round((netProfit * settings.partnerOneSplit) / 100);
  const p2 = Math.round(netProfit - p1);
  return { partnerOneShare: p1, partnerTwoShare: p2 };
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  order: Pick<
    Order,
    | 'orderNumber'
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
  const digits = whatsappNumber.replace(/\D/g, '') || '919876543210';
  const lines = [
    `Hello Fashion 612! I just placed an order.`,
    ``,
    `Order ID: ${order.orderNumber}`,
    `Name: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `Payment: ${order.paymentMethod}${order.paymentRef ? ` (Ref: ${order.paymentRef})` : ''}`,
    ``,
    `Items:`,
    ...order.items.map(
      (i) => `- ${i.name} (Size: ${i.size}) x${i.quantity} = ${formatINR(i.price * i.quantity)}`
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
  const digits = whatsappNumber.replace(/\D/g, '') || '919876543210';
  const msg = `Hi Fashion 612! I'm interested in *${productName}* (${formatINR(price)}, Size: ${size}). Is it available?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function buildWhatsAppStatusUrl(
  customerPhone: string,
  order: Pick<Order, 'orderNumber' | 'customerName' | 'status' | 'courierName' | 'trackingId'>
): string {
  const cleaned = customerPhone.replace(/\D/g, '');
  const full = cleaned.length === 10 ? `91${cleaned}` : cleaned;
  const statusLabels: Record<Order['status'], string> = {
    placed: 'received and is awaiting confirmation',
    confirmed: 'confirmed and is being prepared for dispatch',
    shipped: `shipped${order.courierName ? ` via ${order.courierName}` : ''}${order.trackingId ? ` (AWB: ${order.trackingId})` : ''}`,
    delivered: 'delivered. Thank you for shopping with Fashion 612!',
    cancelled: 'cancelled as requested',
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
