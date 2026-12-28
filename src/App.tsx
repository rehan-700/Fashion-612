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
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  BRAND_LOGO_URL,
  CATEGORIES,
  CATEGORY_THUMBNAILS,
  DEFAULT_SITE_TEXTS,
  DEFAULT_STORE_CONFIG,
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
import { auth, googleProvider } from './firebase';
import {
  checkAndClaimAdmin,
  fetchPublicCategories,
  fetchPublicProducts,
  fetchSiteTexts,
  fetchStorePublicConfig,
  fetchUserProfile,
  fetchWishlistIds,
  isFirestoreQuotaError,
  readCachedPublicSnapshot,
  toggleWishlistDoc,
} from './services/store';
import {
  buildWhatsAppDirectUrl,
  isValidIndianPincode,
  mapAuthErrorMessage,
  normalizeInstagramUrl,
  resolveCategoryNames,
} from './utils/commerce';
import { getMaintenanceStatus } from './utils/maintenance';
import {
  buildVariantId,
  filterAndSortCatalog,
  getCartItemKey,
  getColorOptionByName,
  getColorThumbnail,
  getEffectiveColorPrice,
  getPrimaryColor,
  getProductColors,
  getVariantAvailableStock,
  suggestColorHex,
} from './utils/inventory';
import {
  buildCategoryPath,
  buildLegalPath,
  buildProductPath,
  getProductSlug,
  matchCategoryBySlug,
  matchProductBySlug,
  parseRoute,
  RouteMatch,
} from './utils/router';
import {
  applySeoMeta,
  buildCategorySeo,
  buildHomeJsonLd,
  buildLegalSeo,
  buildProductSeo,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_TITLE,
} from './utils/seo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { AuthActionResult, LoginView } from './components/LoginView';
import { AuthOnboardingGate } from './components/AuthOnboardingGate';

// Lazy-load secondary/heavy views so shoppers never download the Admin panel or XLSX bundle on initial load
const AccountView = lazy(() =>
  import('./components/AccountView').then((m) => ({ default: m.AccountView }))
);
const GuestTrackOrderView = lazy(() =>
  import('./components/GuestTrackOrderView').then((m) => ({ default: m.GuestTrackOrderView }))
);
const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);
const LegalPageView = lazy(() =>
  import('./components/LegalPageView').then((m) => ({ default: m.LegalPageView }))
);

