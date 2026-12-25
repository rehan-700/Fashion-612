import {
  ArrowLeft,
  Check,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  Package,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  BRAND_LOGO_URL,
  CATEGORIES,
  CATEGORY_THUMBNAILS,
  DEFAULT_SITE_TEXTS,
  DEFAULT_STORE_CONFIG,
  STARTER_PRODUCTS,
} from './constants';
import {
  AppView,
  CartItem,
  LegalPageId,
  Product,
  ProductCategory,
  StoreCategory,
  StorePublicConfig,
  StoreSiteTexts,
  UserProfile,
} from './types';
import { auth, googleProvider, testConnection } from './firebase';
import {
  checkAndClaimAdmin,
  fetchPublicCategories,
  fetchPublicProducts,
  fetchSiteTexts,
  fetchStorePublicConfig,
  fetchUserProfile,
  fetchWishlistIds,
  toggleWishlistDoc,
} from './services/store';
import { isValidIndianPincode, resolveCategoryNames } from './utils/commerce';
import {
  buildVariantId,
  filterAndSortCatalog,
  getCartItemKey,
  getPrimaryColor,
  getProductColors,
  getVariantAvailableStock,
} from './utils/inventory';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { LoginView } from './components/LoginView';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { AuthOnboardingGate } from './components/AuthOnboardingGate';
import { LegalPageView } from './components/LegalPageView';

const CART_STORAGE_KEY = 'fashion612_cart_v1';
const WISHLIST_STORAGE_KEY = 'fashion612_wishlist_v1';
const DELIVERY_STORAGE_KEY = 'fashion612_delivery_v1';

