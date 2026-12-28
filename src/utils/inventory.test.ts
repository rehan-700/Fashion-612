import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultVariants,
  buildVariantId,
  canTransitionOrderStatus,
  computeVariantAvailable,
  filterAndSortCatalog,
  formatColorAwareProductTitle,
  formatProductCode,
  getActiveColorOptions,
  getCartItemKey,
  getColorAvailableStock,
  getEffectiveColorPrice,
  getGalleryImagesForColor,
  getNormalizedColorOptions,
  getProductAvailableStock,
  isCustomerVisibleProduct,
  isLegacyTestProduct,
  isLowStock,
  isProductPurchasable,
  isRevenueEligibleOrder,
  isValidProductCode,
  isVariantPurchasable,
  normalizeHexColor,
  planOrderInventoryTransition,
  stripPrivateProductFields,
  suggestColorHex,
  validateCartAgainstStock,
} from './inventory';
import { getInitialPaymentStatus, getRazorpayGatewayStatus, isPaymentMethodAvailable } from './payment';
import { Product } from '../types';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    productCode: 'F612-000001',
    sku: 'F612-KR-01',
    name: 'Emerald Anarkali',
    category: 'Kurtis',
    description: 'Silk anarkali',
    color: 'Emerald Green',
    colors: ['Emerald Green', 'Black'],
    price: 1699,
    mrp: 2999,
    stock: 10,
    sizes: ['S', 'M', 'L'],
    variants: [
      { variantId: buildVariantId('S', 'Emerald Green'), size: 'S', color: 'Emerald Green', physicalStock: 4, reservedStock: 1 },
      { variantId: buildVariantId('M', 'Emerald Green'), size: 'M', color: 'Emerald Green', physicalStock: 5, reservedStock: 5 },
      { variantId: buildVariantId('L', 'Black'), size: 'L', color: 'Black', physicalStock: 3, reservedStock: 0, manualOutOfStock: true },
    ],
    featured: true,
    active: true,
    badge: 'Bestseller',
    imageUrl: '/a.jpg',
    ratingAvg: 4.8,
    ratingCount: 20,
    createdAt: 1000,
  },
  {
    id: 'p2',
    productCode: 'F612-000002',
    sku: 'F612-SR-02',
    name: 'Blush Organza Saree',
    category: 'Sarees',
    description: 'Organza saree',
    color: 'Blush Rose',
    price: 1899,
    mrp: 1899,
    stock: 2,
    sizes: ['Free Size'],
    featured: false,
    active: true,
    badge: 'New Arrival',
    imageUrl: '/b.jpg',
    ratingAvg: 4.9,
    ratingCount: 5,
    createdAt: 2000,
  },
  {
    id: 'p3',
    productCode: 'F612-000003',
    sku: 'F612-MN-03',
    name: 'Charcoal Kurta',
    category: 'Menswear',
    description: 'Mens kurta',
    color: 'Charcoal',
    price: 2299,
    mrp: 3500,
    stock: 0,
    sizes: ['M', 'L'],
    manualOutOfStock: true,
    featured: false,
    active: true,
    imageUrl: '/c.jpg',
    createdAt: 3000,
  },
];

test('formatProductCode produces sequential permanent F612 codes', () => {
  assert.equal(formatProductCode(1), 'F612-000001');
  assert.equal(formatProductCode(42), 'F612-000042');
  assert.equal(formatProductCode(123456), 'F612-123456');
  assert.equal(isValidProductCode('F612-000001'), true);
  assert.equal(isValidProductCode('F612-KR-01'), false);
});

test('variant available stock subtracts reserved and respects manualOutOfStock', () => {
  assert.equal(computeVariantAvailable({ physicalStock: 10, reservedStock: 3 }), 7);
  assert.equal(computeVariantAvailable({ physicalStock: 2, reservedStock: 5 }), 0);
  assert.equal(computeVariantAvailable({ physicalStock: 10, reservedStock: 0, manualOutOfStock: true }), 0);
});

test('product available stock aggregates variants and honors product-level manual OOS', () => {
  assert.equal(getProductAvailableStock(sampleProducts[0]), 3);
  assert.equal(isProductPurchasable(sampleProducts[0]), true);
  assert.equal(isProductPurchasable(sampleProducts[2]), false);
  assert.equal(isVariantPurchasable(sampleProducts[0], sampleProducts[0].variants![2]), false);
  assert.equal(isLowStock(3), true);
  assert.equal(isLowStock(0), false);
  assert.equal(isLowStock(8), false);
});

