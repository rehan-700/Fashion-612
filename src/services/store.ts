import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  DEFAULT_COUPONS,
  DEFAULT_PARTNER_SETTINGS,
  DEFAULT_SITE_TEXTS,
  DEFAULT_STORE_CONFIG,
  PRIMARY_ADMIN_EMAIL,
  STARTER_PRODUCT_COSTS,
  STARTER_PRODUCTS,
} from '../constants';
import {
  AdminMember,
  Coupon,
  InventoryLog,
  InventoryLogReason,
  Order,
  OrderFinancial,
  OrderStatus,
  OrderTrackingRecord,
  PartnerInvite,
  PartnerSettings,
  PaymentStatus,
  Product,
  ProductCost,
  ProductGalleryImage,
  ProductStatus,
  ProductVariant,
  RefundStatus,
  ReturnStatus,
  Review,
  SavedAddress,
  SourcingMethod,
  StoreCategory,
  StorePublicConfig,
  StoreSiteTexts,
  SupplierFulfilmentStatus,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildOrderTrackingKey,
  cleanRealPhone,
  emailToInviteId,
  evaluateCouponForItems,
  formatWhatsAppDigits,
  generateTrackingCode,
  isSafeImageUrl,
  isValidIsoDate,
  isValidTrackingCode,
  MAX_PRODUCT_SIZES,
  normalizeCategoryName,
  slugifyCategoryId,
  slugifyProductId,
} from '../utils/commerce';
import {
  buildDefaultVariants,
  buildVariantId,
  computeVariantAvailable,
  formatProductCode,
  getColorOptionByName,
  getEffectiveColorPrice,
  getNormalizedColorOptions,
  getPrimaryColor,
  getProductColors,
  getProductStatus,
  isCustomerVisibleProduct,
  normalizeHexColor,
  planOrderInventoryTransition,
  stripPrivateProductFields,
  suggestColorHex,
} from '../utils/inventory';
import { slugifyRoutePart } from '../utils/router';

// -----------------------------------------------------------------------------
// Quota Detection & Lightweight Client Cache (Reduces Repeated Large Reads)
// -----------------------------------------------------------------------------
const PUBLIC_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes fresh window (admin writes invalidate immediately)
const CACHE_KEYS = {
  config: 'f612_cache_store_config_v1',
  texts: 'f612_cache_site_texts_v1',
  categories: 'f612_cache_categories_v1',
  products: 'f612_cache_products_v1',
} as const;

const galleryMemoryCache = new Map<string, ProductGalleryImage[]>();
let productsMemoryCache: { savedAt: number; data: Product[] } | null = null;
let categoriesMemoryCache: { savedAt: number; data: StoreCategory[] } | null = null;
let storeConfigMemoryCache: { savedAt: number; data: StorePublicConfig } | null = null;
let siteTextsMemoryCache: { savedAt: number; data: StoreSiteTexts } | null = null;

export function isFirestoreQuotaError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : '';
  return (
    /resource[-_]?exhausted/i.test(code) ||
    /resource[-_]?exhausted/i.test(msg) ||
    /quota\s+(limit\s+)?exceeded/i.test(msg) ||
    /free daily (read|write|delete|update) units/i.test(msg)
  );
}

function readLocalCache<T>(key: string): { savedAt: number; data: T } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; data?: T };
    if (typeof parsed?.savedAt !== 'number' || parsed.data === undefined) return null;
    return { savedAt: parsed.savedAt, data: parsed.data };
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Ignore storage quota errors (e.g., if base64 product payloads exceed localStorage cap)
  }
}

function clearLocalCache(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function invalidateProductsCache(productId?: string): void {
  productsMemoryCache = null;
  clearLocalCache(CACHE_KEYS.products);
  if (productId) {
    galleryMemoryCache.delete(productId);
  } else {
    galleryMemoryCache.clear();
  }
}

function invalidateCategoriesCache(): void {
  categoriesMemoryCache = null;
  clearLocalCache(CACHE_KEYS.categories);
}

/**
 * Synchronously reads previously cached public storefront data from localStorage so
 * returning visitors see products, categories, and config instantly on frame 1
 * while stale data refreshes quietly in the background.
 */
export function readCachedPublicSnapshot(): {
  config: StorePublicConfig | null;
  texts: StoreSiteTexts | null;
  categories: StoreCategory[] | null;
  products: Product[] | null;
} {
  const cfg = storeConfigMemoryCache || readLocalCache<StorePublicConfig>(CACHE_KEYS.config);
  const txt = siteTextsMemoryCache || readLocalCache<StoreSiteTexts>(CACHE_KEYS.texts);
  const cats = categoriesMemoryCache || readLocalCache<StoreCategory[]>(CACHE_KEYS.categories);
  const prods = productsMemoryCache || readLocalCache<Product[]>(CACHE_KEYS.products);
  return {
    config: cfg?.data ?? null,
    texts: txt?.data ?? null,
    categories: Array.isArray(cats?.data) ? cats.data : null,
    products: Array.isArray(prods?.data) ? prods.data : null,
  };
}

// -----------------------------------------------------------------------------
// Auth & Admin Role Resolution
// -----------------------------------------------------------------------------
const adminCheckInFlight = new Map<string, Promise<boolean>>();

export async function checkAndClaimAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified || !user.email) return false;
  const existing = adminCheckInFlight.get(user.uid);
  if (existing) return existing;

  const task = (async (): Promise<boolean> => {
    const emailLower = user.email!.trim().toLowerCase();

    // Ensure Firebase ID token is synced before Firestore rules evaluate request.auth
    try {
      await user.getIdToken();
    } catch {
      // continue with existing token
    }

    if (emailLower === PRIMARY_ADMIN_EMAIL) {
      // Primary admin is authorized by email_verified + email in firestore.rules,
      // so never flip isAdmin to false on a transient /admins/{uid} race or write error.
      try {
        const adminRef = doc(db, 'admins', user.uid);
        const snap = await getDoc(adminRef);
        if (!snap.exists()) {
          await setDoc(adminRef, {
            uid: user.uid,
            email: emailLower,
            label: 'Founder / Partner 1',
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal: primary admin access is already guaranteed by security rules.
      }
      return true;
    }

    const attemptPartnerCheck = async (): Promise<boolean> => {
      const adminRef = doc(db, 'admins', user.uid);
      const snap = await getDoc(adminRef);
      if (snap.exists()) return true;

      const inviteId = emailToInviteId(emailLower);
      const inviteRef = doc(db, 'partnerInvites', inviteId);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        const inviteData = inviteSnap.data() as Omit<PartnerInvite, 'id'>;
        try {
          await setDoc(adminRef, {
            uid: user.uid,
            email: emailLower,
            label: inviteData.label || 'Partner 2',
            inviteId,
            createdAt: serverTimestamp(),
          });
          return true;
        } catch {
          // If a concurrent tab/call already created /admins/{uid}, confirm via getDoc.
          const confirmSnap = await getDoc(adminRef);
          return confirmSnap.exists();
        }
      }
      return false;
    };

    try {
      return await attemptPartnerCheck();
    } catch {
      // Retry once after refreshing token in case Firestore auth socket lagged behind popup sign-in
      try {
        await user.getIdToken(true);
        await new Promise((r) => setTimeout(r, 350));
        return await attemptPartnerCheck();
      } catch {
        return false;
      }
    }
  })();

  adminCheckInFlight.set(user.uid, task);
  try {
    return await task;
  } finally {
    adminCheckInFlight.delete(user.uid);
  }
}

export async function fetchStorePublicConfig(): Promise<StorePublicConfig> {
  const cached = storeConfigMemoryCache || readLocalCache<StorePublicConfig>(CACHE_KEYS.config);
  if (cached && Date.now() - cached.savedAt < PUBLIC_CACHE_TTL_MS) {
    storeConfigMemoryCache = cached;
    return cached.data;
  }
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'public'));
    if (snap.exists()) {
      const merged = { ...DEFAULT_STORE_CONFIG, ...(snap.data() as Partial<StorePublicConfig>) };
      const cleanedAnnouncement = (merged.announcement || '').trim();
      const safeAnnouncement = /upi/i.test(cleanedAnnouncement)
        ? DEFAULT_STORE_CONFIG.announcement
        : cleanedAnnouncement || DEFAULT_STORE_CONFIG.announcement;
      const p1Digits = formatWhatsAppDigits(merged.partnerOnePhone);
      const p2Digits = formatWhatsAppDigits(merged.partnerTwoPhone);
      const waDigits = formatWhatsAppDigits(merged.whatsappNumber) || p1Digits;
      const hiddenCats = Array.isArray(merged.hiddenCategories)
        ? merged.hiddenCategories
            .filter((x): x is string => typeof x === 'string')
            .map((x) => normalizeCategoryName(x).toLowerCase())
            .filter(Boolean)
            .slice(0, 50)
        : [];
      const result: StorePublicConfig = {
        ...merged,
        announcement: safeAnnouncement,
        whatsappNumber: waDigits,
        partnerOnePhone: p1Digits,
        partnerTwoPhone: p2Digits,
        hiddenCategories: hiddenCats,
      };
      storeConfigMemoryCache = { savedAt: Date.now(), data: result };
      writeLocalCache(CACHE_KEYS.config, result);
      return result;
    }
    return cached?.data || DEFAULT_STORE_CONFIG;
  } catch {
    return cached?.data || DEFAULT_STORE_CONFIG;
  }
}

