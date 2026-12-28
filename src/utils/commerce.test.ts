import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderTrackingKey,
  buildWhatsAppOrderUrl,
  buildWhatsAppProductUrl,
  calculateCartTotals,
  calculateCouponDiscount,
  calculateDiscountPercent,
  calculatePartnerSplit,
  computeProductDeliveryInfo,
  emailToInviteId,
  evaluateCouponForItems,
  formatFriendlyError,
  formatIndianPhoneDisplay,
  formatINR,
  formatWhatsAppDigits,
  generateOrderNumber,
  generateTrackingCode,
  isCouponExpired,
  isCouponLimitReached,
  isPlaceholderPhone,
  isSafeImageUrl,
  isValidIndianPhone,
  isValidIndianPincode,
  isValidTrackingCode,
  mapAuthErrorMessage,
  normalizeCategoryName,
  normalizeInstagramUrl,
  normalizePhoneDigits,
  normalizeSafeExternalUrl,
  parseManualSizes,
  parseSizeChartRows,
  resolveCategoryNames,
  resolveLivePartnerContact,
  sanitizeSpreadsheetCell,
  slugifyCategoryId,
} from './commerce';
import { buildCategoryPath, buildProductPath, matchProductBySlug, parseRoute } from './router';
import { CartItem, Coupon, Product } from '../types';

const sampleCart: CartItem[] = [
  {
    productId: 'p1',
    sku: 'F612-KR-01',
    name: 'Emerald Anarkali',
    category: 'Kurtis',
    size: 'M',
    price: 1699,
    mrp: 2999,
    quantity: 1,
    imageUrl: '/x.jpg',
  },
  {
    productId: 'p2',
    sku: 'F612-CS-04',
    name: 'Champagne Co-ord',
    category: 'Co-ord Sets',
    size: 'L',
    price: 1199,
    mrp: 1999,
    quantity: 2,
    imageUrl: '/y.jpg',
  },
];

test('formatINR formats Indian rupee currency cleanly', () => {
  assert.equal(formatINR(1699), '₹1,699');
  assert.equal(formatINR(125000), '₹1,25,000');
  assert.equal(formatINR(0), '₹0');
});

test('calculateDiscountPercent computes accurate markdowns', () => {
  assert.equal(calculateDiscountPercent(2999, 1699), 43);
  assert.equal(calculateDiscountPercent(1000, 1000), 0);
  assert.equal(calculateDiscountPercent(900, 1200), 0);
});

test('calculateCouponDiscount handles percent, flat, minOrder, and inactive', () => {
  const pct: Coupon = { code: 'WELCOME10', type: 'percent', value: 10, minOrder: 799, active: true };
  const flat: Coupon = { code: 'FESTIVE200', type: 'flat', value: 200, minOrder: 1499, active: true };
  const inactive: Coupon = { code: 'OLD', type: 'flat', value: 500, minOrder: 0, active: false };

  assert.equal(calculateCouponDiscount(1000, pct), 100);
  assert.equal(calculateCouponDiscount(500, pct), 0);
  assert.equal(calculateCouponDiscount(2000, flat), 200);
  assert.equal(calculateCouponDiscount(1000, flat), 0);
  assert.equal(calculateCouponDiscount(2000, inactive), 0);
});

test('calculateCartTotals computes subtotal, free shipping threshold, and net total', () => {
  const totals = calculateCartTotals(sampleCart, null, 79, 999);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 4097);
  assert.equal(totals.shippingFee, 0);
  assert.equal(totals.total, 4097);
  assert.equal(totals.freeShippingRemaining, 0);

  const smallItem: CartItem[] = [{ ...sampleCart[1], price: 699, quantity: 1 }];
  const smallTotals = calculateCartTotals(smallItem, null, 79, 999);
  assert.equal(smallTotals.shippingFee, 79);
  assert.equal(smallTotals.total, 778);
  assert.equal(smallTotals.freeShippingRemaining, 300);
});

