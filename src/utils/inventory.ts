import {
  CartItem,
  Order,
  OrderStatus,
  Product,
  ProductStatus,
  ProductVariant,
} from '../types';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

const LEGACY_TEST_PRODUCT_SNIPPETS = [
  'kaise chal raha haj',
  'kaise chal raha hai',
  'loose fit tshirt',
  'kyun nhi ho rahi padhai',
];

export function isLegacyTestProduct(product: Pick<Product, 'name' | 'description' | 'id'>): boolean {
  const name = (product.name || '').trim().toLowerCase();
  const desc = (product.description || '').trim().toLowerCase();
  const id = (product.id || '').trim().toLowerCase();
  return LEGACY_TEST_PRODUCT_SNIPPETS.some(
    (snippet) => name.includes(snippet) || desc.includes(snippet) || id.includes('kaise-chal-raha')
  );
}

export function getProductStatus(product: Pick<Product, 'status' | 'active' | 'archived'>): ProductStatus {
  if (product.status === 'draft' || product.status === 'published' || product.status === 'hidden') {
    return product.status;
  }
  if (product.archived || !product.active) return 'hidden';
  return 'published';
}

export function isCustomerVisibleProduct(product: Pick<Product, 'status' | 'active' | 'archived' | 'name' | 'description' | 'id'>): boolean {
  if (isLegacyTestProduct(product)) return false;
  if (product.archived) return false;
  const status = getProductStatus(product);
  return status === 'published' && product.active !== false;
}

export function formatProductCode(sequence: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(sequence) ? sequence : 1));
  return `F612-${String(safe).padStart(6, '0')}`;
}

export function isValidProductCode(code?: string): boolean {
  return /^F612-[0-9]{6,}$/.test((code || '').trim().toUpperCase());
}

function slugPart(raw: string): string {
  const clean = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return clean || 'default';
}

export function buildVariantId(size: string, color?: string): string {
  return `${slugPart(size || 'Free Size')}__${slugPart(color || 'Standard')}`;
}

export function getPrimaryColor(product: Pick<Product, 'color' | 'colors'>): string {
  if (Array.isArray(product.colors) && product.colors.length > 0 && product.colors[0].trim()) {
    return product.colors[0].trim();
  }
  if (product.color && product.color.trim()) {
    return product.color.trim();
  }
  return 'Standard';
}

export function getProductColors(product: Pick<Product, 'color' | 'colors'>): string[] {
  const list: string[] = [];
  const seen = new Set<string>();
  const push = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    list.push(clean);
  };
  if (Array.isArray(product.colors)) {
    product.colors.forEach(push);
  }
  if (list.length === 0 && product.color) {
    push(product.color);
  }
  if (list.length === 0) {
    list.push('Standard');
  }
  return list;
}

export function buildDefaultVariants(
  sizes: string[],
  colors: string[],
  totalStock: number
): ProductVariant[] {
  const cleanSizes = sizes.length > 0 ? sizes : ['Free Size'];
  const cleanColors = colors.length > 0 ? colors : ['Standard'];
  const combos = cleanSizes.length * cleanColors.length;
  const safeTotal = Math.max(0, Math.floor(Number.isFinite(totalStock) ? totalStock : 0));
  const base = combos > 0 ? Math.floor(safeTotal / combos) : 0;
  let remainder = combos > 0 ? safeTotal % combos : 0;
  const variants: ProductVariant[] = [];

  for (const color of cleanColors) {
    for (const size of cleanSizes) {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      variants.push({
        variantId: buildVariantId(size, color),
        size,
        color,
        physicalStock: base + extra,
        reservedStock: 0,
        manualOutOfStock: false,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
      });
    }
  }
  return variants;
}

export function computeVariantAvailable(variant: Pick<ProductVariant, 'physicalStock' | 'reservedStock' | 'manualOutOfStock'>): number {
  if (variant.manualOutOfStock) return 0;
  const physical = Math.max(0, Math.floor(Number(variant.physicalStock) || 0));
  const reserved = Math.max(0, Math.floor(Number(variant.reservedStock) || 0));
  return Math.max(0, physical - reserved);
}

export function getResolvedVariants(product: Product): ProductVariant[] {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants;
  }
  return buildDefaultVariants(
    product.sizes || ['Free Size'],
    getProductColors(product),
    product.stock ?? 0
  );
}

export function findVariant(
  product: Product,
  size: string,
  color?: string
): ProductVariant | null {
  const variants = getResolvedVariants(product);
  const chosenColor = (color || getPrimaryColor(product)).trim();
  const targetId = buildVariantId(size, chosenColor);
  const exact = variants.find((v) => v.variantId === targetId);
  if (exact) return exact;
  const bySize = variants.find(
    (v) => v.size.toLowerCase() === (size || '').trim().toLowerCase()
  );
  return bySize || variants[0] || null;
}

