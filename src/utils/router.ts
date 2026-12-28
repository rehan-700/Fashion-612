import { LegalPageId, Product } from '../types';

export type RouteMatch =
  | { view: 'home' }
  | { view: 'category'; categorySlug: string }
  | { view: 'product'; productSlug: string }
  | { view: 'cart' }
  | { view: 'checkout' }
  | { view: 'login' }
  | { view: 'signup' }
  | { view: 'my-orders' }
  | { view: 'wishlist' }
  | { view: 'account' }
  | { view: 'admin' }
  | { view: 'legal'; legalPage: LegalPageId };

export function slugifyRoutePart(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function getProductSlug(product: Pick<Product, 'id' | 'name' | 'slug'>): string {
  if (product.slug && product.slug.trim()) {
    return slugifyRoutePart(product.slug);
  }
  const fromName = slugifyRoutePart(product.name);
  return fromName || slugifyRoutePart(product.id) || 'product';
}

export function getCategorySlug(category: string): string {
  return slugifyRoutePart(category) || 'all';
}

export function parseColorFromSearch(search: string): string {
  if (!search) return '';
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    return (params.get('colour') || params.get('color') || '').trim();
  } catch {
    return '';
  }
}

export function buildProductPath(
  product: Pick<Product, 'id' | 'name' | 'slug'>,
  color?: string
): string {
  const base = `/product/${getProductSlug(product)}`;
  const cleanColor = (color || '').trim();
  if (!cleanColor || cleanColor.toLowerCase() === 'standard') {
    return base;
  }
  const colorSlug = slugifyRoutePart(cleanColor);
  return colorSlug ? `${base}?colour=${encodeURIComponent(colorSlug)}` : base;
}

export function buildCategoryPath(category: string): string {
  if (!category || category === 'All') return '/';
  return `/category/${getCategorySlug(category)}`;
}

export function buildLegalPath(page: LegalPageId): string {
  switch (page) {
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'shipping':
      return '/shipping-policy';
    case 'returns':
      return '/returns';
    case 'cancellation':
      return '/cancellation';
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    default:
      return '/about';
  }
}

export function matchProductBySlug(products: Product[], slug: string): Product | null {
  const target = slugifyRoutePart(decodeURIComponent(slug || ''));
  if (!target) return null;
  const bySlug = products.find((p) => p.slug && slugifyRoutePart(p.slug) === target);
  if (bySlug) return bySlug;
  const byPreviousSlug = products.find(
    (p) =>
      Array.isArray(p.previousSlugs) &&
      p.previousSlugs.some((prev) => slugifyRoutePart(prev) === target)
  );
  if (byPreviousSlug) return byPreviousSlug;
  const byName = products.find((p) => slugifyRoutePart(p.name) === target);
  if (byName) return byName;
  const byId = products.find((p) => slugifyRoutePart(p.id) === target);
  if (byId) return byId;
  const byCode = products.find(
    (p) => p.productCode && slugifyRoutePart(p.productCode) === target
  );
  return byCode || null;
}

export function matchCategoryBySlug(categories: string[], slug: string): string | null {
  const target = slugifyRoutePart(decodeURIComponent(slug || ''));
  if (!target || target === 'all' || target === 'for-you') return 'All';
  const match = categories.find((cat) => getCategorySlug(cat) === target);
  return match || null;
}

export function parseRoute(pathname: string): RouteMatch {
  const clean = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  if (lower === '/') return { view: 'home' };
  if (lower === '/cart' || lower === '/bag') return { view: 'cart' };
  if (lower === '/checkout') return { view: 'checkout' };
  if (lower === '/login' || lower === '/signin') return { view: 'login' };
  if (lower === '/signup' || lower === '/register') return { view: 'signup' };
  if (lower === '/my-orders' || lower === '/orders' || lower === '/track' || lower === '/track-order') {
    return { view: 'my-orders' };
  }
  if (lower === '/wishlist') return { view: 'wishlist' };
  if (lower === '/account' || lower === '/profile') return { view: 'account' };
  if (lower === '/admin') return { view: 'admin' };

  if (lower === '/about' || lower === '/about-us') return { view: 'legal', legalPage: 'about' };
  if (lower === '/contact' || lower === '/contact-us') return { view: 'legal', legalPage: 'contact' };
  if (lower === '/shipping' || lower === '/shipping-policy') return { view: 'legal', legalPage: 'shipping' };
  if (lower === '/returns' || lower === '/return-policy') return { view: 'legal', legalPage: 'returns' };
  if (lower === '/cancellation' || lower === '/cancellation-policy') {
    return { view: 'legal', legalPage: 'cancellation' };
  }
  if (lower === '/privacy' || lower === '/privacy-policy') return { view: 'legal', legalPage: 'privacy' };
  if (lower === '/terms' || lower === '/terms-and-conditions') return { view: 'legal', legalPage: 'terms' };

  const catMatch = clean.match(/^\/category\/([^/]+)$/i);
  if (catMatch) {
    return { view: 'category', categorySlug: decodeURIComponent(catMatch[1]) };
  }

  const prodMatch = clean.match(/^\/product\/([^/]+)$/i);
  if (prodMatch) {
    return { view: 'product', productSlug: decodeURIComponent(prodMatch[1]) };
  }

  return { view: 'home' };
}