test('calculateCartTotals applies shipping fee if coupon pulls total below threshold', () => {
  const item: CartItem[] = [{ ...sampleCart[1], price: 1100, mrp: 1500, quantity: 1 }];
  const coupon: Coupon = { code: 'FLAT200', type: 'flat', value: 200, minOrder: 1000, active: true };
  const totals = calculateCartTotals(item, coupon, 79, 999);
  assert.equal(totals.discount, 200);
  assert.equal(totals.shippingFee, 79);
  assert.equal(totals.total, 979);
});

test('Indian PIN code and phone validators', () => {
  assert.equal(isValidIndianPincode('400001'), true);
  assert.equal(isValidIndianPincode('110025'), true);
  assert.equal(isValidIndianPincode('012345'), false);
  assert.equal(isValidIndianPincode('40001'), false);

  assert.equal(isValidIndianPhone('9876543210'), true);
  assert.equal(isValidIndianPhone('+91 98765 43210'), true);
  assert.equal(isValidIndianPhone('12345'), false);
  assert.equal(normalizePhoneDigits('+91 98765 43210'), '9876543210');
});

test('calculatePartnerSplit distributes profit accurately without losing a rupee', () => {
  const split50 = calculatePartnerSplit(1001, {
    partnerOneName: 'A',
    partnerOneEmail: 'a@x.com',
    partnerOneSplit: 50,
    partnerTwoName: 'B',
    partnerTwoEmail: 'b@x.com',
    partnerTwoSplit: 50,
  });
  assert.equal(split50.partnerOneShare + split50.partnerTwoShare, 1001);

  const split60 = calculatePartnerSplit(2000, {
    partnerOneName: 'A',
    partnerOneEmail: 'a@x.com',
    partnerOneSplit: 60,
    partnerTwoName: 'B',
    partnerTwoEmail: 'b@x.com',
    partnerTwoSplit: 40,
  });
  assert.equal(split60.partnerOneShare, 1200);
  assert.equal(split60.partnerTwoShare, 800);
});

test('emailToInviteId sanitizes emails into valid Firestore doc IDs', () => {
  assert.equal(emailToInviteId('Partner.Two@Gmail.com'), 'partner_two_gmail_com');
  assert.match(emailToInviteId('a+b@example.co.in'), /^[a-z0-9_]+$/);
});

test('buildWhatsAppOrderUrl encodes brand, order ID, and never mentions external suppliers', () => {
  const url = buildWhatsAppOrderUrl('+91 99999 12345', {
    orderNumber: 'F612-2026-1042',
    customerName: 'Ananya Sharma',
    phone: '9811122233',
    address: '12 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    items: [
      {
        productId: 'p1',
        sku: 'F612-KR-01',
        name: 'Emerald Anarkali',
        size: 'M',
        price: 1699,
        quantity: 1,
        imageUrl: '/x.jpg',
      },
    ],
    total: 1699,
    paymentMethod: 'COD',
  });
  assert.ok(url.startsWith('https://wa.me/919999912345?text='));
  assert.ok(decodeURIComponent(url).includes('Fashion 612'));
  assert.ok(decodeURIComponent(url).includes('F612-2026-1042'));
  assert.ok(!decodeURIComponent(url).toLowerCase().includes('meesho'));

  // Blank or dummy placeholder numbers must never produce a link to a stranger
  assert.equal(
    buildWhatsAppOrderUrl('919876543210', {
      orderNumber: 'F612-2026-1043',
      customerName: 'Test',
      phone: '9811122233',
      address: '12 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
      items: [],
      total: 0,
      paymentMethod: 'COD',
    }),
    ''
  );
});

