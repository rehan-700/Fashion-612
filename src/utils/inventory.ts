import {
  CartItem,
  Order,
  OrderStatus,
  Product,
  ProductColorOption,
  ProductGalleryImage,
  ProductStatus,
  ProductVariant,
} from '../types';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export const COLOR_HEX_MAP: Record<string, string> = {
  brown: '#6F4E37',
  chocolate: '#4A2C2A',
  coffee: '#5C4033',
  tan: '#C19A6B',
  camel: '#C19A6B',
  white: '#FFFFFF',
  'off white': '#F8F4E8',
  ivory: '#FFFFF0',
  cream: '#F5EFE2',
  beige: '#DCC9B1',
  khaki: '#BDB76B',
  black: '#161616',
  charcoal: '#36454F',
  grey: '#808080',
  gray: '#808080',
  'dark grey': '#4B5563',
  'dark gray': '#4B5563',
  'light grey': '#D1D5DB',
  'light gray': '#D1D5DB',
  silver: '#C0C0C0',
  maroon: '#800020',
  burgundy: '#6E1423',
  wine: '#722F37',
  red: '#C62828',
  crimson: '#A81C2F',
  rust: '#B7410E',
  coral: '#E07A5F',
  peach: '#F4B69C',
  pink: '#E97EA1',
  'rose pink': '#D96C8D',
  'baby pink': '#F4C2C2',
  magenta: '#B52B65',
  orange: '#E67E22',
  mustard: '#D4A017',
  yellow: '#E6C229',
  gold: '#C9A24B',
  golden: '#C9A24B',
  olive: '#556B2F',
  'olive green': '#556B2F',
  'army green': '#4B5320',
  green: '#2E7D32',
  'bottle green': '#1B4D3E',
  emerald: '#107C5B',
  sage: '#9CAF88',
  mint: '#98D8C8',
  'rama green': '#267C74',
  teal: '#147A7E',
  turquoise: '#30B3A7',
  blue: '#2563EB',
  'royal blue': '#2447B2',
  'sky blue': '#6CB4EE',
  'light blue': '#93C5FD',
  denim: '#4A6FA5',
  indigo: '#3F51B5',
  navy: '#1B2A4A',
  'navy blue': '#1B2A4A',
  purple: '#6B3FA0',
  lavender: '#B5A3D6',
  violet: '#7F52A0',
  plum: '#5D3954',
  lilac: '#C8A2C8',
  multicolor: '#C9A24B',
  multicolour: '#C9A24B',
  multi: '#C9A24B',
  standard: '#C9A24B',
};

export function isValidHexColor(hex?: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test((hex || '').trim());
}

export function suggestColorHex(colorName?: string): string {
  const clean = (colorName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return '#8B8B8B';
  if (COLOR_HEX_MAP[clean]) return COLOR_HEX_MAP[clean];
  // Match longest keyword inside compound names like "Deep Navy Blue" or "Dark Olive"
  const keys = Object.keys(COLOR_HEX_MAP).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (key === 'standard') continue;
    if (clean.includes(key)) {
      return COLOR_HEX_MAP[key];
    }
  }
  return '#8B8B8B';
}

export function normalizeHexColor(hex: string | undefined, colorName?: string): string {
  const trimmed = (hex || '').trim();
  if (isValidHexColor(trimmed)) {
    if (trimmed.length === 4) {
      const r = trimmed[1];
      const g = trimmed[2];
      const b = trimmed[3];
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return trimmed.toUpperCase();
  }
  return suggestColorHex(colorName);
}

/** Light swatches (white/ivory/cream) need a slightly darker border ring for crisp visibility. */
export function isLightSwatchHex(hex?: string): boolean {
  const norm = normalizeHexColor(hex);
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.82;
}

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

/**
 * Returns ALL colour options on a product (active + inactive), migrating legacy
 * single/multi-colour products safely so existing data works without edits.
 */
export function getNormalizedColorOptions(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl'>
): ProductColorOption[] {
  const seen = new Set<string>();
  const result: ProductColorOption[] = [];

  if (Array.isArray(product.colorOptions) && product.colorOptions.length > 0) {
    product.colorOptions.forEach((opt, idx) => {
      const cleanName = (opt?.name || '').trim().slice(0, 60);
      if (!cleanName) return;
      const key = cleanName.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const priceVal =
        typeof opt.price === 'number' && Number.isFinite(opt.price) && opt.price > 0
          ? Math.round(opt.price)
          : undefined;
      result.push({
        name: cleanName,
        hex: normalizeHexColor(opt.hex, cleanName),
        active: opt.active !== false,
        ...(priceVal ? { price: priceVal } : {}),
        ...(opt.imageUrl && opt.imageUrl.trim() && !opt.imageUrl.trim().startsWith('data:')
          ? { imageUrl: opt.imageUrl.trim() }
          : {}),
        sortOrder: typeof opt.sortOrder === 'number' && Number.isFinite(opt.sortOrder) ? opt.sortOrder : idx,
      });
    });
    if (result.length > 0) {
      return result.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }
  }

  const pushLegacy = (raw?: string) => {
    const clean = (raw || '').trim().slice(0, 60);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      name: clean,
      hex: suggestColorHex(clean),
      active: true,
      sortOrder: result.length,
    });
  };
  if (Array.isArray(product.colors)) {
    product.colors.forEach(pushLegacy);
  }
  if (result.length === 0 && product.color) {
    pushLegacy(product.color);
  }
  if (result.length === 0) {
    pushLegacy('Standard');
  }
  return result;
}