export async function saveStorePublicConfig(
  config: Omit<StorePublicConfig, 'updatedAt'>
): Promise<void> {
  const path = 'storeConfig/public';
  const cleanP1 = (formatWhatsAppDigits(config.partnerOnePhone) || cleanRealPhone(config.partnerOnePhone)).slice(0, 20);
  const cleanWa = (formatWhatsAppDigits(config.whatsappNumber) || cleanRealPhone(config.whatsappNumber) || cleanP1).slice(0, 20);
  const cleanP2 = (formatWhatsAppDigits(config.partnerTwoPhone) || cleanRealPhone(config.partnerTwoPhone)).slice(0, 20);
  const hiddenCats = Array.isArray(config.hiddenCategories)
    ? Array.from(
        new Set(
          config.hiddenCategories
            .filter((x): x is string => typeof x === 'string')
            .map((x) => normalizeCategoryName(x).toLowerCase())
            .filter(Boolean)
        )
      ).slice(0, 50)
    : [];
  try {
    await setDoc(doc(db, 'storeConfig', 'public'), {
      whatsappNumber: cleanWa,
      partnerOneName: (config.partnerOneName || '').trim().slice(0, 80),
      partnerOnePhone: cleanP1,
      partnerTwoName: (config.partnerTwoName || '').trim().slice(0, 80),
      partnerTwoPhone: cleanP2,
      businessEmail: (config.businessEmail || '').trim().slice(0, 160),
      cityAddress: (config.cityAddress || '').trim().slice(0, 200),
      supportHours: (config.supportHours || '').trim().slice(0, 80),
      instagramHandle: (config.instagramHandle || '').trim().slice(0, 200),
      facebookUrl: (config.facebookUrl || '').trim().slice(0, 240),
      youtubeUrl: (config.youtubeUrl || '').trim().slice(0, 240),
      otherSocialLabel: (config.otherSocialLabel || '').trim().slice(0, 40),
      otherSocialUrl: (config.otherSocialUrl || '').trim().slice(0, 240),
      upiId: (config.upiId || '').trim().slice(0, 80),
      announcement: (config.announcement || '').slice(0, 160),
      shippingFee: Math.max(0, Math.min(1000, Number(config.shippingFee) || 0)),
      freeShippingThreshold: Math.max(
        0,
        Math.min(100000, Number(config.freeShippingThreshold) || 0)
      ),
      codEnabled: config.codEnabled !== false,
      onlinePaymentsEnabled: Boolean(config.onlinePaymentsEnabled),
      hiddenCategories: hiddenCats,
      maintenanceEnabled: Boolean(config.maintenanceEnabled),
      maintenanceUntil: (config.maintenanceUntil || '').trim().slice(0, 40),
      maintenanceMessage: (config.maintenanceMessage || '').trim().slice(0, 200),
      cloudinaryCloudName: (config.cloudinaryCloudName || '').trim().slice(0, 64),
      cloudinaryUploadPreset: (config.cloudinaryUploadPreset || '').trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
    storeConfigMemoryCache = null;
    clearLocalCache(CACHE_KEYS.config);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSiteTexts(): Promise<StoreSiteTexts> {
  const cached = siteTextsMemoryCache || readLocalCache<StoreSiteTexts>(CACHE_KEYS.texts);
  if (cached && Date.now() - cached.savedAt < PUBLIC_CACHE_TTL_MS) {
    siteTextsMemoryCache = cached;
    return cached.data;
  }
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'texts'));
    if (snap.exists()) {
      const raw = snap.data() as Partial<StoreSiteTexts>;
      const merged: StoreSiteTexts = { ...DEFAULT_SITE_TEXTS, ...raw };
      // Replace stale pre-COD-only or Google-only saved defaults with honest copy
      const keys = Object.keys(DEFAULT_SITE_TEXTS) as Array<keyof StoreSiteTexts>;
      for (const k of keys) {
        const val = merged[k];
        if (typeof val !== 'string') continue;
        if (
          /upi/i.test(val) ||
          /sign in or create your account with google/i.test(val) ||
          /all buyers complete delivery details before placing/i.test(val) ||
          /curated indian ethnic & contemporary apparel/i.test(val) ||
          /curated indian ethnic and contemporary apparel/i.test(val) ||
          /handpicked styles crafted for real indian celebrations/i.test(val) ||
          /enjoy seamless checkout/i.test(val) ||
          /^save 10% with welcome10$/i.test(val.trim())
        ) {
          (merged as unknown as Record<string, unknown>)[k] = DEFAULT_SITE_TEXTS[k];
        }
      }
      siteTextsMemoryCache = { savedAt: Date.now(), data: merged };
      writeLocalCache(CACHE_KEYS.texts, merged);
      return merged;
    }
    return cached?.data || DEFAULT_SITE_TEXTS;
  } catch {
    return cached?.data || DEFAULT_SITE_TEXTS;
  }
}

export async function saveSiteTexts(
  texts: Omit<StoreSiteTexts, 'updatedAt'>
): Promise<void> {
  const path = 'storeConfig/texts';
  try {
    await setDoc(doc(db, 'storeConfig', 'texts'), {
      greetingPrefix: (texts.greetingPrefix || '').slice(0, 40),
      searchPlaceholder: (texts.searchPlaceholder || '').slice(0, 100),
      deliveryEmptyLabel: (texts.deliveryEmptyLabel || '').slice(0, 80),
      allCategoryLabel: (texts.allCategoryLabel || '').slice(0, 40),
      collectionEyebrow: (texts.collectionEyebrow || '').slice(0, 80),
      collectionHeading: (texts.collectionHeading || '').slice(0, 100),
      offerBadgeText: (texts.offerBadgeText || '').slice(0, 100),
      storyEyebrow: (texts.storyEyebrow || '').slice(0, 80),
      storyHeading: (texts.storyHeading || '').slice(0, 160),
      storyBody: (texts.storyBody || '').slice(0, 800),
      trustOneTitle: (texts.trustOneTitle || '').slice(0, 80),
      trustOneBody: (texts.trustOneBody || '').slice(0, 200),
      trustTwoTitle: (texts.trustTwoTitle || '').slice(0, 80),
      trustTwoBody: (texts.trustTwoBody || '').slice(0, 200),
      trustThreeTitle: (texts.trustThreeTitle || '').slice(0, 80),
      trustThreeBody: (texts.trustThreeBody || '').slice(0, 200),
      loginSideTagline: (texts.loginSideTagline || '').slice(0, 300),
      loginHeading: (texts.loginHeading || '').slice(0, 100),
      loginSubtitle: (texts.loginSubtitle || '').slice(0, 300),
      loginFooterNote: (texts.loginFooterNote || '').slice(0, 300),
      checkoutGateTitle: (texts.checkoutGateTitle || '').slice(0, 120),
      checkoutGateSubtitle: (texts.checkoutGateSubtitle || '').slice(0, 300),
      termsTitle: (texts.termsTitle || '').slice(0, 120),
      termsCheckboxLabel: (texts.termsCheckboxLabel || '').slice(0, 400),
      termsBody: (texts.termsBody || '').slice(0, 2500),
      footerDescription: (texts.footerDescription || '').slice(0, 400),
      footerCopyright: (texts.footerCopyright || '').slice(0, 120),
      footerSubline: (texts.footerSubline || '').slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    siteTextsMemoryCache = null;
    clearLocalCache(CACHE_KEYS.texts);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPartnerSettings(): Promise<PartnerSettings> {
  const path = 'storeConfig/partners';
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'partners'));
    if (snap.exists()) {
      const data = snap.data() as PartnerSettings;
      return {
        ...DEFAULT_PARTNER_SETTINGS,
        ...data,
        partnerOnePhone: formatWhatsAppDigits(data.partnerOnePhone) || cleanRealPhone(data.partnerOnePhone),
        partnerTwoPhone: formatWhatsAppDigits(data.partnerTwoPhone) || cleanRealPhone(data.partnerTwoPhone),
      };
    }
    return DEFAULT_PARTNER_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePartnerSettings(
  settings: Omit<PartnerSettings, 'updatedAt'>
): Promise<void> {
  const path = 'storeConfig/partners';
  const splitOne = Math.max(0, Math.min(100, Math.round(Number(settings.partnerOneSplit) || 50)));
  const splitTwo = 100 - splitOne;
  try {
    await setDoc(doc(db, 'storeConfig', 'partners'), {
      partnerOneName: settings.partnerOneName.slice(0, 80),
      partnerOneEmail: settings.partnerOneEmail.trim().toLowerCase().slice(0, 160),
      partnerOnePhone: (formatWhatsAppDigits(settings.partnerOnePhone) || cleanRealPhone(settings.partnerOnePhone)).slice(0, 20),
      partnerOneSplit: splitOne,
      partnerTwoName: settings.partnerTwoName.slice(0, 80),
      partnerTwoEmail: settings.partnerTwoEmail.trim().toLowerCase().slice(0, 160),
      partnerTwoPhone: (formatWhatsAppDigits(settings.partnerTwoPhone) || cleanRealPhone(settings.partnerTwoPhone)).slice(0, 20),
      partnerTwoSplit: splitTwo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncPartnerContactOnProducts(
  contacts: {
    partnerOneName: string;
    partnerOnePhone: string;
    partnerTwoName: string;
    partnerTwoPhone: string;
  },
  existingProducts: Array<{
    id: string;
    uploadedByAdminId?: 'partner1' | 'partner2';
    uploadedByName?: string;
    uploadedByPhone?: string;
  }>
): Promise<number> {
  const p1Name = (contacts.partnerOneName || 'Partner 1').trim().slice(0, 80);
  const p1Phone = (formatWhatsAppDigits(contacts.partnerOnePhone) || cleanRealPhone(contacts.partnerOnePhone)).slice(0, 20);
  const p2Name = (contacts.partnerTwoName || 'Partner 2').trim().slice(0, 80);
  const p2Phone = (formatWhatsAppDigits(contacts.partnerTwoPhone) || cleanRealPhone(contacts.partnerTwoPhone)).slice(0, 20);

  const stale = existingProducts.filter((p) => {
    const isP2 = p.uploadedByAdminId === 'partner2';
    const nextName = isP2 ? p2Name : p1Name;
    const nextPhone = isP2 ? p2Phone : p1Phone;
    return (p.uploadedByName || '') !== nextName || (p.uploadedByPhone || '') !== nextPhone;
  });
  if (stale.length === 0) return 0;

  let updatedCount = 0;
  for (let i = 0; i < stale.length; i += 40) {
    const chunk = stale.slice(i, i + 40);
    const batch = writeBatch(db);
    for (const p of chunk) {
      const isP2 = p.uploadedByAdminId === 'partner2';
      batch.update(doc(db, 'products', p.id), {
        uploadedByName: isP2 ? p2Name : p1Name,
        uploadedByPhone: isP2 ? p2Phone : p1Phone,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      updatedCount += chunk.length;
    } catch {
      // Non-fatal: storefront still resolves live partner phone from storeConfig
    }
  }
  return updatedCount;
}

// -----------------------------------------------------------------------------
// Storefront Categories (Public Read, Admin Write)
// -----------------------------------------------------------------------------
export async function fetchPublicCategories(): Promise<StoreCategory[]> {
  const cached = categoriesMemoryCache || readLocalCache<StoreCategory[]>(CACHE_KEYS.categories);
  if (cached && Date.now() - cached.savedAt < PUBLIC_CACHE_TTL_MS) {
    categoriesMemoryCache = cached;
    return cached.data;
  }
  try {
    const q = query(collection(db, 'categories'), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StoreCategory, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100) || a.name.localeCompare(b.name));
    categoriesMemoryCache = { savedAt: Date.now(), data: list };
    writeLocalCache(CACHE_KEYS.categories, list);
    return list;
  } catch {
    return cached?.data || [];
  }
}

export async function saveCategoryAdmin(
  name: string,
  imageUrl = '',
  sortOrder = 100,
  existingId?: string
): Promise<StoreCategory> {
  const cleanName = normalizeCategoryName(name);
  if (cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }
  const id = existingId || slugifyCategoryId(cleanName);
  const cleanImg = (imageUrl || '').trim();
  if (cleanImg && !isSafeImageUrl(cleanImg)) {
    throw new Error('Please upload a valid JPG, PNG, or WebP category photo.');
  }
  const path = `categories/${id}`;
  try {
    const ref = doc(db, 'categories', id);
    const existingSnap = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      name: cleanName,
      sortOrder: Math.max(0, Math.min(1000, Math.round(Number(sortOrder) || 0))),
      ...(cleanImg ? { imageUrl: cleanImg } : { imageUrl: '' }),
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    invalidateCategoriesCache();
    return {
      id,
      name: cleanName,
      imageUrl: cleanImg,
      sortOrder: Number(payload.sortOrder),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
    invalidateCategoriesCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCategoryImageOnlyAdmin(
  categoryId: string,
  imageUrl: string
): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await updateDoc(doc(db, 'categories', categoryId), {
      imageUrl: imageUrl.trim(),
      updatedAt: serverTimestamp(),
    });
    invalidateCategoriesCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Automatically creates any new category documents (with empty imageUrl so admin can
 * upload the photo manually later) and removes them from hiddenCategories if needed.
 * Returns the list of newly created category names.
 */
export async function ensureCategoriesExistAdmin(
  categoryNames: string[],
  existingKnownNames: string[],
  storeConfig: StorePublicConfig
): Promise<{ created: string[]; updatedConfig: StorePublicConfig | null }> {
  const knownLower = new Set(existingKnownNames.map((n) => n.trim().toLowerCase()));
  const uniqueMissing: string[] = [];
  const seenMissing = new Set<string>();

  for (const raw of categoryNames) {
    const clean = normalizeCategoryName(raw);
    if (clean.length < 2) continue;
    const lower = clean.toLowerCase();
    if (knownLower.has(lower) || seenMissing.has(lower)) continue;
    seenMissing.add(lower);
    uniqueMissing.push(clean);
  }

  if (uniqueMissing.length === 0) {
    return { created: [], updatedConfig: null };
  }

  const created: string[] = [];
  const hiddenSet = new Set((storeConfig.hiddenCategories || []).map((h) => h.toLowerCase()));
  let unhidAny = false;
  let sortBase = existingKnownNames.length + 1;

  for (const catName of uniqueMissing) {
    const lower = catName.toLowerCase();
    if (hiddenSet.has(lower)) {
      hiddenSet.delete(lower);
      unhidAny = true;
    }
    await saveCategoryAdmin(catName, '', sortBase++);
    created.push(catName);
  }

  let updatedConfig: StorePublicConfig | null = null;
  if (unhidAny) {
    updatedConfig = {
      ...storeConfig,
      hiddenCategories: Array.from(hiddenSet),
    };
    await saveStorePublicConfig(updatedConfig);
  }

  return { created, updatedConfig };
}

// -----------------------------------------------------------------------------
// Unlimited Per-Colour Product Gallery (/products/{productId}/gallery/{photoId})
// -----------------------------------------------------------------------------
export async function fetchProductGallery(productId: string): Promise<ProductGalleryImage[]> {
  if (!productId) return [];
  const mem = galleryMemoryCache.get(productId);
  if (mem) return mem;
  try {
    const q = query(
      collection(db, 'products', productId, 'gallery'),
      orderBy('sortOrder', 'asc'),
      limit(300)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data() as Omit<ProductGalleryImage, 'id'>;
      return {
        id: d.id,
        color: (data.color || '').trim(),
        imageUrl: data.imageUrl || '',
        sortOrder: Number(data.sortOrder) || 0,
        createdAt: data.createdAt,
      };
    });
    galleryMemoryCache.set(productId, list);
    return list;
  } catch {
    return [];
  }
}

export async function saveProductGalleryAdmin(
  productId: string,
  items: Array<{ id?: string; color: string; imageUrl: string; sortOrder?: number }>
): Promise<ProductGalleryImage[]> {
  const cleanItems = items
    .map((item, idx) => ({
      id:
        item.id && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id)
          ? item.id
          : `img_${idx}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      color: (item.color || '').trim().slice(0, 60),
      imageUrl: (item.imageUrl || '')
        .trim()
        .replace(/^HTTPS:\/\//, 'https://')
        .replace(/^HTTP:\/\//, 'http://'),
      sortOrder: typeof item.sortOrder === 'number' ? Math.max(0, Math.min(10000, Math.round(item.sortOrder))) : idx,
    }))
    .filter((item) => isSafeImageUrl(item.imageUrl));

  try {
    const existingSnap = await getDocs(collection(db, 'products', productId, 'gallery'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
    const nextIds = new Set(cleanItems.map((i) => i.id));

    // Firestore writeBatch supports up to 500 ops; chunk safely at 200.
    const ops: Array<() => void> = [];
    let batch = writeBatch(db);
    let opCount = 0;

    const flushIfNeeded = async () => {
      if (opCount >= 180) {
        await batch.commit();
        batch = writeBatch(db);
        opCount = 0;
      }
    };

    for (const oldId of existingIds) {
      if (!nextIds.has(oldId)) {
        batch.delete(doc(db, 'products', productId, 'gallery', oldId));
        opCount += 1;
        await flushIfNeeded();
      }
    }

    for (const item of cleanItems) {
      const prev = existingMap.get(item.id);
      const ref = doc(db, 'products', productId, 'gallery', item.id);
      if (prev) {
        // Only write if colour, order, or image actually changed
        if (prev.color !== item.color || prev.sortOrder !== item.sortOrder || prev.imageUrl !== item.imageUrl) {
          batch.update(ref, {
            id: item.id,
            color: item.color,
            imageUrl: item.imageUrl,
            sortOrder: item.sortOrder,
          });
          opCount += 1;
          await flushIfNeeded();
        }
      } else {
        batch.set(ref, {
          id: item.id,
          color: item.color,
          imageUrl: item.imageUrl,
          sortOrder: item.sortOrder,
          createdAt: serverTimestamp(),
        });
        opCount += 1;
        await flushIfNeeded();
      }
    }

    if (opCount > 0) {
      await batch.commit();
    }
    void ops;
    const saved = cleanItems.map((i) => ({ id: i.id, color: i.color, imageUrl: i.imageUrl, sortOrder: i.sortOrder }));
    galleryMemoryCache.set(productId, saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${productId}/gallery`);
  }
}

// -----------------------------------------------------------------------------
// Catalog Products (Public) & Product Costs (Admin-Only)
// -----------------------------------------------------------------------------
const LEGACY_FAKE_SEED_RATINGS: Record<string, string> = {
  'blush-rose-organza-saree': '4.9:24',
  'blush-rose-embroidered-organza-saree': '4.9:24',
  'champagne-tonal-coord-set': '4.7:15',
  'champagne-tonal-embroidered-co-ord-set': '4.7:15',
  'obsidian-gold-heritage-lehenga': '4.9:11',
  'obsidian-gold-heritage-lehenga-set': '4.9:11',
  'charcoal-silk-kurta-nehru-jacket': '4.8:9',
  'charcoal-silk-kurta-gold-nehru-jacket': '4.8:9',
  'emerald-silk-anarkali-kurti': '4.8:18',
};

function stripLegacyFakeSeedRating(p: Product): Product {
  const sig = `${Number(p.ratingAvg ?? 0)}:${Number(p.ratingCount ?? 0)}`;
  const matchById = LEGACY_FAKE_SEED_RATINGS[p.id];
  const matchBySlug = p.slug ? LEGACY_FAKE_SEED_RATINGS[p.slug] : undefined;
  const sku = (p.sku || '').toUpperCase();
  const known =
    (matchById && sig === matchById) ||
    (matchBySlug && sig === matchBySlug) ||
    (p.productCode === 'F612-000002' && sig === '4.9:24') ||
    (p.productCode === 'F612-000004' && sig === '4.7:15') ||
    (p.productCode === 'F612-000003' && sig === '4.9:11') ||
    (p.productCode === 'F612-000005' && sig === '4.8:9') ||
    (sku === 'F612-SR-02' && sig === '4.9:24') ||
    (sku === 'F612-CS-04' && sig === '4.7:15') ||
    (sku === 'F612-LH-03' && sig === '4.9:11') ||
    (sku === 'F612-MN-05' && sig === '4.8:9') ||
    (sku === 'F612-KR-01' && sig === '4.8:18');
  if (known) {
    return { ...p, ratingAvg: 0, ratingCount: 0 };
  }
  return p;
}

export async function fetchPublicProducts(options?: { forceRefresh?: boolean }): Promise<Product[]> {
  const cached = productsMemoryCache || readLocalCache<Product[]>(CACHE_KEYS.products);
  if (!options?.forceRefresh && cached && Date.now() - cached.savedAt < PUBLIC_CACHE_TTL_MS) {
    productsMemoryCache = cached;
    return cached.data;
  }
  try {
    const q = query(
      collection(db, 'products'),
      where('active', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => stripPrivateProductFields({ id: d.id, ...(d.data() as Record<string, unknown>) }))
      .filter((p) => isCustomerVisibleProduct(p))
      .map((p) => stripLegacyFakeSeedRating(p));
    productsMemoryCache = { savedAt: Date.now(), data: list };
    writeLocalCache(CACHE_KEYS.products, list);
    return list;
  } catch (error) {
    if (cached && cached.data.length > 0) {
      return cached.data;
    }
    throw error;
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      stripPrivateProductFields({ id: d.id, ...(d.data() as Record<string, unknown>) })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductVariants(productId: string): Promise<ProductVariant[]> {
  try {
    const q = query(collection(db, 'products', productId, 'variants'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProductVariant);
  } catch {
    return [];
  }
}

export async function fetchProductCostsAdmin(): Promise<Record<string, ProductCost>> {
  const path = 'productCosts';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const map: Record<string, ProductCost> = {};
    snap.docs.forEach((d) => {
      map[d.id] = d.data() as ProductCost;
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchInventoryLogsAdmin(maxRows = 120): Promise<InventoryLog[]> {
  const path = 'inventoryLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryLog, 'id'>) }));
  } catch {
    return [];
  }
}

function makeLogId(prefix = 'inv'): string {
  const rand =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function'
      ? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export interface ProductPrivatePayload {
  costPrice: number;
  internalNotes: string;
  supplierLink?: string;
  meeshoProductCode?: string;
  sourcingMethod?: SourcingMethod;
  supplierNotes?: string;
}

export async function saveProductAdmin(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  privateData?: number | ProductPrivatePayload | null,
  internalNotesLegacy = '',
  isNew = false,
  actorUid = 'admin'
): Promise<{ productCode: string }> {
  const path = `products/${product.id}`;
  const cleanMrp = Math.max(product.price, product.mrp);
  const rawGallery =
    Array.isArray(product.imageUrls) && product.imageUrls.length > 0
      ? product.imageUrls
      : [product.imageUrl];
  const validGallery = rawGallery
    .map((u) =>
      (u || '')
        .trim()
        .replace(/^HTTPS:\/\//, 'https://')
        .replace(/^HTTP:\/\//, 'http://')
    )
    .filter((u) => isSafeImageUrl(u))
    .slice(0, 7);
  if (validGallery.length < 1) {
    throw new Error('Please upload at least 1 valid JPG, PNG, or WebP product photo.');
  }
  const safeImg = validGallery[0];
  const uploadedByAdminId =
    product.uploadedByAdminId === 'partner2' ? 'partner2' : 'partner1';

  const normalizedSizes = Array.from(
    new Map(
      (product.sizes || [])
        .map((s) => (s || '').trim().replace(/\s+/g, ' ').slice(0, 32))
        .filter(Boolean)
        .map((s) => [s.toLowerCase(), s])
    ).values()
  ).slice(0, MAX_PRODUCT_SIZES);
  const cleanSizes = normalizedSizes.length > 0 ? normalizedSizes : ['Free Size'];
  const normalizedColorOptions = getNormalizedColorOptions(product)
    .slice(0, 16)
    .map((opt, idx) => {
      const cleanImg = (opt.imageUrl || '').trim();
      const safeOptImg =
        cleanImg && !cleanImg.startsWith('data:') && isSafeImageUrl(cleanImg)
          ? cleanImg.slice(0, 1000)
          : undefined;
      const cleanOverride =
        typeof opt.price === 'number' && Number.isFinite(opt.price) && opt.price > 0
          ? Math.min(500000, Math.round(opt.price))
          : undefined;
      return {
        name: opt.name.trim().slice(0, 60),
        hex: normalizeHexColor(opt.hex, opt.name),
        active: opt.active !== false,
        sortOrder: idx,
        ...(cleanOverride ? { price: cleanOverride } : {}),
        ...(safeOptImg ? { imageUrl: safeOptImg } : {}),
      };
    });
  const activeColorNames = normalizedColorOptions
    .filter((c) => c.active !== false)
    .map((c) => c.name);
  const cleanColors = (
    activeColorNames.length > 0
      ? activeColorNames
      : normalizedColorOptions.map((c) => c.name)
  ).slice(0, 16);
  const normalizedVariants: ProductVariant[] = (
    Array.isArray(product.variants) && product.variants.length > 0
      ? product.variants
      : buildDefaultVariants(cleanSizes, cleanColors, product.stock)
  )
    .slice(0, 60)
    .map((v) => ({
      variantId: buildVariantId(v.size, v.color),
      size: v.size.trim().slice(0, 32),
      color: v.color.trim().slice(0, 60),
      physicalStock: Math.max(0, Math.round(Number(v.physicalStock) || 0)),
      reservedStock: Math.max(0, Math.round(Number(v.reservedStock) || 0)),
      manualOutOfStock: Boolean(v.manualOutOfStock),
      lowStockThreshold: Math.max(0, Math.round(Number(v.lowStockThreshold ?? 5))),
    }));

  const aggregateAvailable = product.manualOutOfStock || product.archived
    ? 0
    : normalizedVariants.reduce((sum, v) => sum + computeVariantAvailable(v), 0);
  const aggregateReserved = normalizedVariants.reduce((sum, v) => sum + v.reservedStock, 0);

  const cleanNameVal = (product.name || '').trim().slice(0, 120);
  const cleanDescVal = (product.description || '').trim().slice(0, 1500);
  const cleanCatVal = (product.category || '').trim().slice(0, 40);
  const cleanPriceVal = Math.round(Number(product.price));
  const cleanMrpVal = Math.round(Number(cleanMrp));

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(product.id)) {
    throw new Error('Product ID contains invalid characters.');
  }
  if (cleanNameVal.length < 2) {
    throw new Error('Product Name must be at least 2 characters.');
  }
  if (cleanCatVal.length < 2) {
    throw new Error('Category must be at least 2 characters.');
  }
  if (!Number.isFinite(cleanPriceVal) || cleanPriceVal < 1 || cleanPriceVal > 500000) {
    throw new Error('Selling Price must be between ₹1 and ₹5,00,000.');
  }
  if (!Number.isFinite(cleanMrpVal) || cleanMrpVal < cleanPriceVal || cleanMrpVal > 1000000) {
    throw new Error('MRP must be at least Selling Price and up to ₹10,00,000.');
  }
  if (!Number.isFinite(aggregateAvailable) || aggregateAvailable < 0 || aggregateAvailable > 100000) {
    throw new Error('Stock Qty must be between 0 and 1,00,000.');
  }

  let failPath = path;
  let failStep = 'init';
  let assignedCode = product.productCode || '';
  let existingExists = false;
  let diagInfo = '';

  try {
    failStep = 'getDoc';
    const prodRef = doc(db, 'products', product.id);
    const existingSnap = await getDoc(prodRef);
    existingExists = existingSnap.exists();

    if (existingSnap.exists() && existingSnap.data()?.productCode) {
      // Permanent immutable code: NEVER change once minted
      assignedCode = String(existingSnap.data().productCode);
    } else {
      failPath = 'counters/productCode';
      failStep = 'counter';
      await runTransaction(db, async (tx) => {
        const counterRef = doc(db, 'counters', 'productCode');
        const counterSnap = await tx.get(counterRef);
        const currentSeq = counterSnap.exists()
          ? Number(counterSnap.data()?.nextSeq || 0)
          : 5; // reserve 1-5 for starter items
        const nextSeq = (Number.isFinite(currentSeq) && currentSeq >= 0 ? currentSeq : 5) + 1;
        assignedCode = formatProductCode(nextSeq);
        tx.set(counterRef, { nextSeq, updatedAt: serverTimestamp() });
      });
    }

    const cleanSkuVal = (product.sku || assignedCode).trim().slice(0, 32);
    if (cleanSkuVal.length < 2) {
      throw new Error('SKU must be at least 2 characters.');
    }

    const resolvedStatus: ProductStatus =
      product.archived
        ? 'hidden'
        : product.status === 'draft' || product.status === 'published' || product.status === 'hidden'
        ? product.status
        : product.active
        ? 'published'
        : 'draft';
    const isLive = resolvedStatus === 'published' && !product.archived;
    const computedSlug = slugifyRoutePart(product.slug || product.name) || slugifyRoutePart(product.id) || 'product';
    const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<Product>) : {};
    const prevSlugList = Array.isArray(existingData.previousSlugs)
      ? [...existingData.previousSlugs.map((s) => slugifyRoutePart(String(s || ''))).filter(Boolean)]
      : Array.isArray(product.previousSlugs)
      ? [...product.previousSlugs.map((s) => slugifyRoutePart(String(s || ''))).filter(Boolean)]
      : [];
    const oldSlug = existingData.slug ? slugifyRoutePart(existingData.slug) : '';
    if (oldSlug && oldSlug !== computedSlug && !prevSlugList.includes(oldSlug)) {
      prevSlugList.unshift(oldSlug);
    }
    const cleanPreviousSlugs = Array.from(new Set(prevSlugList))
      .filter((s) => s && s !== computedSlug)
      .slice(0, 10);
    const shouldOmitDupBase64 = safeImg.startsWith('data:image/') && validGallery.length === 1;

    failPath = path;
    failStep = existingExists ? 'updateDoc' : 'setDoc';
    const basePayload: Record<string, unknown> = {
      id: product.id,
      slug: computedSlug.slice(0, 80),
      ...(cleanPreviousSlugs.length > 0 ? { previousSlugs: cleanPreviousSlugs } : {}),
      productCode: assignedCode,
      sku: cleanSkuVal,
      name: cleanNameVal,
      category: cleanCatVal,
      description: cleanDescVal.length >= 2 ? cleanDescVal : cleanNameVal,
      fabric: (product.fabric || '').trim().slice(0, 120),
      care: (product.care || '').trim().slice(0, 200),
      sizeChart: (product.sizeChart || '').trim().slice(0, 1500),
      packContents: (product.packContents || '').trim().slice(0, 200),
      dispatchTime: (product.dispatchTime || '').trim().slice(0, 120),
      maxDeliveryDays: Math.max(
        0,
        Math.min(90, Math.round(Number(product.maxDeliveryDays) || 0))
      ),
      deliveryMode: product.deliveryMode === 'manual' ? 'manual' : 'auto',
      deliveryDate: isValidIsoDate(product.deliveryDate) ? product.deliveryDate : '',
      returnPolicy: (product.returnPolicy || '').trim().slice(0, 300),
      fitShape: (product.fitShape || '').trim().slice(0, 80),
      length: (product.length || '').trim().slice(0, 80),
      neck: (product.neck || '').trim().slice(0, 80),
      sleeveLength: (product.sleeveLength || '').trim().slice(0, 80),
      sleeveStyling: (product.sleeveStyling || '').trim().slice(0, 80),
      pattern: (product.pattern || '').trim().slice(0, 80),
      printOrPatternType: (product.printOrPatternType || '').trim().slice(0, 80),
      netQuantity: (product.netQuantity || '').trim().slice(0, 40),
      numberOfPockets: (product.numberOfPockets || '').trim().slice(0, 40),
      occasion: (product.occasion || '').trim().slice(0, 80),
      hemline: (product.hemline || '').trim().slice(0, 80),
      brand: (product.brand || '').trim().slice(0, 80),
      character: (product.character || '').trim().slice(0, 80),
      genericName: (product.genericName || '').trim().slice(0, 80),
      countryOfOrigin: (product.countryOfOrigin || '').trim().slice(0, 80),
      color: cleanColors[0] || '',
      colors: cleanColors,
      colorOptions: normalizedColorOptions,
      badge: (product.badge || '').trim().slice(0, 32),
      price: cleanPriceVal,
      mrp: cleanMrpVal,
      stock: aggregateAvailable,
      reservedStockTotal: aggregateReserved,
      sizes: cleanSizes,
      variants: normalizedVariants,
      manualOutOfStock: Boolean(product.manualOutOfStock),
      archived: Boolean(product.archived),
      status: resolvedStatus,
      imageUrl: safeImg,
      ...(shouldOmitDupBase64 ? {} : { imageUrls: validGallery }),
      uploadedByAdminId,
      uploadedByName: (
        product.uploadedByName || (uploadedByAdminId === 'partner2' ? 'Partner 2' : 'Partner 1')
      )
        .trim()
        .slice(0, 80),
      uploadedByPhone: (product.uploadedByPhone || '').trim().slice(0, 20),
      featured: Boolean(product.featured),
      active: isLive,
      ratingAvg: Math.max(0, Math.min(5, Number(product.ratingAvg ?? 0) || 0)),
      ratingCount: Math.max(0, Math.round(Number(product.ratingCount ?? 0) || 0)),
      updatedAt: serverTimestamp(),
    };

    const safeSku = cleanSkuVal;
    const safeDesc = cleanDescVal.length >= 2 ? cleanDescVal : cleanNameVal;
    if (product.id.length > 64) {
      throw new Error('Product ID is too long (max 64 characters).');
    }
    if (!/^F612-[0-9]{6,}$/.test(assignedCode)) {
      throw new Error(`Assigned product code "${assignedCode}" is invalid.`);
    }
    if (safeSku.length < 2 || safeSku.length > 32) {
      throw new Error('SKU must be 2–32 characters.');
    }
    if (safeDesc.length < 2 || safeDesc.length > 1500) {
      throw new Error('Description must be 2–1500 characters.');
    }
    if (cleanColors.length < 1 || cleanColors.length > 16) {
      throw new Error('At least 1 colour (max 16) is required.');
    }
    if (cleanSizes.length < 1 || cleanSizes.length > 20 || !cleanSizes[0]) {
      throw new Error('At least 1 size (max 20) is required.');
    }

    const approxBytes = JSON.stringify({
      ...basePayload,
      updatedAt: '0000-00-00T00:00:00Z',
    }).length;
    diagInfo = `step=${failStep} id=${product.id} idLen=${product.id.length} code=${assignedCode} sku=${safeSku} catLen=${cleanCatVal.length} descLen=${safeDesc.length} price=${cleanPriceVal} mrp=${cleanMrpVal} stock=${aggregateAvailable} sizes=${cleanSizes.length} colors=${cleanColors.length} vars=${normalizedVariants.length} img=${safeImg.startsWith('data:') ? safeImg.slice(0, 23) : safeImg.slice(0, 10)} imgLen=${safeImg.length} dupOmit=${shouldOmitDupBase64} KB=${Math.round(approxBytes / 1024)} phoneLen=${String(basePayload.uploadedByPhone).length}`;
    if (approxBytes > 950_000) {
      throw new Error(`Selected product cover photo is too large (${Math.round(approxBytes / 1024)} KB). Please upload a smaller JPG/PNG/WebP image.`);
    }

    if (existingExists) {
      await updateDoc(prodRef, basePayload);
    } else {
      await setDoc(prodRef, { ...basePayload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.trim().startsWith('{') &&
      !/missing or insufficient permissions/i.test(error.message)
    ) {
      throw error;
    }
    const errCode = (error as { code?: string })?.code || 'unknown';
    const rawMsg = error instanceof Error ? error.message : String(error);
    console.error('saveProductAdmin failed:', { failPath, failStep, errCode, rawMsg, diagInfo });
    throw new Error(
      `Save failed [${errCode}] at ${failStep} (${failPath}). ${diagInfo || rawMsg.slice(0, 140)}`
    );
  }

  // Optional admin-only supplier metadata (NEVER blocks saving the product and NEVER requires Private Cost)
  const priv: ProductPrivatePayload | null =
    privateData == null
      ? null
      : typeof privateData === 'number'
      ? { costPrice: privateData, internalNotes: internalNotesLegacy, sourcingMethod: 'own' }
      : privateData;
  const hasSupplierMeta =
    priv &&
    Boolean(
      (priv.supplierLink || '').trim() ||
        (priv.meeshoProductCode || '').trim() ||
        (priv.supplierNotes || '').trim() ||
        (priv.internalNotes || '').trim() ||
        priv.sourcingMethod === 'meesho'
    );
  if (priv && hasSupplierMeta) {
    try {
      const costRef = doc(db, 'productCosts', product.id);
      const costPayload: Record<string, unknown> = {
        productId: product.id,
        costPrice: 0,
        internalNotes: (priv.internalNotes || '').trim().slice(0, 500),
        sourcingMethod: priv.sourcingMethod === 'meesho' ? 'meesho' : 'own',
        updatedAt: serverTimestamp(),
      };
      if (priv.supplierLink !== undefined) {
        costPayload.supplierLink = priv.supplierLink.trim().slice(0, 500);
      }
      if (priv.meeshoProductCode !== undefined) {
        costPayload.meeshoProductCode = priv.meeshoProductCode.trim().slice(0, 64);
      }
      if (priv.supplierNotes !== undefined) {
        costPayload.supplierNotes = priv.supplierNotes.trim().slice(0, 500);
      }
      await setDoc(costRef, costPayload);
    } catch {
      // Non-blocking: optional private notes/links never fail product creation or import
    }
  }

  // Write variant subcollection documents & initial inventory logs in their own isolated batch
  try {
    failPath = `products/${product.id}/variants`;
    const batch = writeBatch(db);
    for (const v of normalizedVariants) {
      const vRef = doc(db, 'products', product.id, 'variants', v.variantId);
      batch.set(vRef, {
        variantId: v.variantId,
        size: v.size,
        color: v.color,
        physicalStock: v.physicalStock,
        reservedStock: v.reservedStock,
        manualOutOfStock: Boolean(v.manualOutOfStock),
        lowStockThreshold: v.lowStockThreshold ?? 5,
        updatedAt: serverTimestamp(),
      });
      if (isNew) {
        const logRef = doc(db, 'inventoryLogs', makeLogId('init'));
        batch.set(logRef, {
          productId: product.id,
          productCode: assignedCode,
          productName: cleanNameVal,
          variantId: v.variantId,
          size: v.size,
          color: v.color,
          prevPhysical: 0,
          newPhysical: v.physicalStock,
          prevReserved: 0,
          newReserved: v.reservedStock,
          delta: v.physicalStock,
          reason: 'initial_stock' satisfies InventoryLogReason,
          note: 'Initial stock set on product creation',
          actorUid,
          actorRole: 'admin',
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    invalidateProductsCache(product.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, failPath);
  }

  return { productCode: assignedCode };
}

export async function adjustVariantStockAdmin(params: {
  product: Product;
  variantId: string;
  newPhysicalStock: number;
  manualOutOfStock: boolean;
  reason: InventoryLogReason;
  note?: string;
  actorUid: string;
}): Promise<void> {
  const path = `products/${params.product.id}/variants/${params.variantId}`;
  const cleanPhysical = Math.max(0, Math.round(Number(params.newPhysicalStock) || 0));
  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', params.product.id);
      const varRef = doc(db, 'products', params.product.id, 'variants', params.variantId);
      const [prodSnap, varSnap] = await Promise.all([tx.get(prodRef), tx.get(varRef)]);
      if (!prodSnap.exists()) throw new Error('Product not found.');

      const prodData = prodSnap.data() as Product;
      const existingVariants: ProductVariant[] =
        Array.isArray(prodData.variants) && prodData.variants.length > 0
          ? [...prodData.variants]
          : buildDefaultVariants(prodData.sizes || ['Free Size'], getProductColors(prodData), prodData.stock);

      const idx = existingVariants.findIndex((v) => v.variantId === params.variantId);
      const currentVar: ProductVariant = varSnap.exists()
        ? (varSnap.data() as ProductVariant)
        : idx >= 0
        ? existingVariants[idx]
        : {
            variantId: params.variantId,
            size: params.product.sizes[0] || 'Free Size',
            color: getPrimaryColor(params.product),
            physicalStock: 0,
            reservedStock: 0,
            manualOutOfStock: false,
          };

      const prevPhysical = currentVar.physicalStock;
      const nextVar: ProductVariant = {
        ...currentVar,
        physicalStock: cleanPhysical,
        reservedStock: Math.min(currentVar.reservedStock, cleanPhysical),
        manualOutOfStock: params.manualOutOfStock,
      };
      if (idx >= 0) existingVariants[idx] = nextVar;
      else existingVariants.push(nextVar);

      const aggregateAvailable = prodData.manualOutOfStock || prodData.archived
        ? 0
        : existingVariants.reduce((sum, v) => sum + computeVariantAvailable(v), 0);
      const aggregateReserved = existingVariants.reduce((sum, v) => sum + v.reservedStock, 0);

      tx.set(varRef, { ...nextVar, updatedAt: serverTimestamp() });
      tx.update(prodRef, {
        variants: existingVariants,
        stock: aggregateAvailable,
        reservedStockTotal: aggregateReserved,
        updatedAt: serverTimestamp(),
      });

      const logRef = doc(db, 'inventoryLogs', makeLogId('adj'));
      tx.set(logRef, {
        productId: params.product.id,
        productCode: prodData.productCode || '',
        productName: prodData.name.slice(0, 120),
        variantId: nextVar.variantId,
        size: nextVar.size,
        color: nextVar.color,
        prevPhysical,
        newPhysical: cleanPhysical,
        prevReserved: currentVar.reservedStock,
        newReserved: nextVar.reservedStock,
        delta: cleanPhysical - prevPhysical,
        reason: params.reason,
        note: (params.note || '').slice(0, 300),
        actorUid: params.actorUid,
        actorRole: 'admin',
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleProductOOSAdmin(
  productId: string,
  manualOutOfStock: boolean,
  archived = false
): Promise<void> {
  const path = `products/${productId}`;
  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', productId);
      const snap = await tx.get(prodRef);
      if (!snap.exists()) return;
      const data = snap.data() as Product;
      const variants = Array.isArray(data.variants) ? data.variants : [];
      const nextStock = manualOutOfStock || archived
        ? 0
        : variants.length > 0
        ? variants.reduce((s, v) => s + computeVariantAvailable(v), 0)
        : Math.max(0, data.stock);
      tx.update(prodRef, {
        manualOutOfStock,
        archived,
        ...(archived ? { active: false } : {}),
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setProductStatusAdmin(
  productId: string,
  status: ProductStatus
): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      status,
      active: status === 'published',
      archived: status === 'hidden',
      updatedAt: serverTimestamp(),
    });
    invalidateProductsCache(productId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductDeliveryAdmin(
  productId: string,
  delivery: {
    maxDeliveryDays?: number;
    deliveryMode: 'auto' | 'manual';
    deliveryDate?: string;
  }
): Promise<void> {
  const path = `products/${productId}`;
  const cleanDays = Math.max(0, Math.min(90, Math.round(Number(delivery.maxDeliveryDays) || 0)));
  const cleanDate = isValidIsoDate(delivery.deliveryDate) ? delivery.deliveryDate : '';
  try {
    await updateDoc(doc(db, 'products', productId), {
      maxDeliveryDays: cleanDays,
      deliveryMode: delivery.deliveryMode === 'manual' ? 'manual' : 'auto',
      deliveryDate: cleanDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Targeted image-only update used by the Cloudinary migration tool so product
 * prices, stock, colours, sizes, and descriptions are never touched.
 */
export async function updateProductImagesOnlyAdmin(
  productId: string,
  imageUrl: string,
  imageUrls: string[]
): Promise<void> {
  const path = `products/${productId}`;
  const cleanPrimary = imageUrl.trim();
  const cleanList = imageUrls
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 7);
  try {
    await updateDoc(doc(db, 'products', productId), {
      imageUrl: cleanPrimary,
      imageUrls: cleanList.length > 0 ? cleanList : [cleanPrimary],
      updatedAt: serverTimestamp(),
    });
    invalidateProductsCache(productId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateProductAdmin(
  product: Product,
  cost: ProductCost | undefined,
  actorUid = 'admin'
): Promise<{ id: string; productCode: string }> {
  const nextId = slugifyProductId(`${product.name} copy`);
  const nextSku = `${(product.sku || 'F612').slice(0, 24)}-CPY`;
  const copy: Omit<Product, 'createdAt' | 'updatedAt'> = {
    ...product,
    id: nextId,
    slug: slugifyRoutePart(`${product.name}-copy-${nextId.slice(-4)}`),
    productCode: undefined,
    sku: nextSku,
    name: `${product.name.slice(0, 110)} (Copy)`,
    status: 'draft',
    active: false,
    archived: false,
    featured: false,
    ratingAvg: 0,
    ratingCount: 0,
    variants: (product.variants || []).map((v) => ({
      ...v,
      reservedStock: 0,
    })),
  };
  const { productCode } = await saveProductAdmin(
    copy,
    {
      costPrice: cost?.costPrice ?? 0,
      internalNotes: cost?.internalNotes ?? '',
      supplierLink: cost?.supplierLink ?? '',
      meeshoProductCode: cost?.meeshoProductCode ?? '',
      sourcingMethod: cost?.sourcingMethod ?? 'own',
      supplierNotes: cost?.supplierNotes ?? '',
    },
    '',
    true,
    actorUid
  );
  return { id: nextId, productCode };
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  // Note: deleting a product never resets or decrements /counters/productCode
  // so permanent Fashion 612 product codes are never reused.
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'productCosts', productId));
    await batch.commit();
    invalidateProductsCache(productId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterCatalogAdmin(): Promise<void> {
  try {
    const batch = writeBatch(db);

    for (const prod of STARTER_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        ...prod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const cost of STARTER_PRODUCT_COSTS) {
      batch.set(doc(db, 'productCosts', cost.productId), {
        ...cost,
        updatedAt: serverTimestamp(),
      });
    }

    for (const coupon of DEFAULT_COUPONS) {
      batch.set(doc(db, 'coupons', coupon.code), {
        ...coupon,
        updatedAt: serverTimestamp(),
      });
    }

    const [pubSnap, txtSnap] = await Promise.all([
      getDoc(doc(db, 'storeConfig', 'public')),
      getDoc(doc(db, 'storeConfig', 'texts')),
    ]);

    if (!pubSnap.exists()) {
      batch.set(doc(db, 'storeConfig', 'public'), {
        ...DEFAULT_STORE_CONFIG,
        updatedAt: serverTimestamp(),
      });
    }

    if (!txtSnap.exists()) {
      batch.set(doc(db, 'storeConfig', 'texts'), {
        ...DEFAULT_SITE_TEXTS,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/seed');
  }
}

// -----------------------------------------------------------------------------
// Reviews
// -----------------------------------------------------------------------------
export async function fetchProductReviews(productId: string): Promise<Review[]> {
  try {
    const q = query(
      collection(db, 'products', productId, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }));
  } catch {
    return [];
  }
}

export async function createProductReview(
  productId: string,
  user: User,
  authorName: string,
  rating: number,
  comment: string
): Promise<void> {
  const reviewId = `rev_${user.uid.slice(0, 12)}_${Date.now()}`;
  const path = `products/${productId}/reviews/${reviewId}`;
  try {
    await setDoc(doc(db, 'products', productId, 'reviews', reviewId), {
      productId,
      userId: user.uid,
      authorName: authorName.trim().slice(0, 80),
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      comment: comment.trim().slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// -----------------------------------------------------------------------------
// Customer Profile & Wishlist
// -----------------------------------------------------------------------------
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) return snap.data() as UserProfile;
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ userId: d.id, ...(d.data() as Omit<UserProfile, 'userId'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUserProfile(
  user: User,
  details: Partial<
    Pick<
      UserProfile,
      'displayName' | 'phone' | 'address' | 'city' | 'state' | 'pincode' | 'termsAccepted'
    >
  >
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const alreadyAccepted = snap.exists() && snap.data()?.termsAccepted === true;
    const termsFields = alreadyAccepted
      ? {}
      : details.termsAccepted === true
      ? { termsAccepted: true, termsAcceptedAt: serverTimestamp() }
      : details.termsAccepted === false
      ? { termsAccepted: false }
      : {};
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: user.uid,
        email: (user.email || '').toLowerCase().slice(0, 160),
        displayName: (details.displayName || user.displayName || 'Fashion 612 Customer').slice(0, 100),
        phone: (details.phone || '').slice(0, 20),
        address: (details.address || '').slice(0, 300),
        city: (details.city || '').slice(0, 80),
        state: (details.state || '').slice(0, 80),
        pincode: (details.pincode || '').slice(0, 6),
        ...termsFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (details.displayName || user.displayName || 'Fashion 612 Customer').slice(0, 100),
        phone: (details.phone || '').slice(0, 20),
        address: (details.address || '').slice(0, 300),
        city: (details.city || '').slice(0, 80),
        state: (details.state || '').slice(0, 80),
        pincode: (details.pincode || '').slice(0, 6),
        ...termsFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchWishlistIds(uid: string): Promise<string[]> {
  try {
    const q = query(collection(db, 'users', uid, 'wishlist'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch {
    return [];
  }
}

export async function fetchSavedAddresses(uid: string): Promise<SavedAddress[]> {
  try {
    const q = query(collection(db, 'users', uid, 'addresses'), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SavedAddress, 'id'>) }))
      .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  } catch {
    return [];
  }
}

export async function saveCustomerAddress(
  uid: string,
  addr: Omit<SavedAddress, 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/addresses/${addr.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'addresses', addr.id), {
      id: addr.id,
      label: addr.label.trim().slice(0, 40) || 'Home',
      recipientName: addr.recipientName.trim().slice(0, 100),
      phone: addr.phone.trim().slice(0, 20),
      houseBuilding: addr.houseBuilding.trim().slice(0, 160),
      streetLocality: addr.streetLocality.trim().slice(0, 160),
      city: addr.city.trim().slice(0, 80),
      state: addr.state.trim().slice(0, 80),
      pincode: addr.pincode.trim().slice(0, 6),
      country: (addr.country || 'India').trim().slice(0, 60),
      isDefault: Boolean(addr.isDefault),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomerAddress(uid: string, addressId: string): Promise<void> {
  const path = `users/${uid}/addresses/${addressId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleWishlistDoc(
  uid: string,
  productId: string,
  shouldSave: boolean
): Promise<void> {
  const path = `users/${uid}/wishlist/${productId}`;
  try {
    const ref = doc(db, 'users', uid, 'wishlist', productId);
    if (shouldSave) {
      await setDoc(ref, { productId, addedAt: serverTimestamp() });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Orders & Order Financials (Admin-Only Cost/Profit)
// -----------------------------------------------------------------------------
export async function createCustomerOrder(
  orderData: Omit<Order, 'id' | 'status' | 'courierName' | 'createdAt' | 'updatedAt'>,
  existingTrackingCodes: Iterable<string> = []
): Promise<{
  orderId: string;
  trackingId: string;
  assignedAdmins: string[];
  stockReserved: boolean;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
}> {
  let randPart = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    randPart = Array.from(bytes, (b) => (b % 36).toString(36)).join('');
  } else {
    randPart = Math.random().toString(36).slice(2, 8);
  }
  const orderId = `ord_${Date.now()}_${randPart}`;
  const path = `orders/${orderId}`;
  const candidateTracking = (orderData.trackingId || '').trim().toUpperCase();
  const trackingId = isValidTrackingCode(candidateTracking)
    ? candidateTracking
    : generateTrackingCode(existingTrackingCodes);

  const adminSet = new Set<string>();
  const rawItems = orderData.items.slice(0, 30);

  const isGuest = Boolean(orderData.isGuestOrder || orderData.userId === 'guest');
  const lookupKey = buildOrderTrackingKey(orderData.orderNumber, orderData.phone);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      // Load authoritative store config & optional coupon
      const cfgSnap = await tx.get(doc(db, 'storeConfig', 'public'));
      const cfgData = cfgSnap.exists() ? (cfgSnap.data() as Partial<StorePublicConfig>) : {};
      const fee = typeof cfgData.shippingFee === 'number' ? cfgData.shippingFee : DEFAULT_STORE_CONFIG.shippingFee;
      const freeThreshold =
        typeof cfgData.freeShippingThreshold === 'number'
          ? cfgData.freeShippingThreshold
          : DEFAULT_STORE_CONFIG.freeShippingThreshold;

      let coupon: Coupon | null = null;
      let cleanCoupon = '';
      if (orderData.couponCode) {
        cleanCoupon = orderData.couponCode.trim().toUpperCase();
        const couponSnap = await tx.get(doc(db, 'coupons', cleanCoupon));
        if (couponSnap.exists()) {
          coupon = couponSnap.data() as Coupon;
        }
      }

      const sanitizedItems: Array<Record<string, unknown>> = [];
      const pendingVariantUpdates: Array<{
        ref: ReturnType<typeof doc>;
        nextReserved: number;
        logPayload: Record<string, unknown>;
      }> = [];

      let authoritativeSubtotal = 0;
      let anyVariantReserved = false;

      for (const item of rawItems) {
        const qty = Math.max(1, Math.min(20, Math.round(Number(item.quantity) || 1)));
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await tx.get(prodRef);

        let unitPrice = Math.round(item.price);
        let prodCode = item.productCode || '';
        const chosenColor = (item.color || 'Standard').trim();
        const variantId = item.variantId || buildVariantId(item.size, chosenColor);
        let ownerId = item.uploadedByAdminId;
        let ownerName = item.uploadedByName;
        let ownerPhone = item.uploadedByPhone;

        let chosenColorHex = item.colorHex || suggestColorHex(chosenColor);
        if (prodSnap.exists()) {
          const pData = prodSnap.data() as Product;
          if (!pData.active || pData.archived || pData.manualOutOfStock || getProductStatus(pData) !== 'published') {
            throw new Error(`"${pData.name}" is currently unavailable or out of stock.`);
          }
          const colorOpt = getColorOptionByName(pData, chosenColor);
          if (colorOpt && colorOpt.active === false) {
            throw new Error(`"${pData.name}" (Colour: ${chosenColor}) is currently unavailable.`);
          }
          // Re-verify price authoritatively from Firestore (respecting per-colour price override)
          unitPrice = getEffectiveColorPrice(pData, chosenColor) || unitPrice;
          chosenColorHex = colorOpt?.hex || suggestColorHex(chosenColor);
          prodCode = pData.productCode || prodCode;
          ownerId = pData.uploadedByAdminId || ownerId;
          ownerName = pData.uploadedByName || ownerName;
          ownerPhone = pData.uploadedByPhone || ownerPhone;

          // Atomically reserve variant stock for signed-in verified customers
          // (Unauthenticated guest checkout checks availability read-only; admin reserves on confirmation.)
          const varRef = doc(db, 'products', item.productId, 'variants', variantId);
          const varSnap = await tx.get(varRef);
          if (varSnap.exists()) {
            const vData = varSnap.data() as ProductVariant;
            if (vData.manualOutOfStock) {
              throw new Error(`"${pData.name}" (${item.size}, ${chosenColor}) is marked out of stock.`);
            }
            const available = Math.max(0, vData.physicalStock - vData.reservedStock);
            if (available < qty) {
              throw new Error(
                available === 0
                  ? `"${pData.name}" (${item.size}) just sold out.`
                  : `Only ${available} left for "${pData.name}" (${item.size}). Please reduce quantity.`
              );
            }
            if (!isGuest) {
              anyVariantReserved = true;
              pendingVariantUpdates.push({
                ref: varRef,
                nextReserved: vData.reservedStock + qty,
                logPayload: {
                  productId: item.productId,
                  productCode: prodCode,
                  productName: pData.name.slice(0, 120),
                  variantId,
                  size: item.size.slice(0, 32),
                  color: chosenColor.slice(0, 60),
                  prevPhysical: vData.physicalStock,
                  newPhysical: vData.physicalStock,
                  prevReserved: vData.reservedStock,
                  newReserved: vData.reservedStock + qty,
                  delta: -qty,
                  reason: 'order_placed' satisfies InventoryLogReason,
                  orderId,
                  note: `Reserved for order ${orderData.orderNumber}`,
                  actorUid: orderData.userId,
                  actorRole: 'customer',
                  createdAt: serverTimestamp(),
                },
              });
            }
          }
        }

        if (ownerId === 'partner1' || ownerId === 'partner2') {
          adminSet.add(ownerId);
        }

        authoritativeSubtotal += unitPrice * qty;
        const cleanItem: Record<string, unknown> = {
          productId: item.productId,
          ...(prodCode ? { productCode: prodCode } : {}),
          sku: item.sku,
          name: item.name,
          size: item.size,
          color: chosenColor,
          colorHex: chosenColorHex,
          variantId,
          price: unitPrice,
          quantity: qty,
          imageUrl: item.imageUrl.startsWith('data:')
            ? item.imageUrl.slice(0, 245000)
            : item.imageUrl.slice(0, 1000),
        };
        if (ownerId === 'partner1' || ownerId === 'partner2') {
          cleanItem.uploadedByAdminId = ownerId;
        }
        if (ownerName) cleanItem.uploadedByName = ownerName.trim().slice(0, 80);
        if (ownerPhone) cleanItem.uploadedByPhone = ownerPhone.trim().slice(0, 20);
        sanitizedItems.push(cleanItem);
      }

      let authDiscount = 0;
      if (coupon) {
        const evalItems = sanitizedItems.map((si) => ({
          productId: String(si.productId || ''),
          price: Number(si.price) || 0,
          quantity: Number(si.quantity) || 0,
        }));
        const eligibility = evaluateCouponForItems(evalItems, coupon);
        if (!eligibility.valid) {
          throw new Error(eligibility.reason || `Coupon ${cleanCoupon} cannot be applied to this order.`);
        }
        authDiscount = eligibility.discount;
      }
      const afterDiscount = Math.max(0, authoritativeSubtotal - authDiscount);
      const authShipping = afterDiscount >= freeThreshold ? 0 : fee;
      const authTotal = afterDiscount + authShipping;
      const assignedAdmins = Array.from(adminSet).slice(0, 2);

      // Atomically increment coupon usage count when redeemed
      if (coupon && cleanCoupon && authDiscount > 0) {
        const nextUsed = Math.max(0, Math.round(Number(coupon.usedCount) || 0)) + 1;
        tx.update(doc(db, 'coupons', cleanCoupon), {
          usedCount: nextUsed,
          updatedAt: serverTimestamp(),
        });
      }

      // Apply variant reservations atomically for signed-in users
      if (!isGuest) {
        for (const upd of pendingVariantUpdates) {
          tx.update(upd.ref, {
            reservedStock: upd.nextReserved,
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'inventoryLogs', makeLogId('ord')), upd.logPayload);
        }
      }

      const paymentMethod = isGuest ? 'COD' : orderData.paymentMethod;
      const payload: Record<string, unknown> = {
        orderNumber: orderData.orderNumber.slice(0, 32),
        trackingId,
        userId: isGuest ? 'guest' : orderData.userId,
        ...(isGuest ? { isGuestOrder: true } : {}),
        customerEmail: isGuest
          ? (orderData.customerEmail || '').toLowerCase().slice(0, 160)
          : orderData.customerEmail.toLowerCase().slice(0, 160),
        customerName: orderData.customerName.trim().slice(0, 100),
        phone: orderData.phone.trim().slice(0, 15),
        address: orderData.address.trim().slice(0, 300),
        ...(orderData.houseBuilding ? { houseBuilding: orderData.houseBuilding.trim().slice(0, 160) } : {}),
        ...(orderData.streetLocality ? { streetLocality: orderData.streetLocality.trim().slice(0, 160) } : {}),
        city: orderData.city.trim().slice(0, 80),
        state: orderData.state.trim().slice(0, 80),
        pincode: orderData.pincode.trim().slice(0, 6),
        country: (orderData.country || 'India').trim().slice(0, 60),
        ...(orderData.billingAddress ? { billingAddress: orderData.billingAddress.trim().slice(0, 300) } : {}),
        items: sanitizedItems,
        ...(assignedAdmins.length > 0 ? { assignedAdmins } : {}),
        subtotal: Math.round(authoritativeSubtotal),
        shippingFee: Math.round(authShipping),
        discount: Math.round(authDiscount),
        total: Math.round(authTotal),
        paymentMethod,
        paymentStatus: paymentMethod === 'COD' ? 'cod_pending' : 'pending',
        status: 'placed',
        returnStatus: 'none',
        refundStatus: 'none',
        stockReserved: anyVariantReserved,
        stockDeducted: false,
        ...(orderData.idempotencyKey ? { idempotencyKey: orderData.idempotencyKey.slice(0, 64) } : {}),
        termsAccepted: Boolean(orderData.termsAccepted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (coupon && authDiscount > 0) {
        payload.couponCode = coupon.code;
      }
      if (orderData.paymentRef && !isGuest) {
        payload.paymentRef = orderData.paymentRef.trim().slice(0, 64);
      }

      tx.set(doc(db, 'orders', orderId), payload);

      // Sync minimal non-PII public lookup doc for guest/self order tracking
      if (lookupKey) {
        const itemsSummary = sanitizedItems
          .map((i) => `${String(i.name || '').slice(0, 40)} (${String(i.color || 'Standard')}, ${String(i.size || '')}) x${Number(i.quantity || 1)}`)
          .join(' • ')
          .slice(0, 300);
        tx.set(doc(db, 'orderTracking', lookupKey), {
          orderNumber: orderData.orderNumber.slice(0, 32),
          trackingId,
          status: 'placed',
          paymentMethod,
          total: Math.round(authTotal),
          itemCount: sanitizedItems.reduce((sum, i) => sum + Number(i.quantity || 1), 0),
          itemsSummary,
          city: orderData.city.trim().slice(0, 80),
          state: orderData.state.trim().slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        orderId,
        trackingId,
        assignedAdmins,
        stockReserved: anyVariantReserved,
        subtotal: Math.round(authoritativeSubtotal),
        discount: Math.round(authDiscount),
        shippingFee: Math.round(authShipping),
        total: Math.round(authTotal),
      };
    });

    return txResult;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('stock') ||
        error.message.includes('sold out') ||
        error.message.includes('unavailable') ||
        error.message.includes('Coupon') ||
        error.message.includes('expired') ||
        error.message.includes('usage limit'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCustomerOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function cancelCustomerOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestOrderReturn(orderId: string, reason: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      returnStatus: 'requested' satisfies ReturnStatus,
      returnReason: reason.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderAdmin(
  orderId: string,
  updates: {
    status: OrderStatus;
    courierName?: string;
    trackingId?: string;
    paymentStatus?: PaymentStatus;
    returnStatus?: ReturnStatus;
    refundStatus?: RefundStatus;
  },
  actorUid = 'admin'
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const existingOrder = { id: orderId, ...(orderSnap.data() as Omit<Order, 'id'>) };

      const plan = planOrderInventoryTransition(existingOrder, updates.status);

      if (plan.action !== 'none') {
        for (const item of existingOrder.items || []) {
          const vId = item.variantId || buildVariantId(item.size, item.color || 'Standard');
          const varRef = doc(db, 'products', item.productId, 'variants', vId);
          const prodRef = doc(db, 'products', item.productId);
          const [varSnap, prodSnap] = await Promise.all([tx.get(varRef), tx.get(prodRef)]);
          if (!varSnap.exists()) continue;

          const vData = varSnap.data() as ProductVariant;
          const prevPhys = vData.physicalStock;
          const prevRes = vData.reservedStock;
          const qty = Math.max(0, Math.round(Number(item.quantity) || 0));

          const nextPhys = plan.action === 'deduct_shipped' ? Math.max(0, prevPhys - qty) : prevPhys;
          const nextRes = Math.max(0, prevRes - qty);

          tx.update(varRef, {
            physicalStock: nextPhys,
            reservedStock: nextRes,
            updatedAt: serverTimestamp(),
          });

          if (prodSnap.exists()) {
            const pData = prodSnap.data() as Product;
            const list = Array.isArray(pData.variants) ? [...pData.variants] : [];
            const vIdx = list.findIndex((x) => x.variantId === vId);
            if (vIdx >= 0) {
              list[vIdx] = { ...list[vIdx], physicalStock: nextPhys, reservedStock: nextRes };
              const nextStock = pData.manualOutOfStock || pData.archived
                ? 0
                : list.reduce((s, x) => s + computeVariantAvailable(x), 0);
              const nextResTotal = list.reduce((s, x) => s + x.reservedStock, 0);
              tx.update(prodRef, {
                variants: list,
                stock: nextStock,
                reservedStockTotal: nextResTotal,
                updatedAt: serverTimestamp(),
              });
            }
          }

          tx.set(doc(db, 'inventoryLogs', makeLogId('st')), {
            productId: item.productId,
            productCode: item.productCode || '',
            productName: item.name.slice(0, 120),
            variantId: vId,
            size: item.size.slice(0, 32),
            color: (item.color || 'Standard').slice(0, 60),
            prevPhysical: prevPhys,
            newPhysical: nextPhys,
            prevReserved: prevRes,
            newReserved: nextRes,
            delta: plan.action === 'deduct_shipped' ? -qty : qty,
            reason: (plan.action === 'deduct_shipped' ? 'order_shipped' : 'order_cancelled') satisfies InventoryLogReason,
            orderId,
            note: `Order ${existingOrder.orderNumber} -> ${updates.status}`,
            actorUid,
            actorRole: 'admin',
            createdAt: serverTimestamp(),
          });
        }
      }

      const payload: Record<string, unknown> = {
        status: updates.status,
        stockReserved: plan.nextStockReserved,
        stockDeducted: plan.nextStockDeducted,
        updatedAt: serverTimestamp(),
      };
      if (updates.courierName !== undefined) {
        payload.courierName = updates.courierName.trim().slice(0, 60);
      }
      if (updates.trackingId !== undefined) {
        payload.trackingId = updates.trackingId.trim().slice(0, 64);
      }
      if (updates.paymentStatus !== undefined) {
        payload.paymentStatus = updates.paymentStatus;
      }
      if (updates.returnStatus !== undefined) {
        payload.returnStatus = updates.returnStatus;
      }
      if (updates.refundStatus !== undefined) {
        payload.refundStatus = updates.refundStatus;
      }

      tx.update(orderRef, payload);

      const lookupKey = buildOrderTrackingKey(existingOrder.orderNumber, existingOrder.phone);
      if (lookupKey) {
        const itemsSummary = (existingOrder.items || [])
          .map((i) => `${String(i.name || '').slice(0, 40)} (${String(i.color || 'Standard')}, ${String(i.size || '')}) x${Number(i.quantity || 1)}`)
          .join(' • ')
          .slice(0, 300);
        tx.set(doc(db, 'orderTracking', lookupKey), {
          orderNumber: existingOrder.orderNumber.slice(0, 32),
          trackingId: (updates.trackingId ?? existingOrder.trackingId ?? '').trim().slice(0, 64),
          courierName: (updates.courierName ?? existingOrder.courierName ?? '').trim().slice(0, 60),
          status: updates.status,
          paymentMethod: existingOrder.paymentMethod,
          total: Math.round(existingOrder.total),
          itemCount: (existingOrder.items || []).reduce((sum, i) => sum + Number(i.quantity || 1), 0),
          itemsSummary,
          city: existingOrder.city.slice(0, 80),
          state: existingOrder.state.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupGuestOrderTracking(
  orderNumber: string,
  phone: string
): Promise<OrderTrackingRecord | null> {
  const key = buildOrderTrackingKey(orderNumber, phone);
  if (!key) return null;
  try {
    const snap = await getDoc(doc(db, 'orderTracking', key));
    if (!snap.exists()) return null;
    return snap.data() as OrderTrackingRecord;
  } catch {
    return null;
  }
}

export async function approveReturnRestockAdmin(
  orderId: string,
  actorUid: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const existingOrder = { id: orderId, ...(orderSnap.data() as Omit<Order, 'id'>) };
      if (existingOrder.returnStatus === 'restocked') return;

      for (const item of existingOrder.items || []) {
        const vId = item.variantId || buildVariantId(item.size, item.color || 'Standard');
        const varRef = doc(db, 'products', item.productId, 'variants', vId);
        const prodRef = doc(db, 'products', item.productId);
        const [varSnap, prodSnap] = await Promise.all([tx.get(varRef), tx.get(prodRef)]);
        if (!varSnap.exists()) continue;

        const vData = varSnap.data() as ProductVariant;
        const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
        const nextPhys = vData.physicalStock + qty;

        tx.update(varRef, {
          physicalStock: nextPhys,
          updatedAt: serverTimestamp(),
        });

        if (prodSnap.exists()) {
          const pData = prodSnap.data() as Product;
          const list = Array.isArray(pData.variants) ? [...pData.variants] : [];
          const vIdx = list.findIndex((x) => x.variantId === vId);
          if (vIdx >= 0) {
            list[vIdx] = { ...list[vIdx], physicalStock: nextPhys };
            const nextStock = pData.manualOutOfStock || pData.archived
              ? 0
              : list.reduce((s, x) => s + computeVariantAvailable(x), 0);
            tx.update(prodRef, {
              variants: list,
              stock: nextStock,
              updatedAt: serverTimestamp(),
            });
          }
        }

        tx.set(doc(db, 'inventoryLogs', makeLogId('ret')), {
          productId: item.productId,
          productCode: item.productCode || '',
          productName: item.name.slice(0, 120),
          variantId: vId,
          size: item.size.slice(0, 32),
          color: (item.color || 'Standard').slice(0, 60),
          prevPhysical: vData.physicalStock,
          newPhysical: nextPhys,
          prevReserved: vData.reservedStock,
          newReserved: vData.reservedStock,
          delta: qty,
          reason: 'return_restocked' satisfies InventoryLogReason,
          orderId,
          note: `Return inspected & restocked for ${existingOrder.orderNumber}`,
          actorUid,
          actorRole: 'admin',
          createdAt: serverTimestamp(),
        });
      }

      tx.update(orderRef, {
        status: 'returned',
        returnStatus: 'restocked' satisfies ReturnStatus,
        refundStatus: 'processed' satisfies RefundStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchOrderFinancialsAdmin(): Promise<Record<string, OrderFinancial>> {
  const path = 'orderFinancials';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const map: Record<string, OrderFinancial> = {};
    snap.docs.forEach((d) => {
      map[d.id] = d.data() as OrderFinancial;
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveOrderFinancialAdmin(
  orderId: string,
  costTotal: number,
  netProfit: number,
  internalNote: string,
  supplierFulfilmentStatus?: SupplierFulfilmentStatus
): Promise<void> {
  const path = `orderFinancials/${orderId}`;
  try {
    await setDoc(doc(db, 'orderFinancials', orderId), {
      orderId,
      costTotal: Math.max(0, Math.round(costTotal)),
      netProfit: Math.round(netProfit),
      internalNote: internalNote.trim().slice(0, 400),
      ...(supplierFulfilmentStatus ? { supplierFulfilmentStatus } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Coupons
// -----------------------------------------------------------------------------
export async function lookupCoupon(code: string): Promise<Coupon | null> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,24}$/.test(clean)) return null;
  try {
    const snap = await getDoc(doc(db, 'coupons', clean));
    if (snap.exists()) {
      return snap.data() as Coupon;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchAllCouponsAdmin(): Promise<Coupon[]> {
  const path = 'coupons';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Coupon);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCouponAdmin(
  coupon: Omit<Coupon, 'updatedAt'>
): Promise<void> {
  const cleanCode = coupon.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  const path = `coupons/${cleanCode}`;
  const cleanProductIds = Array.isArray(coupon.productIds)
    ? Array.from(
        new Set(
          coupon.productIds
            .map((id) => String(id || '').trim())
            .filter((id) => /^[a-zA-Z0-9_-]{1,64}$/.test(id))
        )
      ).slice(0, 100)
    : [];
  const cleanExpiry = coupon.expiresAt && isValidIsoDate(coupon.expiresAt) ? coupon.expiresAt : '';
  const cleanMaxUses = Math.max(0, Math.min(1000000, Math.round(Number(coupon.maxUses) || 0)));
  const cleanUsedCount = Math.max(0, Math.min(1000000, Math.round(Number(coupon.usedCount) || 0)));

  try {
    const payload: Record<string, unknown> = {
      code: cleanCode,
      type: coupon.type,
      value: Math.max(1, Math.round(Number(coupon.value))),
      minOrder: Math.max(0, Math.round(Number(coupon.minOrder))),
      active: Boolean(coupon.active),
      productIds: cleanProductIds,
      expiresAt: cleanExpiry,
      maxUses: cleanMaxUses,
      usedCount: cleanUsedCount,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'coupons', cleanCode), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCouponAdmin(code: string): Promise<void> {
  const path = `coupons/${code}`;
  try {
    await deleteDoc(doc(db, 'coupons', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Partner Admin Invites & Members
// -----------------------------------------------------------------------------
export async function fetchAdminsList(): Promise<AdminMember[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPartnerInvites(): Promise<PartnerInvite[]> {
  const path = 'partnerInvites';
  try {
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PartnerInvite, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPartnerInvite(
  email: string,
  label: string,
  invitedByUid: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const inviteId = emailToInviteId(cleanEmail);
  const path = `partnerInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'partnerInvites', inviteId), {
      email: cleanEmail.slice(0, 160),
      label: (label.trim() || 'Partner').slice(0, 80),
      invitedBy: invitedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePartnerInvite(inviteId: string): Promise<void> {
  const path = `partnerInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'partnerInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeAdminMember(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (ts instanceof Date) {
    const t = ts.getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = obj.toMillis();
        if (typeof ms === 'number' && Number.isFinite(ms)) return ms;
      } catch {
        // Fall back to plain seconds/nanoseconds fields below
      }
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const ns = typeof obj.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds) ? obj.nanoseconds : 0;
      return obj.seconds * 1000 + Math.floor(ns / 1e6);
    }
  }
  return 0;
}

export function formatOrderDate(ts: unknown): string {
  const ms = getMillis(ts);
  if (!ms) return 'Just now';
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Just now';
  }
}