test('isPlaceholderPhone and resolveLivePartnerContact always prefer real live numbers', () => {
  assert.equal(isPlaceholderPhone('919876543210'), true);
  assert.equal(isPlaceholderPhone('9876543210'), true);
  assert.equal(isPlaceholderPhone('919988776655'), false);

  const resolved = resolveLivePartnerContact(
    {
      whatsappNumber: '919988776655',
      partnerOneName: 'Rehan',
      partnerOnePhone: '919988776655',
      partnerTwoName: 'Partner 2',
      partnerTwoPhone: '',
    },
    'partner1',
    'Old Name',
    '919876543210'
  );
  assert.equal(resolved.name, 'Rehan');
  assert.equal(resolved.phone, '919988776655');

  const emptyWhenOnlyPlaceholder = resolveLivePartnerContact(
    {
      whatsappNumber: '919876543210',
      partnerOneName: 'Rehan',
      partnerOnePhone: '919876543210',
      partnerTwoName: 'Partner 2',
      partnerTwoPhone: '',
    },
    'partner1',
    'Rehan',
    '919876543210'
  );
  assert.equal(emptyWhenOnlyPlaceholder.phone, '');
});

test('parseManualSizes supports comma-separated custom sizes, deduplicates, and caps length', () => {
  const first = parseManualSizes(' 28, 30, 32, m ', ['S', 'M']);
  assert.deepEqual(first.nextSizes, ['S', 'M', '28', '30', '32']);
  assert.deepEqual(first.added, ['28', '30', '32']);
  assert.equal(first.error, undefined);

  const bangles = parseManualSizes('2.4, 2.6, 2.8', []);
  assert.deepEqual(bangles.nextSizes, ['2.4', '2.6', '2.8']);

  const blank = parseManualSizes('   ', ['M']);
  assert.ok(blank.error);

  const tooLong = parseManualSizes('X'.repeat(40), ['M']);
  assert.ok(tooLong.error);
});

test('isSafeImageUrl blocks javascript, data, and protocol-relative URLs', () => {
  assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeImageUrl('/src/assets/images/item.jpg'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeImageUrl('//evil.com/x.png'), false);
  assert.equal(isSafeImageUrl(''), false);
});

test('sanitizeSpreadsheetCell neutralizes formula injection prefixes', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD|"/C calc"!A0'), "'=CMD|\"/C calc\"!A0");
  assert.equal(sanitizeSpreadsheetCell('+1+1'), "'+1+1");
  assert.equal(sanitizeSpreadsheetCell('-100'), "'-100");
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetCell('Priya Nair'), 'Priya Nair');
  assert.equal(sanitizeSpreadsheetCell(''), '');
});

