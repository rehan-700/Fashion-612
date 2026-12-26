import fs from 'node:fs';
import path from 'node:path';
import {
  buildHomeJsonLd,
  buildLegalSeo,
  buildProductSeo,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_TITLE,
  SITE_ORIGIN,
} from '../src/utils/seo';
import { isCustomerVisibleProduct } from '../src/utils/inventory';
import {
  buildCategoryPath,
  buildLegalPath,
  buildProductPath,
  getProductSlug,
} from '../src/utils/router';
import { resolveCategoryNames } from '../src/utils/commerce';
import type { LegalPageId, Product } from '../src/types';

const PROJECT_ID = 'skillful-fragment-mtj8l';
const DATABASE_ID = 'ai-studio-fashion612ecomme-52ac3db7-77d0-490e-9590-48a2aeda7c9e';
const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const OG_PRODUCTS_DIR = path.join(DIST_DIR, 'og-products');

type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

function unwrapValue(v?: FirestoreValue): unknown {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('arrayValue' in v) return (v.arrayValue?.values || []).map(unwrapValue);
  if ('mapValue' in v) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v.mapValue?.fields || {})) {
      out[k] = unwrapValue(val);
    }
    return out;
  }
  return undefined;
}

function docToObject(doc: { name: string; fields?: Record<string, FirestoreValue> }): Record<string, unknown> {
  const id = doc.name.split('/').pop() || '';
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = unwrapValue(v);
  }
  return out;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractBase64Image(slug: string, dataUrl?: string): string | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buffer = Buffer.from(match[2], 'base64');
  fs.mkdirSync(OG_PRODUCTS_DIR, { recursive: true });
  const fileName = `${slug}.${ext}`;
  fs.writeFileSync(path.join(OG_PRODUCTS_DIR, fileName), buffer);
  return `/og-products/${fileName}`;
}

function writeHtmlPage(
  baseHtml: string,
  routePath: string,
  opts: {
    title: string;
    description: string;
    canonicalUrl: string;
    imageUrl: string;
    ogType?: 'website' | 'product';
    robots?: string;
    jsonLd?: Record<string, unknown> | null;
  }
) {
  let html = baseHtml;
  const safeTitle = escapeHtml(opts.title);
  const safeDesc = escapeHtml(opts.description);
  const safeCanon = escapeHtml(opts.canonicalUrl);
  const safeImg = escapeHtml(opts.imageUrl);
  const safeType = opts.ogType || 'website';
  const safeRobots = escapeHtml(opts.robots || 'index, follow');

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${safeRobots}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanon}" />`
  );
  html = html.replace(
    /<meta\s+itemprop="name"\s+content="[^"]*"\s*\/?>/i,
    `<meta itemprop="name" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+itemprop="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta itemprop="description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+itemprop="image"\s+content="[^"]*"\s*\/?>/i,
    `<meta itemprop="image" content="${safeImg}" />`
  );
  html = html.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${safeType}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanon}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeImg}" />`
  );
  html = html.replace(
    /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:secure_url" content="${safeImg}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:url" content="${safeCanon}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeImg}" />`
  );

  if (opts.jsonLd) {
    html = html.replace(
      /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>`
    );
  }

  const cleanRel = routePath.replace(/^\/+|\/+$/g, '');
  if (!cleanRel) return;
  const outDir = path.join(DIST_DIR, cleanRel);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
}

async function fetchPublishedProducts(): Promise<Product[]> {
  const url = `${FIRESTORE_REST_BASE}:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'products' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'active' },
            op: 'EQUAL',
            value: { booleanValue: true },
          },
        },
        limit: 300,
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Firestore runQuery failed for products: ${res.status}`);
  }
  const rows = (await res.json()) as Array<{
    document?: { name: string; fields?: Record<string, FirestoreValue> };
  }>;
  return rows
    .filter((r) => Boolean(r.document))
    .map((r) => docToObject(r.document!) as unknown as Product);
}

async function fetchCollection(name: string): Promise<Array<Record<string, unknown>>> {
  const url = `${FIRESTORE_REST_BASE}/${name}?pageSize=300`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Firestore REST fetch failed for ${name}: ${res.status}`);
  }
  const json = (await res.json()) as {
    documents?: Array<{ name: string; fields?: Record<string, FirestoreValue> }>;
  };
  return (json.documents || []).map(docToObject);
}

