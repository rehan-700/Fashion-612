import { LegalPageId, Product } from '../types';
import { getProductAvailableStock } from './inventory';
import { buildCategoryPath, buildLegalPath, buildProductPath } from './router';

export const SITE_ORIGIN = 'https://fashion612.netlify.app';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-preview.jpg?v=2`;
export const DEFAULT_TITLE = 'Fashion 612 — Curated Indian Fashion | Since 2026';
export const DEFAULT_DESCRIPTION =
  'Shop kurtis, sarees, lehengas, co-ord sets, and menswear at Fashion 612. Delivery across India with Cash on Delivery available.';

export interface SeoPayload {
  title: string;
  description: string;
  canonicalPath: string;
  image?: string;
  type?: 'website' | 'product';
  robots?: string;
  jsonLd?: Record<string, unknown> | null;
}

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function setJsonLd(data: Record<string, unknown> | null | undefined): void {
  if (typeof document === 'undefined') return;
  const id = 'f612-dynamic-jsonld';
  const existing = document.getElementById(id);
  if (!data) {
    existing?.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

function resolveAbsoluteImage(img?: string): string {
  if (!img) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(img)) return img;
  if (img.startsWith('/')) return `${SITE_ORIGIN}${img}`;
  return DEFAULT_OG_IMAGE;
}

export function applySeoMeta(payload: SeoPayload): void {
  if (typeof document === 'undefined') return;
  const canonicalUrl = `${SITE_ORIGIN}${payload.canonicalPath === '/' ? '/' : payload.canonicalPath}`;
  const imageUrl = resolveAbsoluteImage(payload.image);

  document.title = payload.title;
  setCanonical(canonicalUrl);
  setMeta('meta[name="description"]', 'name', 'description', payload.description);
  setMeta('meta[name="robots"]', 'name', 'robots', payload.robots || 'index, follow');

  setMeta('meta[property="og:type"]', 'property', 'og:type', payload.type || 'website');
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  setMeta('meta[property="og:title"]', 'property', 'og:title', payload.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', payload.description);
  setMeta('meta[property="og:image"]', 'property', 'og:image', imageUrl);
  setMeta('meta[property="og:image:secure_url"]', 'property', 'og:image:secure_url', imageUrl);

  setMeta('meta[name="twitter:url"]', 'name', 'twitter:url', canonicalUrl);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', payload.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', payload.description);
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', imageUrl);

  setJsonLd(payload.jsonLd ?? null);
}

export function buildHomeJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    name: 'Fashion 612',
    url: `${SITE_ORIGIN}/`,
    logo: DEFAULT_OG_IMAGE,
    image: DEFAULT_OG_IMAGE,
    description: DEFAULT_DESCRIPTION,
    foundingDate: '2026',
    currenciesAccepted: 'INR',
    paymentAccepted: 'Cash on Delivery',
  };
}

export function buildProductSeo(product: Product): SeoPayload {
  const path = buildProductPath(product);
  const priceText = `₹${Math.round(product.price).toLocaleString('en-IN')}`;
  const cleanDesc = (product.description || '').trim();
  const description = cleanDesc
    ? `${cleanDesc.slice(0, 130)} — ${priceText} at Fashion 612. Cash on Delivery available.`
    : `Buy ${product.name} for ${priceText} at Fashion 612. Cash on Delivery available across India.`;
  const available = getProductAvailableStock(product) > 0;
  const imgUrl = resolveAbsoluteImage(product.imageUrl);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku || product.productCode || product.id,
    image: [imgUrl],
    description,
    category: product.category,
    brand: {
      '@type': 'Brand',
      name: 'Fashion 612',
    },
    offers: {
      '@type': 'Offer',
      url: `${SITE_ORIGIN}${path}`,
      priceCurrency: 'INR',
      price: Math.round(product.price),
      availability: available
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  };

  if ((product.ratingCount ?? 0) > 0 && (product.ratingAvg ?? 0) > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.ratingAvg?.toFixed(1)),
      reviewCount: product.ratingCount,
    };
  }

  return {
    title: `${product.name} (${priceText}) | Fashion 612`,
    description,
    canonicalPath: path,
    image: product.imageUrl,
    type: 'product',
    jsonLd,
  };
}

export function buildCategorySeo(category: string): SeoPayload {
  const path = buildCategoryPath(category);
  if (category === 'All') {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      canonicalPath: '/',
      image: DEFAULT_OG_IMAGE,
      jsonLd: buildHomeJsonLd(),
    };
  }
  return {
    title: `${category} | Fashion 612`,
    description: `Browse ${category} at Fashion 612. New styles added weekly with Cash on Delivery available across India.`,
    canonicalPath: path,
    image: DEFAULT_OG_IMAGE,
    jsonLd: buildHomeJsonLd(),
  };
}

export function buildLegalSeo(page: LegalPageId): SeoPayload {
  const titles: Record<LegalPageId, [string, string]> = {
    about: ['About Us | Fashion 612', 'About Fashion 612 — kurtis, sarees, lehengas, co-ord sets, and menswear with Cash on Delivery across India.'],
    contact: ['Contact Us | Fashion 612', 'Contact Fashion 612 on WhatsApp, phone, or email for sizing help, orders, and support.'],
    shipping: ['Shipping Policy | Fashion 612', 'Delivery timelines, shipping charges, free delivery above ₹999, and Cash on Delivery details.'],
    returns: ['Returns & Exchanges | Fashion 612', '7-day size exchange assistance and return guidelines for Fashion 612 orders.'],
    cancellation: ['Cancellation Policy | Fashion 612', 'How to cancel a pending Fashion 612 order before dispatch.'],
    privacy: ['Privacy Policy | Fashion 612', 'How Fashion 612 handles and protects your contact and delivery information.'],
    terms: ['Terms & Conditions | Fashion 612', 'Terms of shopping and Cash on Delivery orders on Fashion 612.'],
  };
  const [title, description] = titles[page] || titles.about;
  return {
    title,
    description,
    canonicalPath: buildLegalPath(page),
    image: DEFAULT_OG_IMAGE,
  };
}