test('generateOrderNumber emits collision-resistant Fashion 612 IDs', () => {
  const id1 = generateOrderNumber(new Date('2026-06-01'));
  const id2 = generateOrderNumber(new Date('2026-06-01'));
  assert.match(id1, /^F612-2026-[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(id1, id2);
});

test('isSafeImageUrl allows compressed raster base64 images and rejects SVG/HTML/oversized', () => {
  assert.equal(isSafeImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isSafeImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  assert.equal(isSafeImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl(`data:image/jpeg;base64,${'A'.repeat(450001)}`), false);
});

test('normalizeInstagramUrl and normalizeSafeExternalUrl return null when blank or unsafe', () => {
  assert.equal(normalizeInstagramUrl(''), null);
  assert.equal(normalizeInstagramUrl('   '), null);
  assert.equal(normalizeInstagramUrl('@fashion612.in'), 'https://instagram.com/fashion612.in');
  assert.equal(
    normalizeInstagramUrl('https://www.instagram.com/fashion612.in/'),
    'https://www.instagram.com/fashion612.in/'
  );
  assert.equal(normalizeSafeExternalUrl(''), null);
  assert.equal(normalizeSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSafeExternalUrl('https://youtube.com/@fashion612'), 'https://youtube.com/@fashion612');
});

test('generateTrackingCode produces unique valid tracking codes without duplicates', () => {
  const seen = new Set<string>();
  const fixedDate = new Date('2026-12-25');
  for (let i = 0; i < 50; i += 1) {
    const code = generateTrackingCode(seen, fixedDate);
    assert.equal(isValidTrackingCode(code), true);
    assert.ok(code.startsWith('F612-TRK-20261225-'));
    assert.equal(seen.has(code), false);
    seen.add(code);
  }
  assert.equal(isValidTrackingCode('INVALID-CODE'), false);
});

test('category helpers normalize, slugify, and deduplicate dynamic categories', () => {
  assert.equal(normalizeCategoryName('  Festive   Dupattas  '), 'Festive Dupattas');
  assert.equal(slugifyCategoryId('Co-ord Sets!'), 'co-ord-sets');
  assert.equal(slugifyCategoryId('Kids Wear 2026'), 'kids-wear-2026');
  assert.deepEqual(
    resolveCategoryNames(
      ['Kurtis', 'Sarees'],
      [{ name: 'sarees' }, { name: 'Dupattas' }],
      ['Gowns', 'dupattas']
    ),
    ['Kurtis', 'Sarees', 'Dupattas', 'Gowns']
  );
});

test('router parses shareable paths and matches products by slug', () => {
  assert.deepEqual(parseRoute('/'), { view: 'home' });
  assert.deepEqual(parseRoute('/category/sarees'), { view: 'category', categorySlug: 'sarees' });
  assert.deepEqual(parseRoute('/product/blush-rose-saree'), { view: 'product', productSlug: 'blush-rose-saree' });
  assert.deepEqual(parseRoute('/cart'), { view: 'cart' });
  assert.deepEqual(parseRoute('/checkout'), { view: 'checkout' });
  assert.deepEqual(parseRoute('/login'), { view: 'login' });
  assert.deepEqual(parseRoute('/signup'), { view: 'signup' });
  assert.deepEqual(parseRoute('/my-orders'), { view: 'my-orders' });
  assert.deepEqual(parseRoute('/wishlist'), { view: 'wishlist' });
  assert.deepEqual(parseRoute('/shipping-policy'), { view: 'legal', legalPage: 'shipping' });
  assert.equal(buildCategoryPath('Co-ord Sets'), '/category/co-ord-sets');
  assert.equal(buildProductPath({ id: 'p1', name: 'Blush Rose Saree' }), '/product/blush-rose-saree');

  const sampleProds = [
    { id: 'abc', name: 'Blush Rose Saree', productCode: 'F612-000002' },
  ] as Product[];
  assert.equal(matchProductBySlug(sampleProds, 'blush-rose-saree')?.id, 'abc');
  assert.equal(matchProductBySlug(sampleProds, 'f612-000002')?.id, 'abc');
});

test('buildOrderTrackingKey, parseSizeChartRows, and mapAuthErrorMessage work reliably', () => {
  assert.equal(buildOrderTrackingKey('f612-2026-abc123', '+91 98765 43210'), 'F612-2026-ABC123_9876543210');
  assert.equal(buildOrderTrackingKey('f612-2026-abc123', '123'), '');

  const pipeChart = parseSizeChartRows('Size | Bust | Length\nS | 36 | 44\nM | 38 | 44');
  assert.ok(pipeChart);
  assert.deepEqual(pipeChart.headers, ['Size', 'Bust', 'Length']);
  assert.equal(pipeChart.rows.length, 2);
  assert.deepEqual(pipeChart.rows[1], ['M', '38', '44']);
  const commaChart = parseSizeChartRows('Size,Bust,Length\nM,38,44');
  assert.ok(commaChart);
  assert.deepEqual(commaChart.rows[0], ['M', '38', '44']);
  assert.equal(parseSizeChartRows(''), null);

  assert.match(mapAuthErrorMessage({ code: 'auth/invalid-credential' }), /did not match/i);
  assert.match(mapAuthErrorMessage({ code: 'auth/email-already-in-use' }), /already exists/i);
});

test('formatWhatsAppDigits and formatIndianPhoneDisplay normalize all Indian phone formats to +91', () => {
  assert.equal(formatWhatsAppDigits('8828806839'), '918828806839');
  assert.equal(formatWhatsAppDigits('08828806839'), '918828806839');
  assert.equal(formatWhatsAppDigits('+91 88288 06839'), '918828806839');
  assert.equal(formatWhatsAppDigits('0091-88288-06839'), '918828806839');
  assert.equal(formatWhatsAppDigits('9108828806839'), '918828806839');
  assert.equal(formatWhatsAppDigits('91918828806839'), '918828806839');
  assert.equal(formatWhatsAppDigits('9876543210'), '');
  assert.equal(formatWhatsAppDigits('09876543210'), '');
  assert.equal(formatWhatsAppDigits('919876543210'), '');
  assert.equal(formatIndianPhoneDisplay('8828806839'), '+91 88288 06839');
  assert.equal(formatIndianPhoneDisplay('918828806839'), '+91 88288 06839');
  assert.equal(formatIndianPhoneDisplay('09876543210'), '');
});

test('resolveCategoryNames respects hiddenCategories for deleted built-ins while allowing re-added custom docs', () => {
  assert.deepEqual(
    resolveCategoryNames(
      ['Kurtis', 'Sarees', 'Lehengas', 'Menswear'],
      [{ name: 'Dupattas' }],
      [],
      ['Lehengas', 'menswear']
    ),
    ['Kurtis', 'Sarees', 'Dupattas']
  );

  // Re-adding a previously deleted built-in as a custom doc makes it visible again
  assert.deepEqual(
    resolveCategoryNames(
      ['Kurtis', 'Sarees'],
      [{ name: 'Sarees' }],
      [],
      ['Sarees']
    ),
    ['Kurtis', 'Sarees']
  );
});

test('computeProductDeliveryInfo supports automatic rolling days and manual daily dates in IST', () => {
  // 2026-12-26T10:00:00Z -> 2026-12-26 15:30 IST
  const fixedNow = new Date('2026-12-26T10:00:00Z');

  const auto = computeProductDeliveryInfo({ deliveryMode: 'auto', maxDeliveryDays: 5 }, fixedNow);
  assert.ok(auto);
  assert.equal(auto.mode, 'auto');
  assert.equal(auto.targetDate, '2026-12-31');
  assert.equal(auto.daysRemaining, 5);
  assert.equal(auto.isExpired, false);
  assert.match(auto.headline, /Reaches till/i);
  assert.match(auto.subline, /Max 5 days/i);

  const manualFuture = computeProductDeliveryInfo(
    { deliveryMode: 'manual', deliveryDate: '2026-12-29' },
    fixedNow
  );
  assert.ok(manualFuture);
  assert.equal(manualFuture.mode, 'manual');
  assert.equal(manualFuture.daysRemaining, 3);
  assert.equal(manualFuture.isExpired, false);
  assert.match(manualFuture.subline, /max 3 days/i);

  const manualToday = computeProductDeliveryInfo(
    { deliveryMode: 'manual', deliveryDate: '2026-12-26' },
    fixedNow
  );
  assert.ok(manualToday);
  assert.equal(manualToday.daysRemaining, 0);
  assert.match(manualToday.headline, /today/i);

  const manualExpired = computeProductDeliveryInfo(
    { deliveryMode: 'manual', deliveryDate: '2026-12-20' },
    fixedNow
  );
  assert.ok(manualExpired);
  assert.equal(manualExpired.isExpired, true);
  assert.match(manualExpired.headline, /updating soon/i);

  assert.equal(computeProductDeliveryInfo({}, fixedNow), null);
});

test('isCouponExpired, isCouponLimitReached, and evaluateCouponForItems enforce expiry, maxUses, and productIds', () => {
  const now = new Date('2026-12-26T10:00:00+05:30');
  const items = [
    { productId: 'kurti-1', price: 1000, quantity: 1 },
    { productId: 'saree-2', price: 2000, quantity: 1 },
  ];

  const expiredCp: Coupon = {
    code: 'OLD20',
    type: 'percent',
    value: 20,
    minOrder: 0,
    active: true,
    expiresAt: '2026-12-25',
  };
  assert.equal(isCouponExpired(expiredCp, now), true);
  assert.equal(evaluateCouponForItems(items, expiredCp, now).valid, false);
  assert.equal(calculateCouponDiscount(3000, expiredCp, now), 0);

  const validTodayCp: Coupon = {
    ...expiredCp,
    code: 'TODAY20',
    expiresAt: '2026-12-26',
  };
  assert.equal(isCouponExpired(validTodayCp, now), false);
  assert.equal(evaluateCouponForItems(items, validTodayCp, now).discount, 600);

  const maxedCp: Coupon = {
    code: 'FIRST10',
    type: 'flat',
    value: 200,
    minOrder: 500,
    active: true,
    maxUses: 10,
    usedCount: 10,
  };
  assert.equal(isCouponLimitReached(maxedCp), true);
  assert.equal(evaluateCouponForItems(items, maxedCp, now).valid, false);

  const oneLeftCp: Coupon = { ...maxedCp, usedCount: 9 };
  assert.equal(isCouponLimitReached(oneLeftCp), false);
  assert.equal(evaluateCouponForItems(items, oneLeftCp, now).discount, 200);

  const productOnlyCp: Coupon = {
    code: 'KURTI15',
    type: 'percent',
    value: 15,
    minOrder: 800,
    active: true,
    productIds: ['kurti-1'],
  };
  const evalMatch = evaluateCouponForItems(items, productOnlyCp, now);
  assert.equal(evalMatch.valid, true);
  assert.equal(evalMatch.eligibleSubtotal, 1000);
  // 15% applies ONLY to kurti-1 (₹1,000), NOT saree-2 (₹2,000)
  assert.equal(evalMatch.discount, 150);

  const evalMissing = evaluateCouponForItems(
    [{ productId: 'saree-2', price: 2000, quantity: 1 }],
    productOnlyCp,
    now
  );
  assert.equal(evalMissing.valid, false);
  assert.match(evalMissing.reason || '', /specific/i);
});

test('formatFriendlyError reports exact failing collection path and auth state', () => {
  const makePermError = (path: string, authInfo: { userId?: string; emailVerified?: boolean }) =>
    new Error(
      JSON.stringify({
        error: 'Missing or insufficient permissions.',
        operationType: 'write',
        path,
        authInfo,
      })
    );

  const okAuth = { userId: 'u1', emailVerified: true };

  assert.match(formatFriendlyError(makePermError('products/p1', {})), /not signed in/i);
  assert.match(
    formatFriendlyError(makePermError('products/p1', { userId: 'u1', emailVerified: false })),
    /not verified/i
  );
  assert.match(formatFriendlyError(makePermError('products/p1/gallery/img_1', okAuth)), /photos/i);
  assert.match(formatFriendlyError(makePermError('products/p1/variants', okAuth)), /variant stock/i);
  assert.match(formatFriendlyError(makePermError('productCosts/p1', okAuth)), /supplier note/i);
  assert.match(formatFriendlyError(makePermError('counters/productCode', okAuth)), /product code/i);
  assert.match(formatFriendlyError(makePermError('categories/new-cat', okAuth)), /category/i);
  assert.match(formatFriendlyError(makePermError('products/p1', okAuth)), /MRP \(≥ Price\)/i);
});

test('WhatsApp order and enquiry links clearly include Colour, Size, Qty, and price', () => {
  const orderUrl = buildWhatsAppOrderUrl('9876543211', {
    orderNumber: 'F612-2026-XYZ123',
    customerName: 'Aarav',
    phone: '9123456789',
    address: 'MG Road',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
    paymentMethod: 'COD',
    total: 300,
    items: [
      {
        productId: 'p1',
        sku: 'PL-1',
        name: "Men's Polo T-Shirt",
        size: 'L',
        color: 'Brown',
        price: 300,
        quantity: 1,
        imageUrl: '/b.jpg',
      },
    ],
  });
  const decoded = decodeURIComponent(orderUrl);
  assert.match(decoded, /Men's Polo T-Shirt — Colour: Brown, Size: L, Qty: 1 — ₹300/);

  const prodUrl = decodeURIComponent(
    buildWhatsAppProductUrl('9876543211', "Men's Polo T-Shirt", 300, 'L', 'Brown')
  );
  assert.match(prodUrl, /Colour: Brown, Size: L/);
});



