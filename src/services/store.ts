import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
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
  Order,
  OrderFinancial,
  OrderStatus,
  PartnerInvite,
  PartnerSettings,
  Product,
  ProductCost,
  Review,
  StoreCategory,
  StorePublicConfig,
  StoreSiteTexts,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  emailToInviteId,
  generateTrackingCode,
  isSafeImageUrl,
  isValidTrackingCode,
  normalizeCategoryName,
  slugifyCategoryId,
} from '../utils/commerce';

// -----------------------------------------------------------------------------
// Auth & Admin Role Resolution
// -----------------------------------------------------------------------------
export async function checkAndClaimAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified || !user.email) return false;
  const emailLower = user.email.trim().toLowerCase();

  if (emailLower === PRIMARY_ADMIN_EMAIL) {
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
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${user.uid}`);
    }
  }

  try {
    const adminRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminRef);
    if (snap.exists()) return true;

    const inviteId = emailToInviteId(emailLower);
    const inviteRef = doc(db, 'partnerInvites', inviteId);
    const inviteSnap = await getDoc(inviteRef);
    if (inviteSnap.exists()) {
      const inviteData = inviteSnap.data() as Omit<PartnerInvite, 'id'>;
      await setDoc(adminRef, {
        uid: user.uid,
        email: emailLower,
        label: inviteData.label || 'Partner 2',
        inviteId,
        createdAt: serverTimestamp(),
      });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function fetchStorePublicConfig(): Promise<StorePublicConfig> {
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'public'));
    if (snap.exists()) {
      return { ...DEFAULT_STORE_CONFIG, ...(snap.data() as Partial<StorePublicConfig>) };
    }
    return DEFAULT_STORE_CONFIG;
  } catch {
    return DEFAULT_STORE_CONFIG;
  }
}

export async function saveStorePublicConfig(
  config: Omit<StorePublicConfig, 'updatedAt'>
): Promise<void> {
  const path = 'storeConfig/public';
  try {
    await setDoc(doc(db, 'storeConfig', 'public'), {
      whatsappNumber: (config.whatsappNumber || '').trim().slice(0, 20),
      partnerOneName: (config.partnerOneName || '').trim().slice(0, 80),
      partnerOnePhone: (config.partnerOnePhone || '').trim().slice(0, 20),
      partnerTwoName: (config.partnerTwoName || '').trim().slice(0, 80),
      partnerTwoPhone: (config.partnerTwoPhone || '').trim().slice(0, 20),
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
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSiteTexts(): Promise<StoreSiteTexts> {
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'texts'));
    if (snap.exists()) {
      return { ...DEFAULT_SITE_TEXTS, ...(snap.data() as Partial<StoreSiteTexts>) };
    }
    return DEFAULT_SITE_TEXTS;
  } catch {
    return DEFAULT_SITE_TEXTS;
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
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPartnerSettings(): Promise<PartnerSettings> {
  const path = 'storeConfig/partners';
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'partners'));
    if (snap.exists()) {
      return snap.data() as PartnerSettings;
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
      partnerOnePhone: (settings.partnerOnePhone || '').trim().slice(0, 20),
      partnerOneSplit: splitOne,
      partnerTwoName: settings.partnerTwoName.slice(0, 80),
      partnerTwoEmail: settings.partnerTwoEmail.trim().toLowerCase().slice(0, 160),
      partnerTwoPhone: (settings.partnerTwoPhone || '').trim().slice(0, 20),
      partnerTwoSplit: splitTwo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Storefront Categories (Public Read, Admin Write)
// -----------------------------------------------------------------------------
export async function fetchPublicCategories(): Promise<StoreCategory[]> {
  try {
    const q = query(collection(db, 'categories'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StoreCategory, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100) || a.name.localeCompare(b.name));
  } catch {
    return [];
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
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Catalog Products (Public) & Product Costs (Admin-Only)
// -----------------------------------------------------------------------------
export async function fetchPublicProducts(): Promise<Product[]> {
  try {
    const q = query(
      collection(db, 'products'),
      where('active', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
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

export async function saveProductAdmin(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  costPrice: number,
  internalNotes: string,
  isNew: boolean
): Promise<void> {
  const path = `products/${product.id}`;
  const cleanMrp = Math.max(product.price, product.mrp);
  const rawGallery = Array.isArray(product.imageUrls) && product.imageUrls.length > 0
    ? product.imageUrls
    : [product.imageUrl];
  const validGallery = rawGallery
    .map((u) => (u || '').trim())
    .filter((u) => isSafeImageUrl(u))
    .slice(0, 7);
  if (validGallery.length < 1) {
    throw new Error('Please upload at least 1 valid JPG, PNG, or WebP product photo.');
  }
  const safeImg = validGallery[0];
  const uploadedByAdminId =
    product.uploadedByAdminId === 'partner2' ? 'partner2' : 'partner1';
  const basePayload: Record<string, unknown> = {
    id: product.id,
    sku: product.sku.trim().slice(0, 32),
    name: product.name.trim().slice(0, 120),
    category: product.category,
    description: product.description.trim().slice(0, 1500),
    fabric: (product.fabric || '').trim().slice(0, 120),
    care: (product.care || '').trim().slice(0, 200),
    color: (product.color || '').trim().slice(0, 60),
    badge: (product.badge || '').trim().slice(0, 32),
    price: Math.max(1, Math.round(Number(product.price))),
    mrp: Math.max(1, Math.round(Number(cleanMrp))),
    stock: Math.max(0, Math.round(Number(product.stock))),
    sizes: product.sizes.length > 0 ? product.sizes.slice(0, 10) : ['Free Size'],
    imageUrl: safeImg,
    imageUrls: validGallery,
    uploadedByAdminId,
    uploadedByName: (product.uploadedByName || (uploadedByAdminId === 'partner2' ? 'Partner 2' : 'Partner 1')).trim().slice(0, 80),
    uploadedByPhone: (product.uploadedByPhone || '').trim().slice(0, 20),
    featured: Boolean(product.featured),
    active: Boolean(product.active),
    ratingAvg: Number(product.ratingAvg ?? 0),
    ratingCount: Number(product.ratingCount ?? 0),
    updatedAt: serverTimestamp(),
  };

  try {
    const prodRef = doc(db, 'products', product.id);
    if (isNew) {
      await setDoc(prodRef, { ...basePayload, createdAt: serverTimestamp() });
    } else {
      const existingSnap = await getDoc(prodRef);
      if (existingSnap.exists()) {
        await updateDoc(prodRef, basePayload);
      } else {
        await setDoc(prodRef, { ...basePayload, createdAt: serverTimestamp() });
      }
    }

    await setDoc(doc(db, 'productCosts', product.id), {
      productId: product.id,
      costPrice: Math.max(0, Math.round(Number(costPrice) || 0)),
      internalNotes: internalNotes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'productCosts', productId));
    await batch.commit();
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

    batch.set(doc(db, 'storeConfig', 'public'), {
      ...DEFAULT_STORE_CONFIG,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'storeConfig', 'texts'), {
      ...DEFAULT_SITE_TEXTS,
      updatedAt: serverTimestamp(),
    });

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
): Promise<{ orderId: string; trackingId: string; assignedAdmins: string[] }> {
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

  const sanitizedItems = orderData.items.slice(0, 30).map((item) => {
    const clean: Record<string, unknown> = {
      productId: item.productId,
      sku: item.sku,
      name: item.name,
      size: item.size,
      price: Math.round(item.price),
      quantity: Math.round(item.quantity),
      imageUrl: item.imageUrl.startsWith('data:') ? item.imageUrl.slice(0, 245000) : item.imageUrl.slice(0, 1000),
    };
    if (item.uploadedByAdminId === 'partner1' || item.uploadedByAdminId === 'partner2') {
      clean.uploadedByAdminId = item.uploadedByAdminId;
    }
    if (item.uploadedByName) {
      clean.uploadedByName = item.uploadedByName.trim().slice(0, 80);
    }
    if (item.uploadedByPhone) {
      clean.uploadedByPhone = item.uploadedByPhone.trim().slice(0, 20);
    }
    return clean;
  });

  const adminSet = new Set<string>();
  for (const item of orderData.items) {
    if (item.uploadedByAdminId === 'partner1' || item.uploadedByAdminId === 'partner2') {
      adminSet.add(item.uploadedByAdminId);
    }
  }
  const assignedAdmins = Array.from(adminSet).slice(0, 2);

  try {
    const payload: Record<string, unknown> = {
      orderNumber: orderData.orderNumber.slice(0, 32),
      trackingId,
      userId: orderData.userId,
      customerEmail: orderData.customerEmail.toLowerCase().slice(0, 160),
      customerName: orderData.customerName.trim().slice(0, 100),
      phone: orderData.phone.trim().slice(0, 15),
      address: orderData.address.trim().slice(0, 300),
      city: orderData.city.trim().slice(0, 80),
      state: orderData.state.trim().slice(0, 80),
      pincode: orderData.pincode.trim().slice(0, 6),
      items: sanitizedItems,
      ...(assignedAdmins.length > 0 ? { assignedAdmins } : {}),
      subtotal: Math.round(orderData.subtotal),
      shippingFee: Math.round(orderData.shippingFee),
      discount: Math.round(orderData.discount),
      total: Math.round(orderData.total),
      paymentMethod: orderData.paymentMethod,
      status: 'placed',
      termsAccepted: Boolean(orderData.termsAccepted),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (orderData.couponCode) {
      payload.couponCode = orderData.couponCode.trim().toUpperCase().slice(0, 24);
    }
    if (orderData.paymentRef) {
      payload.paymentRef = orderData.paymentRef.trim().slice(0, 64);
    }
    await setDoc(doc(db, 'orders', orderId), payload);
    return { orderId, trackingId, assignedAdmins };
  } catch (error) {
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
  }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const payload: Record<string, unknown> = {
      status: updates.status,
      updatedAt: serverTimestamp(),
    };
    if (updates.courierName !== undefined) {
      payload.courierName = updates.courierName.trim().slice(0, 60);
    }
    if (updates.trackingId !== undefined) {
      payload.trackingId = updates.trackingId.trim().slice(0, 64);
    }
    await updateDoc(doc(db, 'orders', orderId), payload);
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
  internalNote: string
): Promise<void> {
  const path = `orderFinancials/${orderId}`;
  try {
    await setDoc(doc(db, 'orderFinancials', orderId), {
      orderId,
      costTotal: Math.max(0, Math.round(costTotal)),
      netProfit: Math.round(netProfit),
      internalNote: internalNote.trim().slice(0, 400),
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
  try {
    await setDoc(doc(db, 'coupons', cleanCode), {
      code: cleanCode,
      type: coupon.type,
      value: Math.max(1, Math.round(Number(coupon.value))),
      minOrder: Math.max(0, Math.round(Number(coupon.minOrder))),
      active: Boolean(coupon.active),
      updatedAt: serverTimestamp(),
    });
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