/** Returns only customer-visible (active) colour options. */
export function getActiveColorOptions(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl'>
): ProductColorOption[] {
  const all = getNormalizedColorOptions(product);
  const active = all.filter((c) => c.active !== false);
  return active;
}

export function getColorOptionByName(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl'>,
  colorName?: string
): ProductColorOption | null {
  const target = (colorName || '').trim().toLowerCase();
  if (!target) return null;
  const all = getNormalizedColorOptions(product);
  return all.find((c) => c.name.trim().toLowerCase() === target) || null;
}

export function getEffectiveColorPrice(
  product: Pick<Product, 'price' | 'color' | 'colors' | 'colorOptions' | 'imageUrl'>,
  colorName?: string
): number {
  const opt = getColorOptionByName(product, colorName);
  if (opt && typeof opt.price === 'number' && Number.isFinite(opt.price) && opt.price > 0) {
    return Math.round(opt.price);
  }
  return Math.round(Number(product.price) || 0);
}

export function getPrimaryColor(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl'>
): string {
  const active = getActiveColorOptions(product);
  if (active.length > 0) return active[0].name;
  const all = getNormalizedColorOptions(product);
  if (all.length > 0) return all[0].name;
  return 'Standard';
}

export function getProductColors(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl'>
): string[] {
  const active = getActiveColorOptions(product);
  if (active.length > 0) return active.map((c) => c.name);
  return [];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchReplacementCase(matched: string, replacement: string): string {
  if (matched === matched.toUpperCase() && matched !== matched.toLowerCase()) {
    return replacement.toUpperCase();
  }
  if (matched === matched.toLowerCase() && matched !== matched.toUpperCase()) {
    return replacement.toLowerCase();
  }
  return replacement;
}

/**
 * Replaces a colour option name inside a product title (e.g. "Premium Men's Brown Polo T-Shirt")
 * with the customer's currently selected colour (e.g. "Black" -> "Premium Men's Black Polo T-Shirt").
 * Returns product.name unchanged for single-colour items, 'Standard', or titles without a colour word.
 */
export function formatColorAwareProductTitle(
  product: Pick<Product, 'name' | 'color' | 'colors' | 'colorOptions' | 'imageUrl'>,
  selectedColor?: string
): string {
  const baseTitle = (product.name || '').trim();
  const chosen = (selectedColor || '').trim();
  if (!baseTitle || !chosen || chosen.toLowerCase() === 'standard') {
    return product.name;
  }

  const allColors = getNormalizedColorOptions(product);
  const candidateNames = new Set<string>();
  for (const opt of allColors) {
    const clean = (opt.name || '').trim();
    if (clean && clean.toLowerCase() !== 'standard') {
      candidateNames.add(clean);
    }
  }
  const legacyColor = (product.color || '').trim();
  if (legacyColor && legacyColor.toLowerCase() !== 'standard') {
    candidateNames.add(legacyColor);
  }

  // Only swap colour words when the product actually has more than one colour option
  if (candidateNames.size < 2) {
    return product.name;
  }

  // If the title already contains the selected colour as a whole word, keep it as-is
  const chosenLower = chosen.toLowerCase();
  const alreadyMatches = new RegExp(`\\b${escapeRegExp(chosen)}\\b`, 'i').test(baseTitle);
  if (alreadyMatches) {
    return product.name;
  }

  // Match longest candidate colour name first (e.g. "Navy Blue" before "Blue")
  const sortedOthers = Array.from(candidateNames)
    .filter((c) => c.toLowerCase() !== chosenLower)
    .sort((a, b) => b.length - a.length);

  for (const other of sortedOthers) {
    const re = new RegExp(`\\b${escapeRegExp(other)}\\b`, 'i');
    if (re.test(baseTitle)) {
      return baseTitle.replace(re, (matched) => matchReplacementCase(matched, chosen));
    }
  }

  return product.name;
}

/**
 * Total available stock for a specific colour across all sizes.
 */
export function getColorAvailableStock(product: Product, colorName: string): number {
  if (!product.active || product.archived || product.manualOutOfStock) return 0;
  const opt = getColorOptionByName(product, colorName);
  if (opt && opt.active === false) return 0;
  const target = (colorName || '').trim().toLowerCase();
  const variants = getResolvedVariants(product);
  const matched = variants.filter((v) => v.color.trim().toLowerCase() === target);
  if (matched.length === 0) {
    // Legacy single-colour fallback when variants don't match by name
    const activeColors = getActiveColorOptions(product);
    if (activeColors.length <= 1) {
      return getProductAvailableStock(product);
    }
    return 0;
  }
  return matched.reduce((sum, v) => sum + computeVariantAvailable(v), 0);
}

/**
 * Picks the cover thumbnail URL for a given colour using:
 * 1) First gallery photo tagged with that colour (sorted by sortOrder)
 * 2) colour option's explicit imageUrl (if any)
 * 3) Fallback product.imageUrl
 */
export function getColorThumbnail(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl' | 'imageUrls'>,
  colorName: string,
  galleryDocs?: ProductGalleryImage[]
): string {
  const target = (colorName || '').trim().toLowerCase();
  if (Array.isArray(galleryDocs) && galleryDocs.length > 0 && target) {
    const tagged = [...galleryDocs]
      .filter((g) => (g.color || '').trim().toLowerCase() === target && g.imageUrl)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    if (tagged.length > 0) {
      return tagged[0].imageUrl;
    }
  }
  const opt = getColorOptionByName(product, colorName);
  if (opt?.imageUrl) return opt.imageUrl;
  return product.imageUrl || (product.imageUrls?.[0] ?? '');
}

/**
 * Returns the strictly isolated photo list for a single selected colour so images
 * from different colours are NEVER mixed in the product gallery.
 */
export function getGalleryImagesForColor(
  product: Pick<Product, 'color' | 'colors' | 'colorOptions' | 'imageUrl' | 'imageUrls'>,
  selectedColor: string,
  galleryDocs: ProductGalleryImage[] = []
): string[] {
  const target = (selectedColor || '').trim().toLowerCase();
  const activeColors = getActiveColorOptions(product);
  const allColors = getNormalizedColorOptions(product);
  const isSingleColor = activeColors.length <= 1 && allColors.length <= 1;

  const sortedDocs = [...galleryDocs]
    .filter((g) => Boolean(g.imageUrl))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const dedupe = (urls: string[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of urls) {
      const u = (raw || '').trim();
      if (!u || seen.has(u)) continue;
      seen.add(u);
      out.push(u);
    }
    return out;
  };

  if (sortedDocs.length > 0) {
    const exactColorDocs = target
      ? sortedDocs.filter((g) => (g.color || '').trim().toLowerCase() === target)
      : [];
    const opt = getColorOptionByName(product, selectedColor);

    if (exactColorDocs.length > 0) {
      const urls = exactColorDocs.map((g) => g.imageUrl);
      if (opt?.imageUrl && !urls.includes(opt.imageUrl)) {
        urls.unshift(opt.imageUrl);
      }
      return dedupe(urls);
    }

    // If single-colour product, show all general/untagged photos + product images
    if (isSingleColor) {
      const combined = sortedDocs.map((g) => g.imageUrl);
      if (product.imageUrl) combined.unshift(product.imageUrl);
      if (Array.isArray(product.imageUrls)) combined.push(...product.imageUrls);
      return dedupe(combined);
    }

    // Multi-colour product with no photos tagged to this colour yet:
    // Use this colour's explicit imageUrl if set, otherwise fallback ONLY to untagged/general photos
    // (NEVER leak another colour's tagged photos into this colour's gallery!).
    if (opt?.imageUrl) {
      return dedupe([opt.imageUrl]);
    }
    const knownOtherColorKeys = new Set(
      allColors
        .map((c) => c.name.trim().toLowerCase())
        .filter((k) => k && k !== target)
    );
    const untaggedDocs = sortedDocs.filter((g) => {
      const tag = (g.color || '').trim().toLowerCase();
      return !tag || tag === 'standard' || !knownOtherColorKeys.has(tag);
    });
    if (untaggedDocs.length > 0) {
      return dedupe(untaggedDocs.map((g) => g.imageUrl));
    }
    // Final fallback so the gallery is never completely blank on a freshly added colour
    return product.imageUrl ? [product.imageUrl] : [];
  }

  // No subcollection gallery docs — use color option imageUrl (if set) or product imageUrls
  const opt = getColorOptionByName(product, selectedColor);
  if (!isSingleColor && opt?.imageUrl) {
    return dedupe([opt.imageUrl]);
  }
  const base = [
    ...(product.imageUrl ? [product.imageUrl] : []),
    ...(Array.isArray(product.imageUrls) ? product.imageUrls : []),
  ];
  return dedupe(base);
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
    const colorOpt = getColorOptionByName(prod, color);
    if (colorOpt && colorOpt.active === false) {
      issues.push({
        productId: item.productId,
        size: item.size,
        color,
        requested: item.quantity,
        available: 0,
        message: `${item.name} (Colour: ${color}) is no longer available.`,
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