export function isProductPurchasable(product: Product): boolean {
  if (!isCustomerVisibleProduct(product) || product.manualOutOfStock) return false;
  return getProductAvailableStock(product) > 0;
}

export function isVariantPurchasable(product: Product, variant: ProductVariant | null): boolean {
  if (!variant) return false;
  if (!isCustomerVisibleProduct(product) || product.manualOutOfStock) return false;
  if (variant.manualOutOfStock) return false;
  return computeVariantAvailable(variant) > 0;
}

export function getProductAvailableStock(product: Product): number {
  if (!product.active || product.archived || product.manualOutOfStock) return 0;
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.reduce((sum, v) => sum + computeVariantAvailable(v), 0);
  }
  const physical = Math.max(0, Math.floor(Number(product.stock) || 0));
  const reserved = Math.max(0, Math.floor(Number(product.reservedStockTotal) || 0));
  return Math.max(0, physical - reserved);
}

export function getVariantAvailableStock(
  product: Product,
  size: string,
  color?: string
): number {
  if (!product.active || product.archived || product.manualOutOfStock) return 0;
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const variant = findVariant(product, size, color);
    return variant ? computeVariantAvailable(variant) : 0;
  }
  const physical = Math.max(0, Math.floor(Number(product.stock) || 0));
  const reserved = Math.max(0, Math.floor(Number(product.reservedStockTotal) || 0));
  return Math.max(0, physical - reserved);
}

export function isLowStock(
  availableStock: number,
  threshold = DEFAULT_LOW_STOCK_THRESHOLD
): boolean {
  return availableStock > 0 && availableStock <= threshold;
}

export interface StockValidationIssue {
  productId: string;
  size: string;
  color: string;
  requested: number;
  available: number;
  message: string;
}

export function validateCartAgainstStock(
  items: CartItem[],
  products: Product[]
): StockValidationIssue[] {
  const byId = new Map<string, Product>();
  products.forEach((p) => byId.set(p.id, p));

  const issues: StockValidationIssue[] = [];
  for (const item of items) {
    const prod = byId.get(item.productId);
    const color = item.color || (prod ? getPrimaryColor(prod) : 'Standard');
    if (!prod || !prod.active || prod.archived) {
      issues.push({
        productId: item.productId,
        size: item.size,
        color,
        requested: item.quantity,
        available: 0,
        message: `${item.name} is no longer available.`,
      });
      continue;
    }
    const available = getVariantAvailableStock(prod, item.size, color);
    if (available <= 0) {
      issues.push({
        productId: item.productId,
        size: item.size,
        color,
        requested: item.quantity,
        available: 0,
        message: `${item.name} (${item.size}${color !== 'Standard' ? `, ${color}` : ''}) is currently out of stock.`,
      });
    } else if (item.quantity > available) {
      issues.push({
        productId: item.productId,
        size: item.size,
        color,
        requested: item.quantity,
        available,
        message: `Only ${available} left for ${item.name} (${item.size}${color !== 'Standard' ? `, ${color}` : ''}).`,
      });
    }
  }
  return issues;
}

export function getCartItemKey(item: Pick<CartItem, 'productId' | 'size' | 'color'>): string {
  return `${item.productId}::${slugPart(item.size)}::${slugPart(item.color || 'Standard')}`;
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'placed':
    case 'pending':
      return 'Pending';
    case 'confirmed':
      return 'Confirmed';
    case 'processing':
      return 'Processing';
    case 'shipped':
      return 'Shipped';
    case 'out_for_delivery':
      return 'Out for Delivery';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
    case 'returned':
      return 'Returned';
    default:
      return status;
  }
}

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'cancelled'],
  pending: ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'cancelled'],
  confirmed: ['processing', 'shipped', 'out_for_delivery', 'cancelled'],
  processing: ['shipped', 'out_for_delivery', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'returned'],
  out_for_delivery: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface PlannedStockTransition {
  action: 'none' | 'deduct_shipped' | 'release_reserved';
  nextStockReserved: boolean;
  nextStockDeducted: boolean;
}

/**
 * Computes idempotent inventory transitions for an order status change.
 * Returned orders never auto-restock; admins must explicitly approve restock after inspection.
 */
export function planOrderInventoryTransition(
  order: Pick<Order, 'status' | 'stockReserved' | 'stockDeducted'>,
  nextStatus: OrderStatus
): PlannedStockTransition {
  const reserved = Boolean(order.stockReserved);
  const deducted = Boolean(order.stockDeducted);

  if (
    (nextStatus === 'shipped' || nextStatus === 'out_for_delivery' || nextStatus === 'delivered') &&
    reserved &&
    !deducted
  ) {
    return {
      action: 'deduct_shipped',
      nextStockReserved: false,
      nextStockDeducted: true,
    };
  }

  if (nextStatus === 'cancelled' && reserved && !deducted) {
    return {
      action: 'release_reserved',
      nextStockReserved: false,
      nextStockDeducted: false,
    };
  }

  return {
    action: 'none',
    nextStockReserved: reserved,
    nextStockDeducted: deducted,
  };
}