test('validateCartAgainstStock blocks overselling and manual OOS variants', () => {
  const issues = validateCartAgainstStock(
    [
      {
        productId: 'p1',
        sku: 'F612-KR-01',
        name: 'Emerald Anarkali',
        category: 'Kurtis',
        size: 'S',
        color: 'Emerald Green',
        price: 1699,
        mrp: 2999,
        quantity: 4, // only 3 available (4 - 1 reserved)
        imageUrl: '/a.jpg',
      },
      {
        productId: 'p1',
        sku: 'F612-KR-01',
        name: 'Emerald Anarkali',
        category: 'Kurtis',
        size: 'L',
        color: 'Black',
        price: 1699,
        mrp: 2999,
        quantity: 1, // manually OOS
        imageUrl: '/a.jpg',
      },
    ],
    sampleProducts
  );
  assert.equal(issues.length, 2);
  assert.equal(issues[0].available, 3);
  assert.equal(issues[1].available, 0);
});

test('getCartItemKey separates same product across different colors and sizes', () => {
  const k1 = getCartItemKey({ productId: 'p1', size: 'M', color: 'Black' });
  const k2 = getCartItemKey({ productId: 'p1', size: 'M', color: 'Emerald Green' });
  const k3 = getCartItemKey({ productId: 'p1', size: 'L', color: 'Black' });
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
});

test('order inventory transitions are idempotent and never auto-restock returns', () => {
  const placed = { status: 'placed' as const, stockReserved: true, stockDeducted: false };
  assert.deepEqual(planOrderInventoryTransition(placed, 'confirmed'), {
    action: 'none',
    nextStockReserved: true,
    nextStockDeducted: false,
  });
  assert.deepEqual(planOrderInventoryTransition(placed, 'shipped'), {
    action: 'deduct_shipped',
    nextStockReserved: false,
    nextStockDeducted: true,
  });
  const alreadyShipped = { status: 'shipped' as const, stockReserved: false, stockDeducted: true };
  assert.deepEqual(planOrderInventoryTransition(alreadyShipped, 'delivered'), {
    action: 'none',
    nextStockReserved: false,
    nextStockDeducted: true,
  });
  assert.deepEqual(planOrderInventoryTransition(placed, 'cancelled'), {
    action: 'release_reserved',
    nextStockReserved: false,
    nextStockDeducted: false,
  });
  // Returned orders must NOT auto-restock
  assert.deepEqual(planOrderInventoryTransition(alreadyShipped, 'returned'), {
    action: 'none',
    nextStockReserved: false,
    nextStockDeducted: true,
  });
});

test('order status transitions prevent invalid jumps', () => {
  assert.equal(canTransitionOrderStatus('placed', 'processing'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'returned'), true);
  assert.equal(canTransitionOrderStatus('cancelled', 'shipped'), false);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled'), false);
});

test('filterAndSortCatalog supports code search, price, size, color, sale, and newest sort', () => {
  const byCode = filterAndSortCatalog(sampleProducts, {
    category: 'All',
    searchQuery: 'F612-000002',
    sortBy: 'featured',
  });
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].id, 'p2');

  const bySaleAndColor = filterAndSortCatalog(sampleProducts, {
    category: 'All',
    searchQuery: '',
    collectionTag: 'sale',
    color: 'emerald',
    size: 'M',
    minPrice: 1000,
    maxPrice: 2000,
    sortBy: 'price-asc',
  });
  assert.equal(bySaleAndColor.length, 1);
  assert.equal(bySaleAndColor[0].id, 'p1');

  const newest = filterAndSortCatalog(sampleProducts, {
    category: 'All',
    searchQuery: '',
    sortBy: 'newest',
  });
  assert.equal(newest[0].id, 'p3');
});

test('stripPrivateProductFields removes any Meesho or cost fields defensively', () => {
  const cleaned = stripPrivateProductFields({
    id: 'p1',
    name: 'Test',
    sku: 'F612-1',
    meeshoProductCode: 'MSH-SECRET-99',
    costPrice: 500,
    sourcingMethod: 'meesho',
    supplierNotes: 'secret supplier',
  }) as unknown as Record<string, unknown>;
  assert.equal('meeshoProductCode' in cleaned, false);
  assert.equal('costPrice' in cleaned, false);
  assert.equal('sourcingMethod' in cleaned, false);
  assert.equal('supplierNotes' in cleaned, false);
});

test('revenue calculation excludes cancelled, returned, failed, and refunded orders', () => {
  assert.equal(isRevenueEligibleOrder({ status: 'delivered', paymentStatus: 'cod_pending' }), true);
  assert.equal(isRevenueEligibleOrder({ status: 'cancelled', paymentStatus: 'cod_pending' }), false);
  assert.equal(isRevenueEligibleOrder({ status: 'returned', paymentStatus: 'paid' }), false);
  assert.equal(isRevenueEligibleOrder({ status: 'placed', paymentStatus: 'failed' }), false);
});