interface DeliveryLocation {
  city: string;
  pincode: string;
}

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function FashionStoreApp() {
  const [view, setView] = useState<AppView>('store');
  const [legalPage, setLegalPage] = useState<LegalPageId>('about');
  const [accountInitialTab, setAccountInitialTab] = useState<'orders' | 'wishlist' | 'profile'>('orders');
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const [storeConfig, setStoreConfig] = useState<StorePublicConfig>(DEFAULT_STORE_CONFIG);
  const [siteTexts, setSiteTexts] = useState<StoreSiteTexts>(DEFAULT_SITE_TEXTS);
  const [customCategories, setCustomCategories] = useState<StoreCategory[]>([]);
  const [products, setProducts] = useState<Product[]>(STARTER_PRODUCTS);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [activeCategory, setActiveCategory] = useState<ProductCategory | 'All'>('All');
  const [collectionTag, setCollectionTag] = useState<'all' | 'new' | 'sale' | 'bestsellers'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price-asc' | 'price-desc' | 'popular'>('popular');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [filterSize, setFilterSize] = useState('');
  const [filterColor, setFilterColor] = useState('');

  const [delivery, setDelivery] = useState<DeliveryLocation>(() =>
    readStoredJson<DeliveryLocation>(DELIVERY_STORAGE_KEY, { city: '', pincode: '' })
  );
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [draftCity, setDraftCity] = useState('');
  const [draftPin, setDraftPin] = useState('');
  const [deliveryErr, setDeliveryErr] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() =>
    readStoredJson<CartItem[]>(CART_STORAGE_KEY, [])
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [directBuyItem, setDirectBuyItem] = useState<CartItem | null>(null);
  const [cartInitialStep, setCartInitialStep] = useState<'bag' | 'checkout'>('bag');
  const [gateDismissed, setGateDismissed] = useState(false);
  const [gateIntentMessage, setGateIntentMessage] = useState('');
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStoredJson<string[]>(WISHLIST_STORAGE_KEY, [])
  );
  const [bagToast, setBagToast] = useState('');

  const catalogRef = useRef<HTMLElement | null>(null);
  const storyRef = useRef<HTMLElement | null>(null);
  const categoryRailRef = useRef<HTMLElement | null>(null);
  const signInInFlightRef = useRef(false);
  const isModalPushedRef = useRef(false);

  // Android hardware / browser Back button support for modals, drawers & subviews
  useEffect(() => {
    const anyOverlayOpen = Boolean(selectedProduct) || cartOpen || deliveryModalOpen;
    const onSubView = view !== 'store';
    if (anyOverlayOpen || onSubView) {
      if (!isModalPushedRef.current) {
        window.history.pushState({ fashion612Nav: true }, '');
        isModalPushedRef.current = true;
      }
    } else {
      isModalPushedRef.current = false;
    }
  }, [selectedProduct, cartOpen, deliveryModalOpen, view]);

  useEffect(() => {
    const onPopState = () => {
      if (selectedProduct) {
        setSelectedProduct(null);
        isModalPushedRef.current = false;
        return;
      }
      if (cartOpen) {
        setCartOpen(false);
        isModalPushedRef.current = false;
        return;
      }
      if (deliveryModalOpen) {
        setDeliveryModalOpen(false);
        isModalPushedRef.current = false;
        return;
      }
      if (view !== 'store') {
        setView('store');
        isModalPushedRef.current = false;
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectedProduct, cartOpen, deliveryModalOpen, view]);

  const refreshCatalog = useCallback(async () => {
    const live = await fetchPublicProducts();
    if (live.length > 0) {
      setProducts(live);
    } else {
      setProducts(STARTER_PRODUCTS);
    }
  }, []);

  // Boot connection check + public catalog, categories, store config & editable texts
  useEffect(() => {
    testConnection();
    fetchStorePublicConfig().then((cfg) => setStoreConfig(cfg));
    fetchSiteTexts().then((texts) => setSiteTexts(texts));
    fetchPublicCategories().then((cats) => setCustomCategories(cats));
    refreshCatalog();
  }, [refreshCatalog]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        const expectedUid = nextUser.uid;
        setProfileReady(false);
        try {
          // Resolve admin role independently so a profile/wishlist read failure can never clear isAdmin.
          const [adminRes, profRes, wishRes] = await Promise.allSettled([
            checkAndClaimAdmin(nextUser),
            fetchUserProfile(nextUser.uid),
            fetchWishlistIds(nextUser.uid),
          ]);
          if (auth.currentUser?.uid !== expectedUid) return;

          const adminFlag = adminRes.status === 'fulfilled' ? adminRes.value : false;
          setIsAdmin(adminFlag);
          setProfile(profRes.status === 'fulfilled' ? profRes.value : null);
          if (wishRes.status === 'fulfilled' && wishRes.value.length > 0) {
            setWishlistIds((prev) => Array.from(new Set([...prev, ...wishRes.value])));
          }
        } finally {
          if (auth.currentUser?.uid === expectedUid) {
            setProfileReady(true);
          }
        }
      } else {
        setIsAdmin(false);
        setProfile(null);
        setProfileReady(true);
      }
    });
    return unsub;
  }, []);

  // Resume pending direct "Buy Now" once a customer signs in with a completed profile
  useEffect(() => {
    if (!directBuyItem || !authReady || !user || !profileReady || isAdmin || cartOpen) return;
    const isComplete = Boolean(
      (profile?.displayName || '').trim().length >= 2 &&
        (profile?.phone || '').replace(/\D/g, '').length >= 10 &&
        (profile?.address || '').trim().length >= 6 &&
        (profile?.city || '').trim().length >= 2 &&
        /^[1-9][0-9]{5}$/.test((profile?.pincode || '').trim()) &&
        profile?.termsAccepted === true
    );
    if (isComplete) {
      setGateDismissed(true);
      setGateIntentMessage('');
      setCartInitialStep('checkout');
      setCartOpen(true);
    }
  }, [directBuyItem, authReady, user, profileReady, profile, isAdmin, cartOpen]);

  // Persist guest cart, wishlist & delivery PIN locally
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DELIVERY_STORAGE_KEY, JSON.stringify(delivery));
    } catch {
      // ignore
    }
  }, [delivery]);

  const showToast = (msg: string) => {
    setBagToast(msg);
    window.setTimeout(() => setBagToast(''), 2200);
  };

  const classifyAuthError = (err: unknown): { ok: false; cancelled?: boolean; error?: string; code: string } => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const msg = err instanceof Error ? err.message : '';
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isInAppBrowser = /Instagram|FBAN|FBAV|WhatsApp|Line\/|Twitter|Snapchat/i.test(ua);

    if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
      return { ok: false, cancelled: true, code: 'auth/cancelled-popup-request' };
    }
    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      return {
        ok: false,
        code: 'auth/unauthorized-domain',
        error: `Google sign-in is blocked because "${host}" is not authorized in Firebase. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`,
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        code,
        error: 'Google sign-in is currently disabled in Firebase Console. Enable Google under Authentication → Sign-in method.',
      };
    }
    if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
      return {
        ok: false,
        cancelled: true,
        code: 'auth/popup-closed-by-user',
        error: isInAppBrowser
          ? 'In-app browsers (WhatsApp/Instagram) block Google sign-in. Open this link in Chrome or Safari and tap Continue with Google.'
          : 'Sign-in window was closed before finishing. Tap Continue with Google to try again.',
      };
    }
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      msg.includes('popup-blocked')
    ) {
      return {
        ok: false,
        code: code || 'auth/popup-blocked',
        error: isInAppBrowser
          ? 'Please open this website in Chrome or Safari to sign in with Google.'
          : 'Your browser blocked the Google sign-in popup. Allow popups for this site and tap Continue with Google again.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        ok: false,
        code,
        error: 'Network error during sign-in. Check your internet connection and try again.',
      };
    }
    return {
      ok: false,
      code,
      error: isInAppBrowser
        ? 'Please open this link in Chrome or Safari and tap Continue with Google.'
        : code
        ? `Could not complete Google sign-in (${code}). Please try again.`
        : 'Could not complete Google sign-in. Please allow popups for this site and try again.',
    };
  };

  const handleSignInGoogle = async (): Promise<{
    ok: boolean;
    cancelled?: boolean;
    error?: string;
    code?: string;
  }> => {
    if (signInInFlightRef.current) {
      return { ok: false, cancelled: true };
    }
    signInInFlightRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        // Google Sign-In succeeded. Resolve role/profile independently (deduplicated
        // inside checkAndClaimAdmin) so transient Firestore errors can never fail login.
        try {
          const [adminRes, profRes] = await Promise.allSettled([
            checkAndClaimAdmin(result.user),
            fetchUserProfile(result.user.uid),
          ]);
          const adminFlag = adminRes.status === 'fulfilled' ? adminRes.value : false;
          const userProf = profRes.status === 'fulfilled' ? profRes.value : null;
          setIsAdmin(adminFlag);
          setProfile(userProf);
          setProfileReady(true);
          const incomplete =
            !userProf?.phone ||
            !userProf?.address ||
            !userProf?.pincode ||
            !userProf?.termsAccepted;
          if (adminFlag) {
            setGateDismissed(true);
            setGateIntentMessage('');
            setCartOpen(false);
            setDirectBuyItem(null);
            setSelectedProduct(null);
            setView('admin');
          } else if (view === 'login') {
            setAccountInitialTab(incomplete ? 'profile' : 'orders');
            setView('account');
          }
        } catch {
          // onAuthStateChanged listener will continue resolving session state cleanly.
        }
        showToast('Signed in successfully!');
      }
      return { ok: true };
    } catch (err) {
      return classifyAuthError(err);
    } finally {
      signInInFlightRef.current = false;
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setView('store');
  };

  const buildCartItem = (
    product: Product,
    size: string,
    color?: string,
    quantity = 1
  ): CartItem => {
    const chosenColor = (color || getPrimaryColor(product)).trim();
    const safeQty = Math.max(1, Math.min(20, Math.round(quantity)));
    return {
      productId: product.id,
      ...(product.productCode ? { productCode: product.productCode } : {}),
      sku: product.sku,
      name: product.name,
      category: product.category,
      size,
      color: chosenColor,
      variantId: buildVariantId(size, chosenColor),
      price: product.price,
      mrp: product.mrp,
      quantity: safeQty,
      imageUrl: product.imageUrl,
      ...(product.uploadedByAdminId ? { uploadedByAdminId: product.uploadedByAdminId } : {}),
      ...(product.uploadedByName ? { uploadedByName: product.uploadedByName } : {}),
      ...(product.uploadedByPhone ? { uploadedByPhone: product.uploadedByPhone } : {}),
    };
  };

  const handleAddToBag = (
    product: Product,
    size: string,
    color?: string,
    quantity = 1
  ) => {
    const chosenColor = (color || getPrimaryColor(product)).trim();
    const available = getVariantAvailableStock(product, size, chosenColor);
    if (available <= 0) {
      showToast(`${product.name} (${size}) is currently out of stock`);
      return;
    }
    const targetKey = getCartItemKey({ productId: product.id, size, color: chosenColor });
    setCart((prev) => {
      const idx = prev.findIndex((item) => getCartItemKey(item) === targetKey);
      if (idx >= 0) {
        const nextQty = Math.min(available, Math.min(20, prev[idx].quantity + quantity));
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: nextQty } : item
        );
      }
      return [...prev, buildCartItem(product, size, chosenColor, Math.min(quantity, available))];
    });
    showToast(`Added ${product.name} (${size}) to bag`);
  };

  const handleBuyNow = (
    product: Product,
    size: string,
    color?: string,
    quantity = 1
  ) => {
    if (isAdmin) {
      setSelectedProduct(null);
      setGateIntentMessage('');
      setGateDismissed(false);
      return;
    }
    const chosenColor = (color || getPrimaryColor(product)).trim();
    const available = getVariantAvailableStock(product, size, chosenColor);
    if (available <= 0) {
      showToast(`${product.name} (${size}) is currently out of stock`);
      return;
    }
    const item = buildCartItem(product, size, chosenColor, Math.min(quantity, available));
    setSelectedProduct(null);
    setDirectBuyItem(item);
    setCartInitialStep('checkout');
    if (!user) {
      setGateIntentMessage('Sign in to complete your order directly.');
      setGateDismissed(false);
      return;
    }
    setCartOpen(true);
  };

  const handleUpdateQty = (
    productId: string,
    size: string,
    delta: number,
    color?: string
  ) => {
    const prod = products.find((p) => p.id === productId);
    const chosenColor = (color || (prod ? getPrimaryColor(prod) : 'Standard')).trim();
    const targetKey = getCartItemKey({ productId, size, color: chosenColor });
    const maxAllowed = prod ? getVariantAvailableStock(prod, size, chosenColor) : 20;
    setCart((prev) =>
      prev
        .map((item) => {
          if (getCartItemKey(item) !== targetKey) return item;
          const next = delta > 0 ? Math.min(maxAllowed, item.quantity + delta) : item.quantity + delta;
          return { ...item, quantity: next };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string, size: string, color?: string) => {
    const prod = products.find((p) => p.id === productId);
    const chosenColor = (color || (prod ? getPrimaryColor(prod) : 'Standard')).trim();
    const targetKey = getCartItemKey({ productId, size, color: chosenColor });
    setCart((prev) => prev.filter((item) => getCartItemKey(item) !== targetKey));
  };

  const handleToggleWishlist = async (productId: string) => {
    const exists = wishlistIds.includes(productId);
    const next = exists
      ? wishlistIds.filter((id) => id !== productId)
      : [...wishlistIds, productId];
    setWishlistIds(next);
    if (user) {
      try {
        await toggleWishlistDoc(user.uid, productId, !exists);
      } catch {
        // local state kept
      }
    }
  };

  const openAccountTab = (tab: 'orders' | 'wishlist' | 'profile') => {
    setAccountInitialTab(tab);
    if (tab === 'profile' && !user) {
      setView('login');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setView(tab === 'orders' ? 'track' : 'account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToCatalog = (cat?: ProductCategory | 'All') => {
    if (cat) setActiveCategory(cat);
    if (view !== 'store') {
      setView('store');
      window.setTimeout(() => {
        catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToStory = () => {
    if (view !== 'store') {
      setView('store');
      window.setTimeout(() => {
        storyRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      storyRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenDelivery = () => {
    setDraftCity(delivery.city || profile?.city || '');
    setDraftPin(delivery.pincode || profile?.pincode || '');
    setDeliveryErr('');
    setDeliveryModalOpen(true);
  };

  const handleSaveDelivery = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = draftPin.replace(/\D/g, '');
    if (!isValidIndianPincode(cleanPin)) {
      setDeliveryErr('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    setDelivery({ city: draftCity.trim(), pincode: cleanPin });
    setDeliveryModalOpen(false);
    showToast(`Delivery location set to ${draftCity.trim() ? `${draftCity.trim()} - ` : ''}${cleanPin}`);
  };

  const filteredProducts = useMemo(() => {
    const parsedMin = minPrice.trim() ? Number(minPrice) : null;
    const parsedMax = maxPrice.trim() ? Number(maxPrice) : null;
    return filterAndSortCatalog(products, {
      category: activeCategory,
      searchQuery,
      minPrice: parsedMin !== null && Number.isFinite(parsedMin) ? parsedMin : null,
      maxPrice: parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null,
      size: filterSize,
      color: filterColor,
      collectionTag,
      sortBy,
    });
  }, [products, activeCategory, searchQuery, minPrice, maxPrice, filterSize, filterColor, collectionTag, sortBy]);

  const availableFilterSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => (p.sizes || []).forEach((s) => set.add(s)));
    return Array.from(set);
  }, [products]);

  const availableFilterColors = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => getProductColors(p).forEach((c) => {
      if (c && c !== 'Standard') set.add(c);
    }));
    return Array.from(set).sort();
  }, [products]);

  const activeFilterCount = [
    collectionTag !== 'all',
    Boolean(minPrice.trim()),
    Boolean(maxPrice.trim()),
    Boolean(filterSize),
    Boolean(filterColor),
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setActiveCategory('All');
    setCollectionTag('all');
    setSearchQuery('');
    setMinPrice('');
    setMaxPrice('');
    setFilterSize('');
    setFilterColor('');
    setSortBy('popular');
  };

  const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    const others = products.filter((p) => p.id !== selectedProduct.id && p.active && !p.archived);
    const sameCat = others.filter((p) => p.category === selectedProduct.category);
    const diffCat = others.filter((p) => p.category !== selectedProduct.category);
    return [...sameCat, ...diffCat].slice(0, 4);
  }, [products, selectedProduct]);

  const cartCount = cart.reduce((s, item) => s + item.quantity, 0);
  const firstName =
    (profile?.displayName || user?.displayName || '').trim().split(/\s+/)[0] || '';

  const activeCity = delivery.city || profile?.city || '';
  const activePin = delivery.pincode || profile?.pincode || '';
  const deliveryLabel = activePin
    ? `Delivering to ${activeCity ? `${activeCity} - ` : ''}${activePin}`
    : siteTexts.deliveryEmptyLabel;

  const availableCategories = useMemo(
    () =>
      resolveCategoryNames(
        CATEGORIES,
        customCategories,
        products.map((p) => p.category)
      ),
    [customCategories, products]
  );

  const getCategoryThumb = (key: ProductCategory | 'All'): string => {
    if (key === 'All') return CATEGORY_THUMBNAILS.All;
    const customDoc = customCategories.find(
      (c) => c.name.toLowerCase() === key.toLowerCase()
    );
    if (customDoc?.imageUrl) return customDoc.imageUrl;
    if (CATEGORY_THUMBNAILS[key]) return CATEGORY_THUMBNAILS[key];
    const prodMatch = products.find(
      (p) => (p.category || '').toLowerCase() === key.toLowerCase() && p.imageUrl
    );
    return prodMatch?.imageUrl || BRAND_LOGO_URL;
  };

  const categoryCards: Array<{ key: ProductCategory | 'All'; label: string }> = [
    { key: 'All', label: siteTexts.allCategoryLabel || 'For You' },
    ...availableCategories.map((c) => ({ key: c, label: c })),
  ];

  if (view === 'admin' && user && isAdmin) {
    return (
      <AdminView
        user={user}
        storeConfig={storeConfig}
        siteTexts={siteTexts}
        onStoreConfigChanged={setStoreConfig}
        onSiteTextsChanged={setSiteTexts}
        onCategoriesChanged={setCustomCategories}
        onCatalogChanged={refreshCatalog}
        onBackToStore={() => setView('store')}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111111] pb-16 md:pb-0">
      <Header
        activeView={view}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        userFirstName={firstName || undefined}
        greetingPrefix={siteTexts.greetingPrefix}
        searchPlaceholder={siteTexts.searchPlaceholder}
        searchQuery={searchQuery}
        deliveryLabel={deliveryLabel}
        announcement={storeConfig.announcement}
        onNavigate={(next) => {
          if (next === 'admin' && !isAdmin) {
            setView(user ? 'account' : 'login');
            return;
          }
          if (next === 'account') {
            openAccountTab('orders');
            return;
          }
          if (next === 'track') {
            openAccountTab('orders');
            return;
          }
          setView(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenCart={() => {
          setDirectBuyItem(null);
          setCartInitialStep('bag');
          setCartOpen(true);
        }}
        onOpenWishlist={() => openAccountTab('wishlist')}
        onOpenDelivery={handleOpenDelivery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (view !== 'store') setView('store');
        }}
        onJumpToCatalog={() => scrollToCatalog()}
        onJumpToStory={scrollToStory}
      />

      {/* Subtle Add-to-Bag Feedback */}
      {bagToast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 bg-black text-white px-5 py-2.5 text-xs font-medium shadow-xl flex items-center gap-3 whitespace-nowrap max-w-[92vw]"
        >
          <span className="truncate">{bagToast}</span>
          <button
            type="button"
            onClick={() => {
              setBagToast('');
              setCartOpen(true);
            }}
            className="text-[#DFBE6F] underline cursor-pointer shrink-0"
          >
            View Bag
          </button>
        </div>
      )}

      <main className="flex-1">
        {view === 'login' && (
          <LoginView
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            userEmail={user?.email || undefined}
            siteTexts={siteTexts}
            onSignInGoogle={handleSignInGoogle}
            onSignOut={handleSignOut}
            onOpenAdmin={() => setView('admin')}
            onBack={() => setView('store')}
            onGoAccount={() => openAccountTab('profile')}
          />
        )}

        {view === 'legal' && (
          <LegalPageView
            page={legalPage}
            storeConfig={storeConfig}
            siteTexts={siteTexts}
            onSelectPage={(next) => {
              setLegalPage(next);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setView('store');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {(view === 'account' || view === 'track') && (
          !authReady ? (
            <section className="max-w-4xl mx-auto px-4 py-14 text-center text-sm text-[#5C564E]">
              Loading your Fashion 612 account...
            </section>
          ) : user ? (
            <AccountView
              user={user}
              profile={profile}
              isAdmin={isAdmin}
              products={products}
              wishlistIds={wishlistIds}
              storeConfig={storeConfig}
              siteTexts={siteTexts}
              initialTab={accountInitialTab}
              ordersRefreshKey={ordersRefreshKey}
              needsOnboarding={
                !profile?.phone || !profile?.address || !profile?.pincode || !profile?.termsAccepted
              }
              onTabChange={(nextTab) => {
                setAccountInitialTab(nextTab);
                setView(nextTab === 'orders' ? 'track' : 'account');
              }}
              onBack={() => setView('store')}
              onSignOut={handleSignOut}
              onOpenAdmin={() => setView('admin')}
              onSelectProduct={setSelectedProduct}
              onToggleWishlist={handleToggleWishlist}
              onQuickAdd={(p) =>
                handleAddToBag(p, p.sizes[0] || 'Free Size', getPrimaryColor(p))
              }
              onProfileSaved={setProfile}
            />
          ) : accountInitialTab === 'wishlist' ? (
            <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
              <button
                type="button"
                onClick={() => setView('store')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564E] hover:text-[#111111] mb-4 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Collection</span>
              </button>
              <div className="flex items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA] mb-6">
                <div>
                  <p className="text-xs text-[#5C564E] mb-1">Saved Pieces</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
                    My Wishlist ({products.filter((p) => wishlistIds.includes(p.id)).length})
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setView('login')}
                  className="px-4 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                >
                  Sign In to Sync
                </button>
              </div>
              {products.filter((p) => wishlistIds.includes(p.id)).length === 0 ? (
                <div className="bg-white border border-[#E6E2DA] p-10 text-center space-y-3">
                  <Heart className="w-8 h-8 text-[#C9A24B] mx-auto" />
                  <h2 className="font-display text-2xl text-[#111111]">
                    No saved pieces yet
                  </h2>
                  <p className="text-sm text-[#5C564E]">
                    Tap the heart icon on any style to save it here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('store')}
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                  >
                    Explore Collection
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
                  {products
                    .filter((p) => wishlistIds.includes(p.id))
                    .map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        offerBadgeText={siteTexts.offerBadgeText}
                        isWishlisted
                        onSelect={setSelectedProduct}
                        onToggleWishlist={handleToggleWishlist}
                        onQuickAdd={(item) =>
                          handleAddToBag(item, item.sizes[0] || 'Free Size', getPrimaryColor(item))
                        }
                      />
                    ))}
                </div>
              )}
            </section>
          ) : (
            <section className="max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
              <button
                type="button"
                onClick={() => setView('store')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564E] hover:text-[#111111] mb-4 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Collection</span>
              </button>
              <div className="bg-white border border-[#E6E2DA] p-7 sm:p-9 text-center space-y-4">
                <Package className="w-10 h-10 text-[#C9A24B] mx-auto" />
                <h1 className="font-display text-3xl font-semibold text-[#111111]">
                  My Orders &amp; Tracking
                </h1>
                <p className="text-sm text-[#5C564E] leading-relaxed">
                  Sign in with your Google account to view all your placed orders, live status updates, and courier tracking details.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setView('login')}
                    className="w-full sm:w-auto px-6 py-3 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                  >
                    Sign In to View Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('store')}
                    className="w-full sm:w-auto px-6 py-3 border border-[#E6E2DA] text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                  >
                    Shop Collection
                  </button>
                </div>
              </div>
            </section>
          )
        )}

        {view === 'store' && (
          <>
            {/* Horizontal Quick-Category Thumbnail Rail (screenshot-inspired mobile-first layout) */}
            <section
              ref={categoryRailRef}
              aria-label="Browse by category"
              className="bg-white border-b border-[#E6E2DA]"
            >
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-5">
                <div
                  role="tablist"
                  aria-label="Filter collection by category"
                  className="flex items-start gap-3 sm:gap-4 overflow-x-auto pb-1.5 -mx-3 px-3 sm:mx-0 sm:px-0"
                >
                  {categoryCards.map(({ key, label }) => {
                    const active = activeCategory === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveCategory(key)}
                        className="relative flex flex-col items-center shrink-0 w-[76px] sm:w-[96px] group cursor-pointer focus-visible:outline-none"
                      >
                        <div
                          className={`relative w-[68px] h-[68px] sm:w-[86px] sm:h-[86px] rounded-xl overflow-hidden bg-[#F3F1EC] border-2 transition-all ${
                            active
                              ? 'border-[#C9A24B] shadow-sm'
                              : 'border-transparent group-hover:border-[#DCD6CC]'
                          }`}
                        >
                          <img
                            src={getCategoryThumb(key)}
                            alt={label}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full ${
                              getCategoryThumb(key) === BRAND_LOGO_URL
                                ? 'bg-black object-contain p-1.5'
                                : 'object-cover object-top'
                            }`}
                          />
                        </div>
                        {active && (
                          <span className="absolute top-[57px] sm:top-[75px] w-4 h-4 rounded-full bg-black border border-[#C9A24B] text-[#DFBE6F] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                          </span>
                        )}
                        <span
                          className={`mt-2.5 text-[11px] sm:text-xs leading-tight text-center line-clamp-2 ${
                            active ? 'font-semibold text-[#111111]' : 'font-medium text-[#5C564E]'
                          }`}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Dense Product Feed (2-col mobile / 3-col tablet / 4-col desktop) */}
            <section
              ref={catalogRef}
              id="collection"
              className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 py-5 sm:py-8"
            >
              <div className="flex flex-col gap-3 mb-4 px-0.5 sm:px-0">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#5C564E]">
                      {siteTexts.collectionEyebrow} · {filteredProducts.length} styles
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
                      {activeCategory === 'All' ? siteTexts.collectionHeading : activeCategory}
                    </h1>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setFiltersOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded cursor-pointer transition-colors ${
                        filtersOpen || activeFilterCount > 0
                          ? 'bg-black text-white border-black'
                          : 'bg-white text-[#111111] border-[#DCD6CC] hover:border-[#111111]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
                    </button>
                    <label htmlFor="sort-select" className="hidden sm:inline text-xs text-[#5C564E]">
                      Sort
                    </label>
                    <select
                      id="sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="bg-white border border-[#DCD6CC] px-2.5 py-1.5 text-xs font-medium text-[#111111] rounded focus:outline-none focus:border-[#111111]"
                    >
                      <option value="popular">Popular</option>
                      <option value="newest">Newest</option>
                      <option value="featured">Featured</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                  </div>
                </div>

                {/* Collection Tag Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Styles' },
                      { id: 'new', label: 'New Arrivals' },
                      { id: 'sale', label: 'Sale' },
                      { id: 'bestsellers', label: 'Best Sellers' },
                    ] as const
                  ).map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => setCollectionTag(tag.id)}
                      className={`px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                        collectionTag === tag.id
                          ? 'bg-[#C9A24B] text-black border-[#C9A24B] font-semibold'
                          : 'bg-white text-[#5C564E] border-[#E6E2DA] hover:border-[#111111] hover:text-[#111111]'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                  {(activeFilterCount > 0 || activeCategory !== 'All' || searchQuery.trim()) && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-xs font-medium text-[#9E2A2B] hover:underline ml-1 cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>

                {/* Collapsible Multi-Facet Filters Bar */}
                {filtersOpen && (
                  <div className="bg-white border border-[#E6E2DA] p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs items-end">
                    <div>
                      <label htmlFor="flt-min" className="block font-medium text-[#111111] mb-1">
                        Min Price (₹)
                      </label>
                      <input
                        id="flt-min"
                        type="number"
                        min={0}
                        placeholder="0"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-2.5 py-2 tabular-nums focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                    <div>
                      <label htmlFor="flt-max" className="block font-medium text-[#111111] mb-1">
                        Max Price (₹)
                      </label>
                      <input
                        id="flt-max"
                        type="number"
                        min={0}
                        placeholder="10000"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-2.5 py-2 tabular-nums focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                    <div>
                      <label htmlFor="flt-size" className="block font-medium text-[#111111] mb-1">
                        Size
                      </label>
                      <select
                        id="flt-size"
                        value={filterSize}
                        onChange={(e) => setFilterSize(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-2.5 py-2 focus:outline-none focus:border-[#111111]"
                      >
                        <option value="">All Sizes</option>
                        {availableFilterSizes.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="flt-color" className="block font-medium text-[#111111] mb-1">
                        Colour
                      </label>
                      <select
                        id="flt-color"
                        value={filterColor}
                        onChange={(e) => setFilterColor(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-2.5 py-2 focus:outline-none focus:border-[#111111]"
                      >
                        <option value="">All Colours</option>
                        {availableFilterColors.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="col-span-2 sm:col-span-1 py-2 border border-[#111111] text-xs font-semibold text-[#111111] hover:bg-black hover:text-white transition-colors cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                )}
              </div>

              {filteredProducts.length === 0 ? (
                <div className="py-14 px-4 text-center bg-white border border-[#E6E2DA]">
                  <h2 className="font-display text-2xl text-[#111111] mb-1">
                    No matching pieces found
                  </h2>
                  <p className="text-sm text-[#5C564E] mb-5">
                    Try adjusting or clearing your search and filters.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                  >
                    View All Pieces
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      offerBadgeText={siteTexts.offerBadgeText}
                      isWishlisted={wishlistIds.includes(product.id)}
                      onSelect={setSelectedProduct}
                      onToggleWishlist={handleToggleWishlist}
                      onQuickAdd={(p) =>
                        handleAddToBag(p, p.sizes[0] || 'Free Size', getPrimaryColor(p))
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Brand Story & Trust Promise */}
            <section
              ref={storyRef}
              id="story"
              className="bg-[#F3F1EC] border-t border-[#E6E2DA] mt-6"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-5">
                    <p className="text-xs tracking-[0.2em] uppercase text-[#A68232] mb-2">
                      {siteTexts.storyEyebrow}
                    </p>
                    <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[#111111] leading-tight text-balance">
                      {siteTexts.storyHeading}
                    </h2>
                  </div>

                  <div className="lg:col-span-7 space-y-6">
                    <p className="text-sm text-[#5C564E] leading-relaxed max-w-2xl">
                      {siteTexts.storyBody}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-5 border-t border-[#E6E2DA]">
                      <div>
                        <Truck className="w-5 h-5 text-[#A68232] mb-2" />
                        <h3 className="text-sm font-semibold text-[#111111] mb-1">
                          {siteTexts.trustOneTitle}
                        </h3>
                        <p className="text-xs text-[#5C564E] leading-relaxed">
                          {siteTexts.trustOneBody}
                        </p>
                      </div>
                      <div>
                        <ShieldCheck className="w-5 h-5 text-[#A68232] mb-2" />
                        <h3 className="text-sm font-semibold text-[#111111] mb-1">
                          {siteTexts.trustTwoTitle}
                        </h3>
                        <p className="text-xs text-[#5C564E] leading-relaxed">
                          {siteTexts.trustTwoBody}
                        </p>
                      </div>
                      <div>
                        <RotateCcw className="w-5 h-5 text-[#A68232] mb-2" />
                        <h3 className="text-sm font-semibold text-[#111111] mb-1">
                          {siteTexts.trustThreeTitle}
                        </h3>
                        <p className="text-xs text-[#5C564E] leading-relaxed">
                          {siteTexts.trustThreeBody}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer
        config={storeConfig}
        siteTexts={siteTexts}
        categories={availableCategories}
        onNavigate={(next) => {
          if (next === 'account' || next === 'track') {
            openAccountTab('orders');
            return;
          }
          setView(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectCategory={(cat) => scrollToCatalog(cat)}
        onOpenLegal={(page) => {
          setLegalPage(page);
          setView('legal');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Slim Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6E2DA] grid grid-cols-5 h-[58px]"
      >
        <button
          type="button"
          onClick={() => {
            setView('store');
            setActiveCategory('All');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            view === 'store' && activeCategory === 'All'
              ? 'text-[#A68232]'
              : 'text-[#5C564E]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setView('store');
            window.setTimeout(() => {
              categoryRailRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 40);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            view === 'store' && activeCategory !== 'All'
              ? 'text-[#A68232]'
              : 'text-[#5C564E]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>Categories</span>
        </button>

        <button
          type="button"
          onClick={() => openAccountTab('wishlist')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            view === 'account' && accountInitialTab === 'wishlist'
              ? 'text-[#A68232]'
              : 'text-[#5C564E]'
          }`}
        >
          <Heart className="w-5 h-5" />
          <span>Wishlist</span>
        </button>

        <button
          type="button"
          onClick={() => openAccountTab('orders')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            (view === 'account' || view === 'track') && accountInitialTab === 'orders'
              ? 'text-[#A68232]'
              : 'text-[#5C564E]'
          }`}
        >
          <Package className="w-5 h-5" />
          <span>My Orders</span>
        </button>

        <button
          type="button"
          onClick={() => openAccountTab('profile')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            view === 'login' || (view === 'account' && accountInitialTab === 'profile')
              ? 'text-[#A68232]'
              : 'text-[#5C564E]'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>Profile</span>
        </button>
      </nav>

      {/* Delivery Location Modal */}
      {deliveryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Set delivery PIN code"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeliveryModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveDelivery}
            className="w-full max-w-sm bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#A68232]" />
                <h2 className="font-display text-2xl text-[#111111]">Delivery Location</h2>
              </div>
              <button
                type="button"
                onClick={() => setDeliveryModalOpen(false)}
                className="p-1 text-[#5C564E] hover:text-[#111111] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5C564E]">
              Enter your city and 6-digit Indian PIN code for delivery availability updates.
            </p>
            <div>
              <label htmlFor="dl-city" className="block text-xs font-medium mb-1">
                City
              </label>
              <input
                id="dl-city"
                value={draftCity}
                onChange={(e) => setDraftCity(e.target.value)}
                placeholder="e.g., Thane"
                className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label htmlFor="dl-pin" className="block text-xs font-medium mb-1">
                PIN Code *
              </label>
              <input
                id="dl-pin"
                required
                inputMode="numeric"
                maxLength={6}
                value={draftPin}
                onChange={(e) => setDraftPin(e.target.value.replace(/\D/g, ''))}
                placeholder="400612"
                className="w-full border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
              />
            </div>
            {deliveryErr && <p className="text-xs text-[#9E2A2B]">{deliveryErr}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
            >
              Save Location
            </button>
          </form>
        </div>
      )}

      <ProductDetailModal
        product={selectedProduct}
        relatedProducts={relatedProducts}
        storeConfig={storeConfig}
        user={user}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onSelectRelated={setSelectedProduct}
        onAddToBag={handleAddToBag}
        onBuyNow={handleBuyNow}
        onToggleWishlist={handleToggleWishlist}
        onRequireLogin={() => {
          setSelectedProduct(null);
          setGateIntentMessage('Sign in to post a customer review.');
          setGateDismissed(false);
        }}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        products={products}
        directItem={directBuyItem}
        initialStep={cartInitialStep}
        storeConfig={storeConfig}
        siteTexts={siteTexts}
        user={user}
        isAdmin={isAdmin}
        profile={profile}
        onClose={() => {
          setCartOpen(false);
          setDirectBuyItem(null);
          setCartInitialStep('bag');
        }}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOpenAdmin={() => {
          setCartOpen(false);
          setDirectBuyItem(null);
          setView('admin');
        }}
        onSignOut={handleSignOut}
        onSignInGoogle={handleSignInGoogle}
        onProfileSaved={setProfile}
        onOrderPlaced={() => {
          setOrdersRefreshKey((n) => n + 1);
          showToast('Order placed! View status in My Orders.');
        }}
        onViewOrders={() => {
          setDirectBuyItem(null);
          setCartInitialStep('bag');
          openAccountTab('orders');
        }}
      />

      <AuthOnboardingGate
        open={!gateDismissed}
        authReady={authReady}
        user={user}
        isAdmin={isAdmin}
        profile={profile}
        profileReady={profileReady}
        siteTexts={siteTexts}
        intentMessage={gateIntentMessage}
        onDismiss={() => {
          setGateDismissed(true);
          setGateIntentMessage('');
          setDirectBuyItem(null);
        }}
        onOpenAdmin={() => {
          setGateDismissed(true);
          setGateIntentMessage('');
          setView('admin');
        }}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onCompleted={(updated) => {
          setProfile(updated);
          setProfileReady(true);
          setGateDismissed(true);
          setGateIntentMessage('');
          showToast('Welcome to Fashion 612!');
          if (directBuyItem) {
            setCartInitialStep('checkout');
            setCartOpen(true);
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FashionStoreApp />
    </ErrorBoundary>
  );
}