function RouteLoadingFallback({ label = 'Loading...' }: { label?: string }) {
  return (
    <section className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-[#5C564E]">
      {label}
    </section>
  );
}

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
  const [route, setRoute] = useState<RouteMatch>(() =>
    typeof window !== 'undefined' ? parseRoute(window.location.pathname) : { view: 'home' }
  );
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const [cachedBoot] = useState(() => readCachedPublicSnapshot());
  const [storeConfig, setStoreConfig] = useState<StorePublicConfig>(
    () => cachedBoot.config ?? DEFAULT_STORE_CONFIG
  );
  const [siteTexts, setSiteTexts] = useState<StoreSiteTexts>(
    () => cachedBoot.texts ?? DEFAULT_SITE_TEXTS
  );
  const [customCategories, setCustomCategories] = useState<StoreCategory[]>(
    () => cachedBoot.categories ?? []
  );
  const [products, setProducts] = useState<Product[]>(() => cachedBoot.products ?? []);
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(
    () => Boolean(cachedBoot.products && cachedBoot.products.length > 0)
  );
  const [catalogError, setCatalogError] = useState(false);
  const [catalogQuotaExceeded, setCatalogQuotaExceeded] = useState(false);
  const [maintenanceTick, setMaintenanceTick] = useState(() => Date.now());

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
  const [gateDismissed, setGateDismissed] = useState(true);
  const [gateIntentMessage, setGateIntentMessage] = useState('');
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStoredJson<string[]>(WISHLIST_STORAGE_KEY, [])
  );
  const [bagToast, setBagToast] = useState('');
  const [accountTab, setAccountTab] = useState<'orders' | 'wishlist' | 'profile'>('orders');

  const catalogRef = useRef<HTMLElement | null>(null);
  const storyRef = useRef<HTMLElement | null>(null);
  const categoryRailRef = useRef<HTMLElement | null>(null);
  const signInInFlightRef = useRef(false);

  const navigatePath = useCallback((path: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const normalized = path.startsWith('/') ? path : `/${path}`;
    if (window.location.pathname !== normalized) {
      if (replace) {
        window.history.replaceState({}, '', normalized);
      } else {
        window.history.pushState({}, '', normalized);
      }
    }
    const next = parseRoute(normalized);
    setRoute(next);
    if (next.view === 'cart') {
      setCartInitialStep('bag');
      setCartOpen(true);
    } else if (next.view === 'checkout') {
      setCartInitialStep('checkout');
      setCartOpen(true);
    } else {
      setCartOpen(false);
      if (next.view === 'my-orders') setAccountTab('orders');
      if (next.view === 'wishlist') setAccountTab('wishlist');
      if (next.view === 'account') setAccountTab('profile');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Sync browser Back/Forward buttons
  useEffect(() => {
    const onPopState = () => {
      const next = parseRoute(window.location.pathname);
      setRoute(next);
      if (next.view === 'cart') {
        setCartInitialStep('bag');
        setCartOpen(true);
      } else if (next.view === 'checkout') {
        setCartInitialStep('checkout');
        setCartOpen(true);
      } else {
        setCartOpen(false);
        if (next.view === 'my-orders') setAccountTab('orders');
        if (next.view === 'wishlist') setAccountTab('wishlist');
        if (next.view === 'account') setAccountTab('profile');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Open CartDrawer if user landed directly on /cart or /checkout
  useEffect(() => {
    if (route.view === 'cart') {
      setCartInitialStep('bag');
      setCartOpen(true);
    } else if (route.view === 'checkout') {
      setCartInitialStep('checkout');
      setCartOpen(true);
    }
  }, [route.view]);

  const refreshCatalog = useCallback(async (forceRefresh = false) => {
    try {
      setCatalogError(false);
      setCatalogQuotaExceeded(false);
      const live = await fetchPublicProducts({ forceRefresh });
      setProducts(live);
    } catch (error) {
      const quotaHit = isFirestoreQuotaError(error);
      setCatalogQuotaExceeded(quotaHit);
      setProducts((prev) => {
        if (prev.length > 0 && !forceRefresh) {
          // Keep cached catalog visible instead of blanking out returning visitors
          return prev;
        }
        setCatalogError(true);
        return [];
      });
    } finally {
      setCatalogLoaded(true);
    }
  }, []);

  // Boot public catalog, categories, store config & editable texts in parallel (skipping extra test ping)
  useEffect(() => {
    fetchStorePublicConfig().then((cfg) => setStoreConfig(cfg));
    fetchSiteTexts().then((texts) => setSiteTexts(texts));
    fetchPublicCategories().then((cats) => setCustomCategories(cats));
    refreshCatalog();
  }, [refreshCatalog]);

  // Tick every second ONLY while timed maintenance mode is enabled so countdown stays live & auto-expires
  useEffect(() => {
    if (!storeConfig.maintenanceEnabled || !storeConfig.maintenanceUntil) return;
    setMaintenanceTick(Date.now());
    const id = window.setInterval(() => {
      setMaintenanceTick(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [storeConfig.maintenanceEnabled, storeConfig.maintenanceUntil]);

  const maintenanceStatus = useMemo(
    () => getMaintenanceStatus(storeConfig, maintenanceTick),
    [storeConfig, maintenanceTick]
  );

  const availableCategories = useMemo(
    () =>
      resolveCategoryNames(
        CATEGORIES,
        customCategories,
        products.map((p) => p.category),
        storeConfig.hiddenCategories || []
      ),
    [customCategories, products, storeConfig.hiddenCategories]
  );

  // Sync activeCategory when route is /category/:slug or /
  useEffect(() => {
    if (route.view === 'category') {
      const matched = matchCategoryBySlug(availableCategories, route.categorySlug);
      if (matched) {
        setActiveCategory(matched as ProductCategory | 'All');
      }
    } else if (route.view === 'home') {
      setActiveCategory('All');
    }
  }, [route, availableCategories]);

  const routedProduct = useMemo(() => {
    if (route.view !== 'product') return null;
    return matchProductBySlug(products, route.productSlug);
  }, [route, products]);

  // Redirect old product URLs (previousSlugs) smoothly to the current slug, preserving ?colour=
  useEffect(() => {
    if (route.view !== 'product' || !routedProduct || typeof window === 'undefined') return;
    const canonicalSlug = getProductSlug(routedProduct);
    if (route.productSlug.toLowerCase() !== canonicalSlug.toLowerCase()) {
      const search = window.location.search || '';
      window.history.replaceState({}, '', `/product/${canonicalSlug}${search}`);
      setRoute({ view: 'product', productSlug: canonicalSlug });
    }
  }, [route, routedProduct]);

  // Dynamic client-side SEO meta & JSON-LD
  useEffect(() => {
    if (route.view === 'product' && routedProduct) {
      applySeoMeta(buildProductSeo(routedProduct));
    } else if (route.view === 'category') {
      const matched = matchCategoryBySlug(availableCategories, route.categorySlug);
      applySeoMeta(buildCategorySeo(matched || route.categorySlug));
    } else if (route.view === 'legal') {
      applySeoMeta(buildLegalSeo(route.legalPage));
    } else if (
      route.view === 'admin' ||
      route.view === 'account' ||
      route.view === 'my-orders' ||
      route.view === 'cart' ||
      route.view === 'checkout' ||
      route.view === 'wishlist'
    ) {
      applySeoMeta({
        title: `${
          route.view === 'admin'
            ? 'Admin'
            : route.view === 'cart'
            ? 'Shopping Bag'
            : route.view === 'checkout'
            ? 'Checkout'
            : route.view === 'wishlist'
            ? 'My Wishlist'
            : route.view === 'my-orders'
            ? 'Track Order'
            : 'My Account'
        } | Fashion 612`,
        description: DEFAULT_DESCRIPTION,
        canonicalPath: window.location.pathname,
        image: DEFAULT_OG_IMAGE,
        robots: 'noindex, nofollow',
      });
    } else if (route.view === 'login' || route.view === 'signup') {
      applySeoMeta({
        title: `${route.view === 'signup' ? 'Sign Up' : 'Sign In'} | Fashion 612`,
        description: 'Sign in or create your Fashion 612 account to view orders, addresses, and wishlist.',
        canonicalPath: route.view === 'signup' ? '/signup' : '/login',
        image: DEFAULT_OG_IMAGE,
        robots: 'noindex, nofollow',
      });
    } else {
      applySeoMeta({
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        canonicalPath: '/',
        image: DEFAULT_OG_IMAGE,
        jsonLd: buildHomeJsonLd(),
      });
    }
  }, [route, routedProduct, availableCategories]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        const expectedUid = nextUser.uid;
        setProfileReady(false);
        try {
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

  const classifyAuthError = (
    err: unknown
  ): AuthActionResult => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const msg = err instanceof Error ? err.message : '';
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isInAppBrowser = /Instagram|FBAN|FBAV|WhatsApp|Line\/|Twitter|Snapchat/i.test(ua);

    if (
      code === 'auth/cancelled-popup-request' ||
      msg.includes('cancelled-popup-request') ||
      code === 'auth/popup-closed-by-user' ||
      msg.includes('popup-closed-by-user')
    ) {
      return {
        ok: false,
        cancelled: true,
        code: code || 'auth/popup-closed-by-user',
        error: isInAppBrowser
          ? 'In-app browsers block Google sign-in. Open this link in Chrome/Safari or sign in with email.'
          : 'Sign-in window closed. Tap Continue with Google to try again.',
      };
    }

    if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
      return {
        ok: false,
        code: 'auth/popup-blocked',
        error: isInAppBrowser
          ? 'Please open this site in Chrome or Safari, or use email sign-in below.'
          : 'Popup was blocked by your browser. Allow popups or use email sign-in.',
      };
    }

    return {
      ok: false,
      code,
      error: mapAuthErrorMessage(err),
    };
  };

  const handlePostSignIn = async (signedUser: User, fromAuthPage: boolean) => {
    try {
      const [adminRes, profRes] = await Promise.allSettled([
        checkAndClaimAdmin(signedUser),
        fetchUserProfile(signedUser.uid),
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
        navigatePath('/admin');
      } else if (fromAuthPage) {
        setAccountTab(incomplete ? 'profile' : 'orders');
        navigatePath(incomplete ? '/account' : '/my-orders');
      }
    } catch {
      // onAuthStateChanged will finish resolving state
    }
  };

  const handleSignInGoogle = async (): Promise<AuthActionResult> => {
    if (signInInFlightRef.current) {
      return { ok: false, cancelled: true };
    }
    signInInFlightRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await handlePostSignIn(
          result.user,
          route.view === 'login' || route.view === 'signup'
        );
        showToast('Signed in successfully!');
      }
      return { ok: true };
    } catch (err) {
      return classifyAuthError(err);
    } finally {
      signInInFlightRef.current = false;
    }
  };

  const handleSignInEmail = async (
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user) {
        await handlePostSignIn(
          cred.user,
          route.view === 'login' || route.view === 'signup'
        );
        showToast('Signed in successfully!');
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapAuthErrorMessage(err) };
    }
  };

  const handleSignUpEmail = async (
    name: string,
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user) {
        try {
          await updateProfile(cred.user, { displayName: name.trim() });
        } catch {
          // non-fatal
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // non-fatal; user can resend
        }
        showToast('Account created! Please verify your email.');
        return {
          ok: true,
          message:
            'Account created! We sent a verification link to your email address. You can continue shopping right away.',
        };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapAuthErrorMessage(err) };
    }
  };

  const handleResetPassword = async (email: string): Promise<AuthActionResult> => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return {
        ok: true,
        message: 'Password reset link sent. Please check your inbox and spam folder.',
      };
    } catch (err) {
      return { ok: false, error: mapAuthErrorMessage(err) };
    }
  };

  const handleResendVerification = async (): Promise<AuthActionResult> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'Please sign in first.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return {
        ok: true,
        message: 'Verification email sent. Check your inbox and spam folder.',
      };
    } catch (err) {
      return { ok: false, error: mapAuthErrorMessage(err) };
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    navigatePath('/');
  };

  const buildCartItem = (
    product: Product,
    size: string,
    color?: string,
    quantity = 1,
    colorImageUrl?: string
  ): CartItem => {
    const chosenColor = (color || getPrimaryColor(product)).trim();
    const colorOpt = getColorOptionByName(product, chosenColor);
    const effectivePrice = getEffectiveColorPrice(product, chosenColor);
    const chosenImage = colorImageUrl || getColorThumbnail(product, chosenColor) || product.imageUrl;
    const safeQty = Math.max(1, Math.min(20, Math.round(quantity)));
    return {
      productId: product.id,
      ...(product.productCode ? { productCode: product.productCode } : {}),
      sku: product.sku,
      name: product.name,
      category: product.category,
      size,
      color: chosenColor,
      colorHex: colorOpt?.hex || suggestColorHex(chosenColor),
      variantId: buildVariantId(size, chosenColor),
      price: effectivePrice,
      mrp: Math.max(product.mrp, effectivePrice),
      quantity: safeQty,
      imageUrl: chosenImage,
      ...(product.uploadedByAdminId ? { uploadedByAdminId: product.uploadedByAdminId } : {}),
      ...(product.uploadedByName ? { uploadedByName: product.uploadedByName } : {}),
      ...(product.uploadedByPhone ? { uploadedByPhone: product.uploadedByPhone } : {}),
    };
  };

  const handleAddToBag = (
    product: Product,
    size: string,
    color?: string,
    quantity = 1,
    colorImageUrl?: string
  ) => {
    if (maintenanceStatus.active) {
      showToast('Site is in maintenance — purchasing will resume shortly.');
      return;
    }
    const chosenColor = (color || getPrimaryColor(product)).trim();
    const available = getVariantAvailableStock(product, size, chosenColor);
    if (available <= 0) {
      showToast(`${product.name} (${chosenColor}, ${size}) is currently out of stock`);
      return;
    }
    const targetKey = getCartItemKey({ productId: product.id, size, color: chosenColor });
    setCart((prev) => {
      const idx = prev.findIndex((item) => getCartItemKey(item) === targetKey);
      if (idx >= 0) {
        const nextQty = Math.min(available, Math.min(20, prev[idx].quantity + quantity));
        return prev.map((item, i) =>
          i === idx
            ? {
                ...item,
                quantity: nextQty,
                ...(colorImageUrl ? { imageUrl: colorImageUrl } : {}),
              }
            : item
        );
      }
      return [
        ...prev,
        buildCartItem(
          product,
          size,
          chosenColor,
          Math.min(quantity, available),
          colorImageUrl
        ),
      ];
    });
    const colourSuffix = chosenColor && chosenColor !== 'Standard' ? `${chosenColor}, ` : '';
    showToast(`Added ${product.name} (${colourSuffix}${size}) to bag`);
  };

  // Guest checkout enabled — no sign-in wall for customers
  const handleBuyNow = (
    product: Product,
    size: string,
    color?: string,
    quantity = 1,
    colorImageUrl?: string
  ) => {
    if (isAdmin) {
      navigatePath('/admin');
      return;
    }
    if (maintenanceStatus.active) {
      showToast('Site is in maintenance — purchasing will resume shortly.');
      return;
    }
    const chosenColor = (color || getPrimaryColor(product)).trim();
    const available = getVariantAvailableStock(product, size, chosenColor);
    if (available <= 0) {
      showToast(`${product.name} (${chosenColor}, ${size}) is currently out of stock`);
      return;
    }
    const item = buildCartItem(
      product,
      size,
      chosenColor,
      Math.min(quantity, available),
      colorImageUrl
    );
    setDirectBuyItem(item);
    setCartInitialStep('checkout');
    setCartOpen(true);
    window.history.pushState({}, '', '/checkout');
    setRoute({ view: 'checkout' });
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
          const next =
            delta > 0 ? Math.min(maxAllowed, item.quantity + delta) : item.quantity + delta;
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
    if (user && user.emailVerified) {
      try {
        await toggleWishlistDoc(user.uid, productId, !exists);
      } catch {
        // local state kept
      }
    }
  };

  const handleOpenProduct = (product: Product) => {
    navigatePath(buildProductPath(product));
  };

  const handleSelectCategory = (cat: ProductCategory | 'All') => {
    setActiveCategory(cat);
    if (cat === 'All') {
      navigatePath('/');
    } else {
      navigatePath(buildCategoryPath(cat));
    }
  };

  const scrollToCatalog = (cat?: ProductCategory | 'All') => {
    if (cat) handleSelectCategory(cat);
    else if (route.view !== 'home' && route.view !== 'category') navigatePath('/');
    window.setTimeout(() => {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const scrollToStory = () => {
    if (route.view !== 'home' && route.view !== 'category') navigatePath('/');
    window.setTimeout(() => {
      storyRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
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
  }, [
    products,
    activeCategory,
    searchQuery,
    minPrice,
    maxPrice,
    filterSize,
    filterColor,
    collectionTag,
    sortBy,
  ]);

  const availableFilterSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => (p.sizes || []).forEach((s) => set.add(s)));
    return Array.from(set);
  }, [products]);

  const availableFilterColors = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) =>
      getProductColors(p).forEach((c) => {
        if (c && c !== 'Standard') set.add(c);
      })
    );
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
    if (route.view === 'category') navigatePath('/');
  };

  const relatedProducts = useMemo(() => {
    if (!routedProduct) return [];
    const others = products.filter((p) => p.id !== routedProduct.id);
    const sameCat = others.filter((p) => p.category === routedProduct.category);
    const diffCat = others.filter((p) => p.category !== routedProduct.category);
    return [...sameCat, ...diffCat].slice(0, 4);
  }, [products, routedProduct]);

  const cartCount = cart.reduce((s, item) => s + item.quantity, 0);
  const firstName =
    (profile?.displayName || user?.displayName || '').trim().split(/\s+/)[0] || '';

  const activeCity = delivery.city || profile?.city || '';
  const activePin = delivery.pincode || profile?.pincode || '';
  const deliveryLabel = activePin
    ? `Delivering to ${activeCity ? `${activeCity} - ` : ''}${activePin}`
    : siteTexts.deliveryEmptyLabel;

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

  // Map RouteMatch -> Header AppView
  const headerActiveView: AppView =
    route.view === 'admin'
      ? 'admin'
      : route.view === 'login' || route.view === 'signup'
      ? 'login'
      : route.view === 'legal'
      ? 'legal'
      : route.view === 'my-orders'
      ? 'track'
      : route.view === 'account' || route.view === 'wishlist'
      ? 'account'
      : 'store';

  const isStorefrontView =
    route.view === 'home' ||
    route.view === 'category' ||
    route.view === 'cart' ||
    route.view === 'checkout';

  const hasSearch = searchQuery.trim().length > 0;

  if (route.view === 'admin' && user && isAdmin) {
    return (
      <Suspense fallback={<RouteLoadingFallback label="Loading Partner Admin..." />}>
        <AdminView
          user={user}
          storeConfig={storeConfig}
          siteTexts={siteTexts}
          onStoreConfigChanged={setStoreConfig}
          onSiteTextsChanged={setSiteTexts}
          onCategoriesChanged={setCustomCategories}
          onCatalogChanged={refreshCatalog}
          onBackToStore={() => navigatePath('/')}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111111] pb-16 md:pb-0 overflow-x-hidden">
      <Header
        activeView={headerActiveView}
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
          if (next === 'admin') {
            navigatePath(isAdmin ? '/admin' : user ? '/account' : '/login');
            return;
          }
          if (next === 'account') {
            navigatePath(user ? '/account' : '/login');
            return;
          }
          if (next === 'track') {
            navigatePath('/my-orders');
            return;
          }
          if (next === 'login') {
            navigatePath('/login');
            return;
          }
          navigatePath('/');
        }}
        onOpenCart={() => {
          setDirectBuyItem(null);
          setCartInitialStep('bag');
          setCartOpen(true);
          if (route.view !== 'cart') {
            window.history.pushState({}, '', '/cart');
            setRoute({ view: 'cart' });
          }
        }}
        onOpenWishlist={() => navigatePath('/wishlist')}
        onOpenDelivery={handleOpenDelivery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (!isStorefrontView) {
            navigatePath('/');
          }
        }}
        onJumpToCatalog={() => scrollToCatalog()}
        onJumpToStory={scrollToStory}
      />

      {maintenanceStatus.active && (
        <div
          role="status"
          className="bg-black text-[#DFBE6F] border-b border-[#C9A24B] px-4 py-2.5 text-center"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
            <span className="font-semibold uppercase tracking-wider text-white">
              Site in Maintenance
            </span>
            <span className="text-[#EAE5DC]">
              {maintenanceStatus.message}
            </span>
            {maintenanceStatus.countdownText && (
              <span className="font-mono font-bold text-black bg-[#C9A24B] px-2 py-0.5 tabular-nums">
                Back in {maintenanceStatus.countdownText}
              </span>
            )}
          </div>
        </div>
      )}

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
              setCartInitialStep('bag');
              setCartOpen(true);
              window.history.pushState({}, '', '/cart');
              setRoute({ view: 'cart' });
            }}
            className="text-[#DFBE6F] underline cursor-pointer shrink-0"
          >
            View Bag
          </button>
        </div>
      )}

      <main className="flex-1">
        {/* Protected /admin fallback for non-admins */}
        {route.view === 'admin' && (!user || !isAdmin) && (
          <section className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
            <h1 className="font-display text-3xl font-semibold text-[#111111]">
              Partner Admin Access Only
            </h1>
            <p className="text-sm text-[#5C564E]">
              {!authReady
                ? 'Checking your access...'
                : !user
                ? 'Please sign in with an authorized partner account to open the admin panel.'
                : 'This account does not have admin access.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              {!user && authReady && (
                <button
                  type="button"
                  onClick={() => navigatePath('/login')}
                  className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                >
                  Sign In
                </button>
              )}
              <button
                type="button"
                onClick={() => navigatePath('/')}
                className="px-5 py-2.5 border border-[#111111] text-xs font-semibold text-[#111111] cursor-pointer"
              >
                Back to Shop
              </button>
            </div>
          </section>
        )}

        {/* Login / Sign Up */}
        {(route.view === 'login' || route.view === 'signup') && (
          <LoginView
            initialMode={route.view === 'signup' ? 'signup' : 'signin'}
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            emailVerified={user?.emailVerified ?? true}
            userEmail={user?.email || undefined}
            siteTexts={siteTexts}
            onSignInGoogle={handleSignInGoogle}
            onSignInEmail={handleSignInEmail}
            onSignUpEmail={handleSignUpEmail}
            onResetPassword={handleResetPassword}
            onResendVerification={handleResendVerification}
            onSwitchMode={(nextMode) =>
              navigatePath(nextMode === 'signup' ? '/signup' : '/login', true)
            }
            onSignOut={handleSignOut}
            onOpenAdmin={() => navigatePath('/admin')}
            onBack={() => navigatePath('/')}
            onGoAccount={() => navigatePath('/account')}
          />
        )}

        {/* Policy / Legal / Contact Pages */}
        {route.view === 'legal' && (
          <Suspense fallback={<RouteLoadingFallback label="Loading page..." />}>
            <LegalPageView
              page={route.legalPage}
              storeConfig={storeConfig}
              siteTexts={siteTexts}
              onSelectPage={(next: LegalPageId) => navigatePath(buildLegalPath(next))}
              onBack={() => navigatePath('/')}
            />
          </Suspense>
        )}

        {/* Dedicated Full-Page Product View (/product/:slug) */}
        {route.view === 'product' && (
          !catalogLoaded ? (
            <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
                <div className="lg:col-span-6 aspect-[4/5] bg-[#EAE6DF]" />
                <div className="lg:col-span-6 space-y-4 py-4">
                  <div className="h-4 w-28 bg-[#EAE6DF]" />
                  <div className="h-10 w-3/4 bg-[#EAE6DF]" />
                  <div className="h-8 w-40 bg-[#EAE6DF]" />
                  <div className="h-24 w-full bg-[#EAE6DF]" />
                  <div className="h-12 w-full bg-[#EAE6DF]" />
                </div>
              </div>
            </section>
          ) : routedProduct ? (
            <ProductDetailModal
              mode="page"
              product={routedProduct}
              relatedProducts={relatedProducts}
              storeConfig={storeConfig}
              user={user}
              isWishlisted={wishlistIds.includes(routedProduct.id)}
              maintenanceActive={maintenanceStatus.active}
              maintenanceCountdown={maintenanceStatus.countdownText}
              onClose={() => navigatePath('/')}
              onSelectRelated={handleOpenProduct}
              onAddToBag={handleAddToBag}
              onBuyNow={handleBuyNow}
              onToggleWishlist={handleToggleWishlist}
              onRequireLogin={() => navigatePath('/login')}
            />
          ) : (
            <section className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
              <h1 className="font-display text-3xl font-semibold text-[#111111]">
                Product Not Found
              </h1>
              <p className="text-sm text-[#5C564E]">
                This style may have been removed or is currently unavailable.
              </p>
              <button
                type="button"
                onClick={() => navigatePath('/')}
                className="px-6 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
              >
                Browse All Styles
              </button>
            </section>
          )
        )}

        {/* My Orders / Guest Track Order */}
        {route.view === 'my-orders' && (
          !authReady ? (
            <section className="max-w-4xl mx-auto px-4 py-14 text-center text-sm text-[#5C564E]">
              Loading your orders...
            </section>
          ) : user && user.emailVerified ? (
            <Suspense fallback={<RouteLoadingFallback label="Loading your orders..." />}>
              <AccountView
                user={user}
                profile={profile}
                isAdmin={isAdmin}
                products={products}
                wishlistIds={wishlistIds}
                storeConfig={storeConfig}
                siteTexts={siteTexts}
                initialTab="orders"
                ordersRefreshKey={ordersRefreshKey}
                needsOnboarding={
                  !profile?.phone || !profile?.address || !profile?.pincode || !profile?.termsAccepted
                }
                onTabChange={(nextTab) => {
                  setAccountTab(nextTab);
                  navigatePath(
                    nextTab === 'orders'
                      ? '/my-orders'
                      : nextTab === 'wishlist'
                      ? '/wishlist'
                      : '/account'
                  );
                }}
                onBack={() => navigatePath('/')}
                onSignOut={handleSignOut}
                onOpenAdmin={() => navigatePath('/admin')}
                onSelectProduct={handleOpenProduct}
                onToggleWishlist={handleToggleWishlist}
                onQuickAdd={(p) =>
                  handleAddToBag(p, p.sizes[0] || 'Free Size', getPrimaryColor(p))
                }
                onProfileSaved={setProfile}
              />
            </Suspense>
          ) : (
            <Suspense fallback={<RouteLoadingFallback label="Loading order tracker..." />}>
              <GuestTrackOrderView
                onBack={() => navigatePath('/')}
                onOpenLogin={() => navigatePath('/login')}
              />
            </Suspense>
          )
        )}

        {/* Wishlist */}
        {route.view === 'wishlist' && (
          user && user.emailVerified ? (
            <Suspense fallback={<RouteLoadingFallback label="Loading wishlist..." />}>
              <AccountView
                user={user}
                profile={profile}
                isAdmin={isAdmin}
                products={products}
                wishlistIds={wishlistIds}
                storeConfig={storeConfig}
                siteTexts={siteTexts}
                initialTab="wishlist"
                ordersRefreshKey={ordersRefreshKey}
                needsOnboarding={false}
                onTabChange={(nextTab) => {
                  setAccountTab(nextTab);
                  navigatePath(
                    nextTab === 'orders'
                      ? '/my-orders'
                      : nextTab === 'wishlist'
                      ? '/wishlist'
                      : '/account'
                  );
                }}
                onBack={() => navigatePath('/')}
                onSignOut={handleSignOut}
                onOpenAdmin={() => navigatePath('/admin')}
                onSelectProduct={handleOpenProduct}
                onToggleWishlist={handleToggleWishlist}
                onQuickAdd={(p) =>
                  handleAddToBag(p, p.sizes[0] || 'Free Size', getPrimaryColor(p))
                }
                onProfileSaved={setProfile}
              />
            </Suspense>
          ) : (
            <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
              <button
                type="button"
                onClick={() => navigatePath('/')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564E] hover:text-[#111111] mb-4 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Shop</span>
              </button>
              <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA] mb-6">
                <div>
                  <p className="text-xs text-[#5C564E] mb-1">Saved Pieces</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
                    My Wishlist ({products.filter((p) => wishlistIds.includes(p.id)).length})
                  </h1>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={() => navigatePath('/login')}
                    className="px-4 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                  >
                    Sign In to Sync
                  </button>
                )}
              </div>
              {products.filter((p) => wishlistIds.includes(p.id)).length === 0 ? (
                <div className="bg-white border border-[#E6E2DA] p-10 text-center space-y-3">
                  <Heart className="w-8 h-8 text-[#C9A24B] mx-auto" />
                  <h2 className="font-display text-2xl text-[#111111]">No saved pieces yet</h2>
                  <p className="text-sm text-[#5C564E]">
                    Tap the heart icon on any style to save it here.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigatePath('/')}
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                  >
                    Browse Styles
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
                        maintenanceActive={maintenanceStatus.active}
                        onSelect={handleOpenProduct}
                        onToggleWishlist={handleToggleWishlist}
                        onQuickAdd={(item) =>
                          handleAddToBag(item, item.sizes[0] || 'Free Size', getPrimaryColor(item))
                        }
                      />
                    ))}
                </div>
              )}
            </section>
          )
        )}

        {/* Account / Profile */}
        {route.view === 'account' && (
          !authReady ? (
            <section className="max-w-4xl mx-auto px-4 py-14 text-center text-sm text-[#5C564E]">
              Loading your account...
            </section>
          ) : user ? (
            <Suspense fallback={<RouteLoadingFallback label="Loading your account..." />}>
              <AccountView
                user={user}
                profile={profile}
                isAdmin={isAdmin}
                products={products}
                wishlistIds={wishlistIds}
                storeConfig={storeConfig}
                siteTexts={siteTexts}
                initialTab={accountTab}
                ordersRefreshKey={ordersRefreshKey}
                needsOnboarding={
                  !profile?.phone || !profile?.address || !profile?.pincode || !profile?.termsAccepted
                }
                onTabChange={(nextTab) => {
                  setAccountTab(nextTab);
                  navigatePath(
                    nextTab === 'orders'
                      ? '/my-orders'
                      : nextTab === 'wishlist'
                      ? '/wishlist'
                      : '/account'
                  );
                }}
                onBack={() => navigatePath('/')}
                onSignOut={handleSignOut}
                onOpenAdmin={() => navigatePath('/admin')}
                onSelectProduct={handleOpenProduct}
                onToggleWishlist={handleToggleWishlist}
                onQuickAdd={(p) =>
                  handleAddToBag(p, p.sizes[0] || 'Free Size', getPrimaryColor(p))
                }
                onProfileSaved={setProfile}
              />
            </Suspense>
          ) : (
            <LoginView
              initialMode="signin"
              isSignedIn={false}
              isAdmin={false}
              siteTexts={siteTexts}
              onSignInGoogle={handleSignInGoogle}
              onSignInEmail={handleSignInEmail}
              onSignUpEmail={handleSignUpEmail}
              onResetPassword={handleResetPassword}
              onSwitchMode={(nextMode) =>
                navigatePath(nextMode === 'signup' ? '/signup' : '/login', true)
              }
              onSignOut={handleSignOut}
              onOpenAdmin={() => navigatePath('/admin')}
              onBack={() => navigatePath('/')}
              onGoAccount={() => navigatePath('/account')}
            />
          )
        )}

        {/* Storefront Home / Category / Cart / Checkout underlying feed */}
        {isStorefrontView && (
          <>
            {/* Horizontal Quick-Category Thumbnail Rail */}
            <section
              ref={categoryRailRef}
              aria-label="Browse by category"
              className="bg-white border-b border-[#E6E2DA]"
            >
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-5">
                <div
                  role="tablist"
                  aria-label="Filter collection by category"
                  className="flex items-start gap-3 sm:gap-4 overflow-x-auto scrollbar-none pb-1.5 -mx-3 px-3 sm:mx-0 sm:px-0"
                >
                  {categoryCards.map(({ key, label }) => {
                    const active = !hasSearch && activeCategory === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectCategory(key)}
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
                            loading="lazy"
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

            {/* Product Feed (2-col mobile / 3-col tablet / 4-col desktop) */}
            <section
              ref={catalogRef}
              id="collection"
              className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 py-5 sm:py-8"
            >
              <div className="flex flex-col gap-3 mb-4 px-0.5 sm:px-0">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#5C564E]">
                      {hasSearch
                        ? `Searching all categories · ${filteredProducts.length} match${
                            filteredProducts.length === 1 ? '' : 'es'
                          }`
                        : catalogLoaded
                        ? `${siteTexts.collectionEyebrow} · ${filteredProducts.length} styles`
                        : siteTexts.collectionEyebrow}
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
                      {hasSearch
                        ? `Results for "${searchQuery.trim()}"`
                        : activeCategory === 'All'
                        ? siteTexts.collectionHeading
                        : activeCategory}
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

                {/* Collection Tag Filter Buttons */}
                <div className="flex overflow-x-auto scrollbar-none items-center gap-2 pb-0.5">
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
                      className={`px-3 py-1 text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        collectionTag === tag.id
                          ? 'bg-[#C9A24B] text-black border-[#C9A24B] font-semibold'
                          : 'bg-white text-[#5C564E] border-[#E6E2DA] hover:border-[#111111] hover:text-[#111111]'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                  {(activeFilterCount > 0 || activeCategory !== 'All' || hasSearch) && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-xs font-medium text-[#9E2A2B] hover:underline ml-1 whitespace-nowrap shrink-0 cursor-pointer"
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

              {/* Clean loading skeleton while real Firestore catalog loads (zero sample flash) */}
              {!catalogLoaded ? (
                <div
                  aria-label="Loading styles"
                  className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5"
                >
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-[#E6E2DA] overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[3/4] bg-[#EAE6DF]" />
                      <div className="p-2.5 sm:p-3.5 space-y-2">
                        <div className="h-3 w-16 bg-[#EAE6DF]" />
                        <div className="h-4 w-4/5 bg-[#EAE6DF]" />
                        <div className="h-4 w-1/2 bg-[#EAE6DF]" />
                        <div className="h-8 w-full bg-[#EAE6DF] mt-2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : catalogError ? (
                (() => {
                  const igUrl = normalizeInstagramUrl(storeConfig.instagramHandle);
                  const adminWaPhone = storeConfig.partnerOnePhone || storeConfig.whatsappNumber;
                  const adminWaUrl = adminWaPhone
                    ? buildWhatsAppDirectUrl(
                        adminWaPhone,
                        'Hi Fashion 612 team! The website shows temporarily down. Could you please help?'
                      )
                    : null;
                  return (
                    <div className="py-14 px-4 text-center bg-white border border-[#E6E2DA] space-y-3">
                      <h2 className="font-display text-2xl text-[#111111]">
                        {catalogQuotaExceeded
                          ? 'Site server is temporarily down'
                          : 'Could not load products'}
                      </h2>
                      <p className="text-sm text-[#5C564E] max-w-md mx-auto">
                        {catalogQuotaExceeded
                          ? 'Please try again in 3 to 4 hours. If it is still not working, contact the admins or check our social media for updates.'
                          : 'Please check your connection and try again.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => refreshCatalog(true)}
                          className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                        >
                          Retry
                        </button>
                        {catalogQuotaExceeded && adminWaUrl && (
                          <a
                            href={adminWaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-4 py-2.5 border border-[#111111] text-[#111111] text-xs font-semibold hover:bg-[#F3F1EC]"
                          >
                            Contact Admin (WhatsApp)
                          </a>
                        )}
                        {catalogQuotaExceeded && storeConfig.businessEmail && (
                          <a
                            href={`mailto:${storeConfig.businessEmail}`}
                            className="px-4 py-2.5 border border-[#DCD6CC] text-[#111111] text-xs font-medium hover:border-[#C9A24B]"
                          >
                            Email Admin
                          </a>
                        )}
                        {catalogQuotaExceeded && igUrl && (
                          <a
                            href={igUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-4 py-2.5 border border-[#C9A24B] bg-[#FFF9ED] text-[#111111] text-xs font-semibold hover:bg-[#DFBE6F]"
                          >
                            Check Instagram
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : filteredProducts.length === 0 ? (
                <div className="py-14 px-4 text-center bg-white border border-[#E6E2DA]">
                  <h2 className="font-display text-2xl text-[#111111] mb-1">
                    {hasSearch
                      ? `No results for "${searchQuery.trim()}"`
                      : 'No styles published yet'}
                  </h2>
                  <p className="text-sm text-[#5C564E] mb-5">
                    {hasSearch
                      ? 'Try another keyword or browse one of our categories below.'
                      : products.length === 0
                      ? 'New styles are being added soon. Check back shortly.'
                      : 'Try clearing your filters to see all available styles.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                    >
                      View All Styles
                    </button>
                    {availableCategories.slice(0, 5).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          handleSelectCategory(cat);
                        }}
                        className="px-4 py-2.5 border border-[#DCD6CC] text-xs font-medium text-[#111111] hover:border-[#C9A24B] cursor-pointer"
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      offerBadgeText={siteTexts.offerBadgeText}
                      isWishlisted={wishlistIds.includes(product.id)}
                      maintenanceActive={maintenanceStatus.active}
                      onSelect={handleOpenProduct}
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
          if (next === 'account') {
            navigatePath(user ? '/account' : '/login');
            return;
          }
          if (next === 'track') {
            navigatePath('/my-orders');
            return;
          }
          if (next === 'login') {
            navigatePath('/login');
            return;
          }
          navigatePath('/');
        }}
        onSelectCategory={(cat) => scrollToCatalog(cat)}
        onOpenLegal={(page) => navigatePath(buildLegalPath(page))}
      />

      {/* Slim Mobile Bottom Navigation Bar (hidden on active product page where Add to Bag + Buy Now bar sits) */}
      {!(route.view === 'product' && routedProduct) && (
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6E2DA] grid grid-cols-5 h-[58px]"
      >
        <button
          type="button"
          onClick={() => handleSelectCategory('All')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            route.view === 'home' ? 'text-[#A68232]' : 'text-[#5C564E]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isStorefrontView) navigatePath('/');
            window.setTimeout(() => {
              categoryRailRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 40);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            route.view === 'category' ? 'text-[#A68232]' : 'text-[#5C564E]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>Categories</span>
        </button>

        <button
          type="button"
          onClick={() => navigatePath('/wishlist')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            route.view === 'wishlist' ? 'text-[#A68232]' : 'text-[#5C564E]'
          }`}
        >
          <Heart className="w-5 h-5" />
          <span>Wishlist</span>
        </button>

        <button
          type="button"
          onClick={() => navigatePath('/my-orders')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            route.view === 'my-orders' ? 'text-[#A68232]' : 'text-[#5C564E]'
          }`}
        >
          <Package className="w-5 h-5" />
          <span>My Orders</span>
        </button>

        <button
          type="button"
          onClick={() => navigatePath(user ? '/account' : '/login')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            route.view === 'login' || route.view === 'signup' || route.view === 'account'
              ? 'text-[#A68232]'
              : 'text-[#5C564E]'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>Profile</span>
        </button>
      </nav>
      )}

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
        maintenanceActive={maintenanceStatus.active}
        maintenanceCountdown={maintenanceStatus.countdownText}
        onClose={() => {
          setCartOpen(false);
          setDirectBuyItem(null);
          setCartInitialStep('bag');
          if (route.view === 'cart' || route.view === 'checkout') {
            navigatePath('/');
          }
        }}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOpenAdmin={() => {
          setCartOpen(false);
          setDirectBuyItem(null);
          navigatePath('/admin');
        }}
        onOpenLogin={() => {
          setCartOpen(false);
          setDirectBuyItem(null);
          navigatePath('/login');
        }}
        onSignOut={handleSignOut}
        onSignInGoogle={handleSignInGoogle}
        onProfileSaved={setProfile}
        onOrderPlaced={() => {
          setOrdersRefreshKey((n) => n + 1);
          showToast('Order placed! Track it anytime in My Orders.');
        }}
        onViewOrders={() => {
          setCartOpen(false);
          setDirectBuyItem(null);
          setCartInitialStep('bag');
          navigatePath('/my-orders');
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
          navigatePath('/admin');
        }}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onCompleted={(updated) => {
          setProfile(updated);
          setProfileReady(true);
          setGateDismissed(true);
          setGateIntentMessage('');
          showToast('Welcome to Fashion 612!');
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