test('payment module keeps COD available and reports Razorpay honestly as unavailable', () => {
  const status = getRazorpayGatewayStatus({ onlinePaymentsEnabled: false });
  assert.equal(status.configured, false);
  assert.equal(status.mode, 'unavailable');
  assert.equal(isPaymentMethodAvailable('COD', { codEnabled: true, onlinePaymentsEnabled: false }), true);
  assert.equal(isPaymentMethodAvailable('RAZORPAY', { codEnabled: true, onlinePaymentsEnabled: false }), false);
  assert.equal(getInitialPaymentStatus('COD'), 'cod_pending');
});

test('buildDefaultVariants preserves total stock exactly', () => {
  const variants = buildDefaultVariants(['S', 'M', 'L'], ['Black', 'Ivory'], 10);
  assert.equal(variants.length, 6);
  const sum = variants.reduce((acc, v) => acc + v.physicalStock, 0);
  assert.equal(sum, 10);
});

test('isLegacyTestProduct and isCustomerVisibleProduct block test, draft, and hidden items', () => {
  assert.equal(isLegacyTestProduct({ id: 't1', name: 'Kaise chal raha haj', description: '' }), true);
  assert.equal(isLegacyTestProduct({ id: 't2', name: 'Loose fit tshirt', description: '' }), true);
  assert.equal(isLegacyTestProduct({ id: 't3', name: 'Blush Rose Saree', description: '' }), false);

  assert.equal(isCustomerVisibleProduct({ id: 'v1', name: 'Blush Rose Saree', description: '', active: true, status: 'published' }), true);
  assert.equal(isCustomerVisibleProduct({ id: 'v2', name: 'Blush Rose Saree', description: '', active: true, status: 'draft' }), false);
  assert.equal(isCustomerVisibleProduct({ id: 'v3', name: 'Blush Rose Saree', description: '', active: true, status: 'hidden' }), false);
  assert.equal(isCustomerVisibleProduct({ id: 'v4', name: 'Kaise chal raha haj', description: '', active: true, status: 'published' }), false);
});

test('search ignores selected category filter and searches entire catalog', () => {
  const results = filterAndSortCatalog(sampleProducts, {
    category: 'Kurtis',
    searchQuery: 'organza saree',
    sortBy: 'popular',
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'p2');
});

test('stripPrivateProductFields removes supplierLink and supports out_for_delivery transition', () => {
  const cleaned = stripPrivateProductFields({
    id: 'p1',
    name: 'Test',
    sku: 'F612-1',
    supplierLink: 'https://secret.example.com/item',
    costPrice: 500,
  }) as unknown as Record<string, unknown>;
  assert.equal('supplierLink' in cleaned, false);
  assert.equal(canTransitionOrderStatus('shipped', 'out_for_delivery'), true);
  assert.equal(canTransitionOrderStatus('out_for_delivery', 'delivered'), true);
});

test('suggestColorHex and normalizeHexColor map common fashion colours accurately', () => {
  assert.equal(suggestColorHex('Brown'), '#6F4E37');
  assert.equal(suggestColorHex('White'), '#FFFFFF');
  assert.equal(suggestColorHex('Black'), '#161616');
  assert.equal(suggestColorHex('Maroon'), '#800020');
  assert.equal(suggestColorHex('Deep Navy Blue'), '#1B2A4A');
  assert.equal(normalizeHexColor('#abc', 'Black'), '#AABBCC');
  assert.equal(normalizeHexColor('invalid', 'Olive'), '#556B2F');
});

test('colour options migrate legacy products, respect active toggle, and compute price overrides', () => {
  const legacy: Product = {
    ...sampleProducts[1],
    colorOptions: undefined,
    color: 'Blush Rose',
  };
  const migrated = getNormalizedColorOptions(legacy);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].name, 'Blush Rose');
  assert.equal(migrated[0].active, true);

  const polo: Product = {
    ...sampleProducts[0],
    id: 'polo-1',
    name: "Men's Polo T-Shirt",
    price: 300,
    mrp: 599,
    colorOptions: [
      { name: 'Brown', hex: '#6F4E37', active: true, sortOrder: 0 },
      { name: 'White', hex: '#FFFFFF', active: true, price: 349, sortOrder: 1 },
      { name: 'Maroon', hex: '#800020', active: false, sortOrder: 2 },
    ],
    variants: [
      { variantId: buildVariantId('M', 'Brown'), size: 'M', color: 'Brown', physicalStock: 10, reservedStock: 0 },
      { variantId: buildVariantId('L', 'Brown'), size: 'L', color: 'Brown', physicalStock: 10, reservedStock: 0 },
      { variantId: buildVariantId('M', 'White'), size: 'M', color: 'White', physicalStock: 0, reservedStock: 0 },
      { variantId: buildVariantId('M', 'Maroon'), size: 'M', color: 'Maroon', physicalStock: 5, reservedStock: 0 },
    ],
  };

  assert.deepEqual(
    getActiveColorOptions(polo).map((c) => c.name),
    ['Brown', 'White']
  );
  assert.equal(getEffectiveColorPrice(polo, 'Brown'), 300);
  assert.equal(getEffectiveColorPrice(polo, 'White'), 349);
  assert.equal(getColorAvailableStock(polo, 'Brown'), 20);
  assert.equal(getColorAvailableStock(polo, 'White'), 0);
  assert.equal(getColorAvailableStock(polo, 'Maroon'), 0);

  // Search/filter must match active colours and exclude inactive Maroon
  assert.equal(
    filterAndSortCatalog([polo], { category: 'All', searchQuery: 'brown polo', sortBy: 'featured' }).length,
    1
  );
  assert.equal(
    filterAndSortCatalog([polo], { category: 'All', searchQuery: '', color: 'maroon', sortBy: 'featured' }).length,
    0
  );

  // Inactive colour in cart must fail validation
  const cartIssues = validateCartAgainstStock(
    [
      {
        productId: 'polo-1',
        sku: polo.sku,
        name: polo.name,
        category: polo.category,
        size: 'M',
        color: 'Maroon',
        price: 300,
        mrp: 599,
        quantity: 1,
        imageUrl: '/a.jpg',
      },
    ],
    [polo]
  );
  assert.equal(cartIssues.length, 1);
  assert.match(cartIssues[0].message, /no longer available/i);
});