async function fetchPublicHiddenCategories(): Promise<string[]> {
  try {
    const res = await fetch(`${FIRESTORE_REST_BASE}/storeConfig/public`);
    if (!res.ok) return [];
    const doc = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    const obj = docToObject({ name: 'storeConfig/public', fields: doc.fields });
    return Array.isArray(obj.hiddenCategories)
      ? obj.hiddenCategories.filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

async function main() {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error('dist/index.html not found. Run vite build first.');
  }
  const baseHtml = fs.readFileSync(indexHtmlPath, 'utf8');

  let liveProducts: Product[] = [];
  let categoryNames: string[] = ['Kurtis', 'Sarees', 'Lehengas', 'Co-ord Sets', 'Menswear'];

  try {
    const rawProds = await fetchPublishedProducts();
    liveProducts = rawProds.filter((p) => isCustomerVisibleProduct(p));
    const defaultCats = ['Kurtis', 'Sarees', 'Lehengas', 'Co-ord Sets', 'Menswear'];
    const hiddenCategories = await fetchPublicHiddenCategories();
    let customCats: Array<{ name: string }> = [];
    try {
      const rawCats = await fetchCollection('categories');
      customCats = rawCats
        .map((c) => (typeof c.name === 'string' && c.name.trim() ? { name: c.name.trim() } : null))
        .filter((c): c is { name: string } => c !== null);
    } catch {
      // Categories collection may restrict unauthenticated REST listing; use defaults + product categories.
    }
    categoryNames = resolveCategoryNames(
      defaultCats,
      customCats,
      liveProducts.map((p) => p.category || ''),
      hiddenCategories
    );
    console.log(`[SEO] Fetched ${liveProducts.length} published products & ${categoryNames.length} categories (${hiddenCategories.length} hidden).`);
  } catch (err) {
    console.warn('[SEO] Could not fetch live Firestore catalog during build; generating base SEO shell only.', err);
  }

  const today = new Date().toISOString().split('T')[0];
  const sitemapUrls: Array<{ loc: string; priority: string; changefreq: string }> = [
    { loc: `${SITE_ORIGIN}/`, priority: '1.0', changefreq: 'daily' },
  ];

  // Prerender category pages
  for (const cat of categoryNames) {
    const catPath = buildCategoryPath(cat);
    const fullUrl = `${SITE_ORIGIN}${catPath}`;
    sitemapUrls.push({ loc: fullUrl, priority: '0.8', changefreq: 'weekly' });
    writeHtmlPage(baseHtml, catPath, {
      title: `${cat} | Fashion 612`,
      description: `Shop ${cat} at Fashion 612. Delivery across India with Cash on Delivery available.`,
      canonicalUrl: fullUrl,
      imageUrl: DEFAULT_OG_IMAGE,
      ogType: 'website',
      jsonLd: buildHomeJsonLd(),
    });
  }

  // Prerender published product pages & extract base64 OG images to static files
  for (const p of liveProducts) {
    const slug = getProductSlug(p);
    const prodPath = buildProductPath(p);
    const fullUrl = `${SITE_ORIGIN}${prodPath}`;
    let ogImage = DEFAULT_OG_IMAGE;

    if (p.imageUrl && p.imageUrl.startsWith('data:image/')) {
      const localRel = extractBase64Image(slug, p.imageUrl);
      if (localRel) ogImage = `${SITE_ORIGIN}${localRel}`;
    } else if (p.imageUrl && /^https?:\/\//i.test(p.imageUrl)) {
      ogImage = p.imageUrl;
    }

    const sku = (p.sku || '').toUpperCase();
    const isLegacySeedRating =
      ((p.productCode === 'F612-000002' || sku === 'F612-SR-02') && p.ratingCount === 24) ||
      ((p.productCode === 'F612-000004' || sku === 'F612-CS-04') && p.ratingCount === 15) ||
      ((p.productCode === 'F612-000003' || sku === 'F612-LH-03') && p.ratingCount === 11) ||
      ((p.productCode === 'F612-000005' || sku === 'F612-MN-05') && p.ratingCount === 9) ||
      ((p.productCode === 'F612-000001' || sku === 'F612-KR-01') && p.ratingCount === 18);
    const seo = buildProductSeo({
      ...p,
      imageUrl: ogImage,
      ...(isLegacySeedRating ? { ratingAvg: 0, ratingCount: 0 } : {}),
    });
    sitemapUrls.push({ loc: fullUrl, priority: '0.9', changefreq: 'weekly' });
    writeHtmlPage(baseHtml, prodPath, {
      title: seo.title,
      description: seo.description,
      canonicalUrl: fullUrl,
      imageUrl: ogImage,
      ogType: 'product',
      jsonLd: seo.jsonLd,
    });
  }

  // Prerender policy/trust pages
  const legalPages: LegalPageId[] = [
    'about',
    'contact',
    'shipping',
    'returns',
    'cancellation',
    'privacy',
    'terms',
  ];
  for (const page of legalPages) {
    const seo = buildLegalSeo(page);
    const lp = buildLegalPath(page);
    const fullUrl = `${SITE_ORIGIN}${lp}`;
    sitemapUrls.push({ loc: fullUrl, priority: '0.5', changefreq: 'monthly' });
    writeHtmlPage(baseHtml, lp, {
      title: seo.title,
      description: seo.description,
      canonicalUrl: fullUrl,
      imageUrl: DEFAULT_OG_IMAGE,
      ogType: 'website',
    });
  }

  // Prerender noindex shells for utility routes so direct URLs return 200 HTML
  const privateRoutes: Array<[string, string]> = [
    ['/login', 'Sign In | Fashion 612'],
    ['/signup', 'Sign Up | Fashion 612'],
    ['/cart', 'Shopping Bag | Fashion 612'],
    ['/checkout', 'Checkout | Fashion 612'],
    ['/my-orders', 'Track Order | Fashion 612'],
    ['/wishlist', 'My Wishlist | Fashion 612'],
    ['/account', 'My Account | Fashion 612'],
  ];
  for (const [rp, title] of privateRoutes) {
    writeHtmlPage(baseHtml, rp, {
      title,
      description: DEFAULT_DESCRIPTION,
      canonicalUrl: `${SITE_ORIGIN}${rp}`,
      imageUrl: DEFAULT_OG_IMAGE,
      robots: 'noindex, nofollow',
    });
  }

  // Write sitemap.xml
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  // Ensure robots.txt is in dist/
  const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /checkout
Disallow: /cart
Disallow: /account
Disallow: /my-orders
Disallow: /wishlist

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;
  fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), robotsTxt, 'utf8');

  console.log(`[SEO] Generated sitemap.xml (${sitemapUrls.length} URLs), robots.txt, and prerendered HTML pages.`);
}

main().catch((err) => {
  console.error('[SEO] Build-time SEO generation error:', err);
  process.exitCode = 1;
});