export interface CatalogFilterOptions {
  category: string;
  searchQuery: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  size?: string;
  color?: string;
  collectionTag?: 'all' | 'new' | 'sale' | 'bestsellers';
  sortBy: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'popular';
}

export function extractTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof ts === 'object' && ts !== null) {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      try {
        return obj.toMillis();
      } catch {
        // fallback below
      }
    }
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000;
    }
  }
  return 0;
}

export function filterAndSortCatalog(
  products: Product[],
  options: CatalogFilterOptions
): Product[] {
  const q = options.searchQuery.trim().toLowerCase();
  const minP = options.minPrice != null && options.minPrice > 0 ? options.minPrice : null;
  const maxP = options.maxPrice != null && options.maxPrice > 0 ? options.maxPrice : null;
  const targetSize = (options.size || '').trim().toLowerCase();
  const targetColor = (options.color || '').trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (!isCustomerVisibleProduct(p)) return false;
    // When a search query is active, search the ENTIRE catalog ignoring the selected category tab.
    if (!q && options.category !== 'All' && (p.category || '').toLowerCase() !== options.category.toLowerCase()) {
      return false;
    }
    if (minP !== null && p.price < minP) return false;
    if (maxP !== null && p.price > maxP) return false;
    if (targetSize) {
      const sizes = (p.sizes || []).map((s) => s.toLowerCase());
      if (!sizes.includes(targetSize)) return false;
    }
    if (targetColor) {
      const prodColors = getProductColors(p).map((c) => c.toLowerCase());
      const matchesColor = prodColors.some((c) => c.includes(targetColor));
      if (!matchesColor) return false;
    }
    if (options.collectionTag === 'new') {
      const badge = (p.badge || '').toLowerCase();
      if (!badge.includes('new') && !badge.includes('everyday')) return false;
    } else if (options.collectionTag === 'sale') {
      if (!(p.mrp > p.price)) return false;
    } else if (options.collectionTag === 'bestsellers') {
      const badge = (p.badge || '').toLowerCase();
      if (!badge.includes('best') && (p.ratingCount ?? 0) < 1) return false;
    }
    if (!q) return true;
    const terms = q.split(/\s+/).filter(Boolean);
    const haystack = [
      p.name || '',
      p.productCode || '',
      p.sku || '',
      p.category || '',
      p.fabric || '',
      p.fitShape || '',
      p.occasion || '',
      p.pattern || '',
      p.genericName || '',
      p.brand || '',
      p.sleeveLength || '',
      p.description || '',
      p.color || '',
      ...getProductColors(p),
      ...(p.sizes || []),
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });

  if (options.sortBy === 'price-asc') {
    return [...filtered].sort((a, b) => a.price - b.price);
  }
  if (options.sortBy === 'price-desc') {
    return [...filtered].sort((a, b) => b.price - a.price);
  }
  if (options.sortBy === 'newest') {
    return [...filtered].sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
  }
  if (options.sortBy === 'popular') {
    return [...filtered].sort(
      (a, b) =>
        (b.ratingCount ?? 0) - (a.ratingCount ?? 0) ||
        (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) ||
        extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt)
    );
  }
  return [...filtered].sort(
    (a, b) =>
      Number(b.featured) - Number(a.featured) ||
      extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt)
  );
}

/**
 * Defensive sanitizer that strips any private/internal supplier keys from public product objects
 * so supplier links, Meesho codes, cost prices, or supplier notes can never leak into public UI state.
 */
export function stripPrivateProductFields<T extends Record<string, unknown>>(obj: T): Product {
  const copy: Record<string, unknown> = { ...obj };
  delete copy.meeshoProductCode;
  delete copy.supplierLink;
  delete copy.costPrice;
  delete copy.internalNotes;
  delete copy.sourcingMethod;
  delete copy.supplierNotes;
  return copy as unknown as Product;
}

export function isRevenueEligibleOrder(order: Pick<Order, 'status' | 'paymentStatus'>): boolean {
  if (order.status === 'cancelled' || order.status === 'returned') return false;
  if (order.paymentStatus === 'failed' || order.paymentStatus === 'refunded') return false;
  return true;
}

export function formatOrderAddress(
  order: Pick<Order, 'address' | 'houseBuilding' | 'streetLocality' | 'city' | 'state' | 'pincode' | 'country'>
): string {
  const street = [order.houseBuilding, order.streetLocality].filter(Boolean).join(', ');
  const line = street || order.address;
  const tail = [order.city, order.state, order.pincode, order.country || 'India'].filter(Boolean).join(', ');
  return [line, tail].filter(Boolean).join(' — ');
}