test('getGalleryImagesForColor strictly isolates photos per colour and never mixes colours', () => {
  const polo: Product = {
    ...sampleProducts[0],
    imageUrl: '/brown-1.jpg',
    colorOptions: [
      { name: 'Brown', hex: '#6F4E37', active: true, sortOrder: 0 },
      { name: 'White', hex: '#FFFFFF', active: true, sortOrder: 1 },
    ],
  };
  const gallery = [
    { id: 'g1', color: 'Brown', imageUrl: '/brown-1.jpg', sortOrder: 0 },
    { id: 'g2', color: 'Brown', imageUrl: '/brown-2.jpg', sortOrder: 1 },
    { id: 'g3', color: 'White', imageUrl: '/white-1.jpg', sortOrder: 2 },
    { id: 'g4', color: 'White', imageUrl: '/white-2.jpg', sortOrder: 3 },
  ];

  assert.deepEqual(getGalleryImagesForColor(polo, 'Brown', gallery), ['/brown-1.jpg', '/brown-2.jpg']);
  assert.deepEqual(getGalleryImagesForColor(polo, 'White', gallery), ['/white-1.jpg', '/white-2.jpg']);
});

test('formatColorAwareProductTitle swaps colour word in title when another colour is selected', () => {
  const polo: Product = {
    ...sampleProducts[0],
    name: "Premium Men's Brown Polo T-Shirt",
    color: 'Brown',
    colorOptions: [
      { name: 'Brown', hex: '#6F4E37', active: true, sortOrder: 0 },
      { name: 'Black', hex: '#161616', active: true, sortOrder: 1 },
      { name: 'White', hex: '#FFFFFF', active: true, sortOrder: 2 },
      { name: 'Beige', hex: '#DCC9B1', active: true, sortOrder: 3 },
    ],
  };

  assert.equal(formatColorAwareProductTitle(polo, 'Brown'), "Premium Men's Brown Polo T-Shirt");
  assert.equal(formatColorAwareProductTitle(polo, 'Black'), "Premium Men's Black Polo T-Shirt");
  assert.equal(formatColorAwareProductTitle(polo, 'Beige'), "Premium Men's Beige Polo T-Shirt");
  assert.equal(formatColorAwareProductTitle(polo, 'Standard'), "Premium Men's Brown Polo T-Shirt");

  // Preserve uppercase / lowercase style
  const upperTitle: Product = { ...polo, name: 'BROWN POLO TSHIRT' };
  assert.equal(formatColorAwareProductTitle(upperTitle, 'Black'), 'BLACK POLO TSHIRT');

  // Product without colour word in title stays untouched
  const neutralTitle: Product = { ...polo, name: "Premium Men's Polo T-Shirt" };
  assert.equal(formatColorAwareProductTitle(neutralTitle, 'Black'), "Premium Men's Polo T-Shirt");

  // Single-colour product stays untouched
  const singleColor: Product = {
    ...sampleProducts[0],
    name: "Men's Brown Polo T-Shirt",
    color: 'Brown',
    colorOptions: [{ name: 'Brown', hex: '#6F4E37', active: true, sortOrder: 0 }],
  };
  assert.equal(formatColorAwareProductTitle(singleColor, 'Black'), "Men's Brown Polo T-Shirt");
});
