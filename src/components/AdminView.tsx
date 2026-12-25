import {
  ArrowLeft,
  Check,
  Database,
  Download,
  Edit3,
  ImagePlus,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Star,
  Tag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ALL_SIZES,
  BRAND_LOGO_URL,
  CATEGORIES,
  CATEGORY_THUMBNAILS,
  DEFAULT_PARTNER_SETTINGS,
  DEFAULT_SITE_TEXTS,
  PRIMARY_ADMIN_EMAIL,
  STORE_SHARE_URL,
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
  ProductCategory,
  ProductCost,
  StoreCategory,
  StorePublicConfig,
  StoreSiteTexts,
  UserProfile,
} from '../types';
import {
  buildWhatsAppStatusUrl,
  calculatePartnerSplit,
  formatINR,
  generateTrackingCode,
  normalizeCategoryName,
  resolveCategoryNames,
  slugifyCategoryId,
  slugifyProductId,
} from '../utils/commerce';
import {
  compressProductImage,
  compressProductImages,
  MAX_PRODUCT_PHOTOS,
} from '../utils/imageUpload';
import {
  exportCustomersToExcel,
  exportFullReportToExcel,
  exportOrdersToExcel,
  exportProductsToExcel,
  exportTrackingAndOrdersToExcel,
} from '../utils/exportExcel';
import {
  createPartnerInvite,
  deleteCategoryAdmin,
  deleteCouponAdmin,
  deletePartnerInvite,
  deleteProductAdmin,
  fetchAdminsList,
  fetchAllCouponsAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchAllUsersAdmin,
  fetchOrderFinancialsAdmin,
  fetchPartnerInvites,
  fetchPartnerSettings,
  fetchProductCostsAdmin,
  fetchPublicCategories,
  formatOrderDate,
  saveCategoryAdmin,
  saveCouponAdmin,
  saveOrderFinancialAdmin,
  savePartnerSettings,
  saveProductAdmin,
  saveSiteTexts,
  saveStorePublicConfig,
  seedStarterCatalogAdmin,
  updateOrderAdmin,
} from '../services/store';
import { BrandLogo } from './BrandLogo';

interface AdminViewProps {
  user: User;
  storeConfig: StorePublicConfig;
  siteTexts: StoreSiteTexts;
  onStoreConfigChanged: (cfg: StorePublicConfig) => void;
  onSiteTextsChanged: (texts: StoreSiteTexts) => void;
  onCategoriesChanged: (cats: StoreCategory[]) => void;
  onCatalogChanged: () => void;
  onBackToStore: () => void;
  onSignOut: () => Promise<void>;
}

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'texts'
  | 'coupons'
  | 'settings';

export function AdminView({
  user,
  storeConfig,
  siteTexts,
  onStoreConfigChanged,
  onSiteTextsChanged,
  onCategoriesChanged,
  onCatalogChanged,
  onBackToStore,
  onSignOut,
}: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string>('');
  const [signingOut, setSigningOut] = useState(false);
  const [copiedStoreLink, setCopiedStoreLink] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [customCategories, setCustomCategories] = useState<StoreCategory[]>([]);
  const [costs, setCosts] = useState<Record<string, ProductCost>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [financials, setFinancials] = useState<Record<string, OrderFinancial>>({});
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [partners, setPartners] = useState<PartnerSettings>(DEFAULT_PARTNER_SETTINGS);
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [invites, setInvites] = useState<PartnerInvite[]>([]);
  const [draftTexts, setDraftTexts] = useState<StoreSiteTexts>(siteTexts);
  const [savingTexts, setSavingTexts] = useState(false);

  // Category manager state
  const [newCatName, setNewCatName] = useState('');
  const [newCatImage, setNewCatImage] = useState('');
  const [uploadingCatImg, setUploadingCatImg] = useState(false);
  const [savingCat, setSavingCat] = useState(false);
  const [catError, setCatError] = useState('');
  const [showInlineAddCat, setShowInlineAddCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const catFileInputRef = useRef<HTMLInputElement | null>(null);
  const updateCatFileInputRef = useRef<HTMLInputElement | null>(null);
  const [updatingCatTarget, setUpdatingCatTarget] = useState<{ id: string; name: string } | null>(null);

  // Admin ownership filter shared across Products, Orders & Customers
  const [adminFilter, setAdminFilter] = useState<'all' | 'partner1' | 'partner2'>('all');

  // Order filter
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'all'>('all');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [ordStatus, setOrdStatus] = useState<OrderStatus>('placed');
  const [ordCourier, setOrdCourier] = useState('');
  const [ordTracking, setOrdTracking] = useState('');
  const [ordCost, setOrdCost] = useState('0');
  const [ordNote, setOrdNote] = useState('');
  const [ordError, setOrdError] = useState('');

  // Product editor state
  const [showProdForm, setShowProdForm] = useState(false);
  const [editingProdIsNew, setEditingProdIsNew] = useState(true);
  const [prodId, setProdId] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Kurtis');
  const [prodDesc, setProdDesc] = useState('');
  const [prodFabric, setProdFabric] = useState('');
  const [prodCare, setProdCare] = useState('Dry clean recommended');
  const [prodColor, setProdColor] = useState('');
  const [prodPrice, setProdPrice] = useState('1499');
  const [prodMrp, setProdMrp] = useState('2499');
  const [prodCost, setProdCost] = useState('900');
  const [prodNotes, setProdNotes] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodSizes, setProdSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [prodImages, setProdImages] = useState<string[]>([]);
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [prodImgError, setProdImgError] = useState('');
  const [prodOwnerId, setProdOwnerId] = useState<'partner1' | 'partner2'>('partner1');
  const [prodBadge, setProdBadge] = useState('');
  const [prodFeatured, setProdFeatured] = useState(true);
  const [prodActive, setProdActive] = useState(true);
  const [savingProd, setSavingProd] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Coupon form
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'percent' | 'flat'>('percent');
  const [cpValue, setCpValue] = useState('10');
  const [cpMin, setCpMin] = useState('799');

  // Store & partner settings form
  const [cfgWa, setCfgWa] = useState(storeConfig.whatsappNumber);
  const [cfgP1Name, setCfgP1Name] = useState(storeConfig.partnerOneName || 'Partner 1');
  const [cfgP1Phone, setCfgP1Phone] = useState(storeConfig.partnerOnePhone || '');
  const [cfgP2Name, setCfgP2Name] = useState(storeConfig.partnerTwoName || 'Partner 2');
  const [cfgP2Phone, setCfgP2Phone] = useState(storeConfig.partnerTwoPhone || '');
  const [cfgIg, setCfgIg] = useState(storeConfig.instagramHandle || '');
  const [cfgFb, setCfgFb] = useState(storeConfig.facebookUrl || '');
  const [cfgYt, setCfgYt] = useState(storeConfig.youtubeUrl || '');
  const [cfgOtherLabel, setCfgOtherLabel] = useState(storeConfig.otherSocialLabel || '');
  const [cfgOtherUrl, setCfgOtherUrl] = useState(storeConfig.otherSocialUrl || '');
  const [cfgUpi, setCfgUpi] = useState(storeConfig.upiId);
  const [cfgAnnounce, setCfgAnnounce] = useState(storeConfig.announcement || '');
  const [cfgShipFee, setCfgShipFee] = useState(String(storeConfig.shippingFee));
  const [cfgFreeMin, setCfgFreeMin] = useState(String(storeConfig.freeShippingThreshold));

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLabel, setInviteLabel] = useState('Partner 2');
  const [seeding, setSeeding] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prods, catList, costMap, ords, finMap, userList, cps, ptSettings, admList, invList] =
        await Promise.all([
          fetchAllProductsAdmin(),
          fetchPublicCategories(),
          fetchProductCostsAdmin(),
          fetchAllOrdersAdmin(),
          fetchOrderFinancialsAdmin(),
          fetchAllUsersAdmin(),
          fetchAllCouponsAdmin(),
          fetchPartnerSettings(),
          fetchAdminsList(),
          fetchPartnerInvites(),
        ]);
      setProducts(prods);
      setCustomCategories(catList);
      onCategoriesChanged(catList);
      setCosts(costMap);
      setOrders(ords);
      setFinancials(finMap);
      setCustomers(userList);
      setCoupons(cps);
      setPartners(ptSettings);
      setAdmins(admList);
      setInvites(invList);
    } finally {
      setLoading(false);
    }
  };

  const availableCategories = resolveCategoryNames(
    CATEGORIES,
    customCategories,
    products.map((p) => p.category)
  );

  const handleAdminSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleCopyStoreLink = async () => {
    try {
      await navigator.clipboard.writeText(STORE_SHARE_URL);
      setCopiedStoreLink(true);
      showNotice(`Copied ${STORE_SHARE_URL}`);
      window.setTimeout(() => setCopiedStoreLink(false), 2600);
    } catch {
      showNotice(`Share this link with https:// — ${STORE_SHARE_URL}`);
    }
  };

  const handleCategoryPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCatImg(true);
    setCatError('');
    try {
      const compressed = await compressProductImage(file);
      setNewCatImage(compressed);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingCatImg(false);
    }
  };

  const handleUpdateExistingCategoryPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = updatingCatTarget;
    setUpdatingCatTarget(null);
    if (!file || !target) return;
    setUploadingCatImg(true);
    setCatError('');
    try {
      const compressed = await compressProductImage(file);
      await saveCategoryAdmin(target.name, compressed, 100, target.id);
      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      showNotice(`Updated photo for "${target.name}".`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Could not update category photo.');
    } finally {
      setUploadingCatImg(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeCategoryName(newCatName);
    if (clean.length < 2) {
      setCatError('Category name must be at least 2 characters.');
      return;
    }
    setSavingCat(true);
    setCatError('');
    try {
      await saveCategoryAdmin(clean, newCatImage, availableCategories.length + 1);
      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      setNewCatName('');
      setNewCatImage('');
      showNotice(`Category "${clean}" added to storefront.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Could not save category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleQuickAddCategoryInProduct = async () => {
    const clean = normalizeCategoryName(inlineCatName);
    if (clean.length < 2) {
      showNotice('Enter at least 2 characters for the category name.');
      return;
    }
    setSavingCat(true);
    try {
      await saveCategoryAdmin(clean, '', availableCategories.length + 1);
      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      setProdCategory(clean);
      setInlineCatName('');
      setShowInlineAddCat(false);
      showNotice(`Category "${clean}" added & selected.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not add category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    const usedCount = products.filter(
      (p) => (p.category || '').toLowerCase() === name.toLowerCase()
    ).length;
    if (usedCount > 0) {
      setCatError(`Cannot delete "${name}" while ${usedCount} product(s) use it. Edit those products first.`);
      return;
    }
    setCatError('');
    await deleteCategoryAdmin(id);
    const updated = await fetchPublicCategories();
    setCustomCategories(updated);
    onCategoriesChanged(updated);
    showNotice(`Category "${name}" removed.`);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setDraftTexts(siteTexts);
  }, [siteTexts]);

  useEffect(() => {
    setCfgWa(storeConfig.whatsappNumber);
    setCfgP1Name(storeConfig.partnerOneName || 'Partner 1');
    setCfgP1Phone(storeConfig.partnerOnePhone || '');
    setCfgP2Name(storeConfig.partnerTwoName || 'Partner 2');
    setCfgP2Phone(storeConfig.partnerTwoPhone || '');
    setCfgIg(storeConfig.instagramHandle || '');
    setCfgFb(storeConfig.facebookUrl || '');
    setCfgYt(storeConfig.youtubeUrl || '');
    setCfgOtherLabel(storeConfig.otherSocialLabel || '');
    setCfgOtherUrl(storeConfig.otherSocialUrl || '');
    setCfgUpi(storeConfig.upiId);
    setCfgAnnounce(storeConfig.announcement || '');
    setCfgShipFee(String(storeConfig.shippingFee));
    setCfgFreeMin(String(storeConfig.freeShippingThreshold));
  }, [storeConfig]);

  // Derived KPI metrics
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const pendingOrders = orders.filter((o) => o.status === 'placed' || o.status === 'confirmed');
  const totalRevenue = activeOrders.reduce((s, o) => s + o.total, 0);

  const totalProfit = activeOrders.reduce((sum, order) => {
    const fin = financials[order.id];
    if (fin) return sum + fin.netProfit;
    const estCost = order.items.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    return sum + (order.total - order.shippingFee - estCost);
  }, 0);

  const { partnerOneShare, partnerTwoShare } = calculatePartnerSplit(totalProfit, partners);

  const getPartnerInfo = (id: 'partner1' | 'partner2') => {
    if (id === 'partner2') {
      return {
        name: storeConfig.partnerTwoName || partners.partnerTwoName || 'Partner 2',
        phone: (storeConfig.partnerTwoPhone || partners.partnerTwoPhone || '').trim(),
      };
    }
    return {
      name: storeConfig.partnerOneName || partners.partnerOneName || 'Partner 1',
      phone: (storeConfig.partnerOnePhone || partners.partnerOnePhone || storeConfig.whatsappNumber || '').trim(),
    };
  };

  const partner1Label = getPartnerInfo('partner1').name;
  const partner2Label = getPartnerInfo('partner2').name;

  const openNewProduct = () => {
    const defaultOwner: 'partner1' | 'partner2' =
      (user.email || '').toLowerCase() === (partners.partnerTwoEmail || '').toLowerCase() &&
      partners.partnerTwoEmail
        ? 'partner2'
        : 'partner1';
    setEditingProdIsNew(true);
    setProdId('');
    setProdSku(`F612-${Math.floor(100 + Math.random() * 900)}`);
    setProdName('');
    setProdCategory('Kurtis');
    setProdDesc('');
    setProdFabric('');
    setProdCare('Dry clean recommended');
    setProdColor('');
    setProdPrice('1499');
    setProdMrp('2499');
    setProdCost('900');
    setProdNotes('');
    setProdStock('10');
    setProdSizes(['S', 'M', 'L', 'XL']);
    setProdImages([]);
    setProdImgError('');
    setProdOwnerId(defaultOwner);
    setProdBadge('New Arrival');
    setProdFeatured(true);
    setProdActive(true);
    setShowProdForm(true);
  };

  const openEditProduct = (p: Product) => {
    const c = costs[p.id];
    const existingGallery =
      Array.isArray(p.imageUrls) && p.imageUrls.length > 0
        ? p.imageUrls
        : p.imageUrl
        ? [p.imageUrl]
        : [];
    setEditingProdIsNew(false);
    setProdId(p.id);
    setProdSku(p.sku);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdDesc(p.description);
    setProdFabric(p.fabric || '');
    setProdCare(p.care || 'Dry clean recommended');
    setProdColor(p.color || '');
    setProdPrice(String(p.price));
    setProdMrp(String(p.mrp));
    setProdCost(String(c?.costPrice ?? Math.round(p.price * 0.6)));
    setProdNotes(c?.internalNotes || '');
    setProdStock(String(p.stock));
    setProdSizes(p.sizes);
    setProdImages(existingGallery.slice(0, MAX_PRODUCT_PHOTOS));
    setProdImgError('');
    setProdOwnerId(p.uploadedByAdminId === 'partner2' ? 'partner2' : 'partner1');
    setProdBadge(p.badge || '');
    setProdFeatured(p.featured);
    setProdActive(p.active);
    setShowProdForm(true);
  };

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingImgs(true);
    setProdImgError('');
    try {
      const { dataUrls, errors } = await compressProductImages(files, prodImages.length);
      if (dataUrls.length > 0) {
        setProdImages((prev) => [...prev, ...dataUrls].slice(0, MAX_PRODUCT_PHOTOS));
      }
      if (errors.length > 0) {
        setProdImgError(errors[0]);
      }
    } finally {
      setUploadingImgs(false);
    }
  };

  const handleSetCoverImage = (idx: number) => {
    setProdImages((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const chosen = prev[idx];
      return [chosen, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleRemoveImage = (idx: number) => {
    setProdImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProdImgError('');
    if (prodImages.length < 1) {
      setProdImgError('Please upload at least 1 photo from your Gallery or Files (up to 7 photos).');
      return;
    }

    const ownerInfo = getPartnerInfo(prodOwnerId);
    const id = editingProdIsNew ? slugifyProductId(prodName) : prodId;
    setSavingProd(true);
    try {
      await saveProductAdmin(
        {
          id,
          sku: prodSku,
          name: prodName,
          category: prodCategory,
          description: prodDesc || 'Curated Fashion 612 piece crafted for comfort and elegance.',
          fabric: prodFabric,
          care: prodCare,
          color: prodColor,
          price: Number(prodPrice) || 1,
          mrp: Number(prodMrp) || Number(prodPrice) || 1,
          stock: Number(prodStock) || 0,
          sizes: prodSizes.length > 0 ? prodSizes : ['Free Size'],
          imageUrl: prodImages[0],
          imageUrls: prodImages.slice(0, MAX_PRODUCT_PHOTOS),
          uploadedByAdminId: prodOwnerId,
          uploadedByName: ownerInfo.name,
          uploadedByPhone: ownerInfo.phone,
          badge: prodBadge,
          featured: prodFeatured,
          active: prodActive,
        },
        Number(prodCost) || 0,
        prodNotes,
        editingProdIsNew
      );
      setShowProdForm(false);
      await loadAll();
      onCatalogChanged();
      showNotice(
        editingProdIsNew
          ? `Product added under ${ownerInfo.name}.`
          : `Product updated (${ownerInfo.name}).`
      );
    } catch (err) {
      setProdImgError(err instanceof Error ? err.message : 'Could not save product. Try fewer/smaller photos.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    await deleteProductAdmin(id);
    await loadAll();
    onCatalogChanged();
    showNotice('Product removed.');
  };

  const startEditOrder = (order: Order) => {
    const fin = financials[order.id];
    const estCost = order.items.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    setEditingOrderId(order.id);
    setOrdStatus(order.status);
    setOrdCourier(order.courierName || '');
    setOrdTracking(
      order.trackingId ||
        generateTrackingCode(orders.map((o) => o.trackingId || '').filter(Boolean))
    );
    setOrdCost(String(fin?.costTotal ?? estCost));
    setOrdNote(fin?.internalNote || '');
    setOrdError('');
  };

  const handleGenerateUniqueTracking = () => {
    const existing = orders
      .filter((o) => o.id !== editingOrderId)
      .map((o) => o.trackingId || '')
      .filter(Boolean);
    setOrdTracking(generateTrackingCode(existing));
    setOrdError('');
  };

  const handleSaveOrder = async (order: Order) => {
    const cleanTracking = ordTracking.trim().toUpperCase();
    if (cleanTracking) {
      const duplicate = orders.find(
        (o) =>
          o.id !== order.id &&
          (o.trackingId || '').trim().toUpperCase() === cleanTracking
      );
      if (duplicate) {
        setOrdError(
          `Tracking code "${cleanTracking}" is already used by Order ${duplicate.orderNumber}. Click "Generate Unique Code" to avoid duplicates.`
        );
        return;
      }
    }
    setOrdError('');
    await updateOrderAdmin(order.id, {
      status: ordStatus,
      courierName: ordCourier,
      trackingId: cleanTracking,
    });
    const costVal = Math.max(0, Number(ordCost) || 0);
    const netProfit = order.total - order.shippingFee - costVal;
    await saveOrderFinancialAdmin(order.id, costVal, netProfit, ordNote);
    setEditingOrderId(null);
    await loadAll();
    showNotice(`Order ${order.orderNumber} updated.`);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpCode.trim()) return;
    await saveCouponAdmin({
      code: cpCode,
      type: cpType,
      value: Number(cpValue) || 10,
      minOrder: Number(cpMin) || 0,
      active: true,
    });
    setCpCode('');
    await loadAll();
    showNotice('Coupon saved.');
  };

  const handleSeedStarter = async () => {
    setSeeding(true);
    try {
      await seedStarterCatalogAdmin();
      await loadAll();
      onCatalogChanged();
      showNotice('Starter catalog, coupons & defaults saved to database.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: StorePublicConfig = {
      whatsappNumber: cfgWa.trim(),
      partnerOneName: cfgP1Name.trim() || 'Partner 1',
      partnerOnePhone: cfgP1Phone.trim(),
      partnerTwoName: cfgP2Name.trim() || 'Partner 2',
      partnerTwoPhone: cfgP2Phone.trim(),
      instagramHandle: cfgIg.trim(),
      facebookUrl: cfgFb.trim(),
      youtubeUrl: cfgYt.trim(),
      otherSocialLabel: cfgOtherLabel.trim(),
      otherSocialUrl: cfgOtherUrl.trim(),
      upiId: cfgUpi.trim(),
      announcement: cfgAnnounce.trim(),
      shippingFee: Number(cfgShipFee) || 0,
      freeShippingThreshold: Number(cfgFreeMin) || 0,
    };
    await saveStorePublicConfig(updated);
    onStoreConfigChanged(updated);
    showNotice('Store contacts & social settings saved.');
  };

  const handleSavePartnerSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePartnerSettings(partners);
    // Keep public store config partner names & phones in sync
    const syncedPublic: StorePublicConfig = {
      ...storeConfig,
      partnerOneName: partners.partnerOneName.trim() || 'Partner 1',
      partnerOnePhone: (partners.partnerOnePhone || storeConfig.partnerOnePhone || '').trim(),
      partnerTwoName: partners.partnerTwoName.trim() || 'Partner 2',
      partnerTwoPhone: (partners.partnerTwoPhone || storeConfig.partnerTwoPhone || '').trim(),
    };
    await saveStorePublicConfig(syncedPublic);
    onStoreConfigChanged(syncedPublic);
    showNotice('Partner split & phone settings saved.');
  };

  const handleInvitePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.includes('@')) return;
    await createPartnerInvite(inviteEmail, inviteLabel, user.uid);
    setInviteEmail('');
    await loadAll();
    showNotice('Partner invite created. They gain Admin access after signing in with Google.');
  };

  const handleSaveSiteTexts = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTexts(true);
    try {
      await saveSiteTexts(draftTexts);
      onSiteTextsChanged(draftTexts);
      showNotice('All site texts saved and live on the storefront.');
    } finally {
      setSavingTexts(false);
    }
  };

  const handleResetSiteTexts = () => {
    setDraftTexts(DEFAULT_SITE_TEXTS);
    showNotice('Defaults loaded. Click "Save All Site Texts" to apply.');
  };

  const getOrderAdminIds = (o: Order): Set<string> => {
    const ids = new Set<string>(o.assignedAdmins || []);
    (o.items || []).forEach((it) => {
      if (it.uploadedByAdminId === 'partner1' || it.uploadedByAdminId === 'partner2') {
        ids.add(it.uploadedByAdminId);
      }
    });
    return ids;
  };

  const getCustomerAdminIds = (userId: string): Set<string> => {
    const ids = new Set<string>();
    orders.forEach((o) => {
      if (o.userId === userId) {
        getOrderAdminIds(o).forEach((id) => ids.add(id));
      }
    });
    return ids;
  };

  const filteredProducts = products.filter((p) => {
    if (adminFilter === 'all') return true;
    return (p.uploadedByAdminId || 'partner1') === adminFilter;
  });

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'all' && o.status !== orderFilter) return false;
    if (adminFilter === 'all') return true;
    return getOrderAdminIds(o).has(adminFilter);
  });

  const filteredCustomers = customers.filter((c) => {
    if (adminFilter !== 'all' && !getCustomerAdminIds(c.userId).has(adminFilter)) {
      return false;
    }
    const q = customerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.displayName || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.pincode || '').toLowerCase().includes(q)
    );
  });

  const activeAdminLabelSlug =
    adminFilter === 'partner1'
      ? partner1Label.replace(/[^a-zA-Z0-9]+/g, '-')
      : adminFilter === 'partner2'
      ? partner2Label.replace(/[^a-zA-Z0-9]+/g, '-')
      : 'All-Admins';

  const partnerNamesRef = {
    partnerOneName: partner1Label,
    partnerTwoName: partner2Label,
  };

  const renderAdminCategoryFilter = () => (
    <div className="flex flex-wrap items-center gap-1 bg-[#F3F1EC] p-1 w-fit">
      {(
        [
          { id: 'all', label: 'All Admins' },
          { id: 'partner1', label: partner1Label },
          { id: 'partner2', label: partner2Label },
        ] as const
      ).map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => setAdminFilter(opt.id)}
          className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            adminFilter === opt.id
              ? 'bg-black text-[#DFBE6F]'
              : 'text-[#5C564E] hover:text-[#111111]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  const toggleSizeOption = (size: string) => {
    setProdSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const previewMargin = (Number(prodPrice) || 0) - (Number(prodCost) || 0);

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col lg:flex-row">
      {/* Black Partner Sidebar / Mobile Header */}
      <aside className="bg-black text-white lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col">
        <div className="p-4 sm:p-5 flex items-center justify-between lg:flex-col lg:items-start gap-3 border-b border-white/10">
          <button
            type="button"
            onClick={onBackToStore}
            className="bg-black cursor-pointer text-left"
            aria-label="Back to Fashion 612 storefront"
          >
            <BrandLogo variant="admin" />
          </button>

          <div className="flex items-center gap-2 lg:w-full lg:justify-between">
            <span className="hidden sm:inline text-[11px] uppercase tracking-widest text-[#DFBE6F]">
              Partner Admin
            </span>
            <button
              type="button"
              onClick={onBackToStore}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/20 text-[11px] text-white/85 hover:border-[#DFBE6F] hover:text-[#DFBE6F] cursor-pointer"
              aria-label="View live storefront"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Store</span>
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleAdminSignOut}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#9E2A2B] text-white text-[11px] font-semibold hover:bg-[#b53334] transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{signingOut ? '...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto p-2 lg:p-3 gap-1">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'products', label: `Products (${products.length})` },
              { id: 'categories', label: `Categories (${availableCategories.length})` },
              { id: 'orders', label: `Orders (${orders.length})` },
              { id: 'customers', label: `Customers (${customers.length})` },
              { id: 'texts', label: 'Site Texts' },
              { id: 'coupons', label: 'Coupons' },
              { id: 'settings', label: 'Store & Partners' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2.5 text-left text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#C9A24B] text-black font-semibold'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden lg:flex mt-auto p-4 border-t border-white/10 flex-col gap-3">
          <div className="text-xs text-white/60 truncate">{user.email}</div>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-xs text-[#DFBE6F] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View Live Storefront</span>
          </button>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleAdminSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-white/20 text-xs font-semibold text-white hover:bg-[#9E2A2B] hover:border-[#9E2A2B] transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-10">
        {toast && (
          <div className="mb-5 bg-black text-[#DFBE6F] text-xs font-medium px-4 py-2.5">
            {toast}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-[#5C564E]">Loading partner dashboard...</p>
        ) : (
          <>
            {/* OVERVIEW */}
            {tab === 'overview' && (
              <div className="space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E2DA]">
                  <div>
                    <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
                      Business Overview
                    </h1>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Private to authorized Fashion 612 partners. Cost prices and margins are never visible to customers.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportFullReportToExcel(
                          customers,
                          orders,
                          products,
                          financials,
                          costs,
                          partnerNamesRef
                        );
                        showNotice('Exported Fashion612-Full-Report.xlsx');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2D6A4F] text-white text-xs font-semibold hover:bg-[#23543E] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Full Excel (.xlsx)</span>
                    </button>

                    {products.length === 0 && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeedStarter}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>{seeding ? 'Saving...' : 'Seed Starter Catalog (5 Items)'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* KPI Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Total Sales</p>
                    <p className="text-2xl font-semibold text-[#111111]">
                      {formatINR(totalRevenue)}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Net Partner Profit</p>
                    <p className="text-2xl font-semibold text-[#2D6A4F]">
                      {formatINR(totalProfit)}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Pending Dispatch</p>
                    <p className="text-2xl font-semibold text-[#A68232]">
                      {pendingOrders.length}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Active Catalog</p>
                    <p className="text-2xl font-semibold text-[#111111]">
                      {products.filter((p) => p.active).length}
                    </p>
                  </div>
                </div>

                {/* Two-Partner Profit Split */}
                <div className="bg-white border border-[#E6E2DA] p-6">
                  <h2 className="font-display text-2xl text-[#111111] mb-4">
                    Two-Partner Profit Split
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
                    <div className="bg-[#F3F1EC] p-4">
                      <div className="flex items-center justify-between text-xs text-[#5C564E] mb-1">
                        <span>{partners.partnerOneName}</span>
                        <span>{partners.partnerOneSplit}% share</span>
                      </div>
                      <p className="text-xl font-semibold text-[#111111]">
                        {formatINR(partnerOneShare)}
                      </p>
                    </div>
                    <div className="bg-[#F3F1EC] p-4">
                      <div className="flex items-center justify-between text-xs text-[#5C564E] mb-1">
                        <span>{partners.partnerTwoName}</span>
                        <span>{partners.partnerTwoSplit}% share</span>
                      </div>
                      <p className="text-xl font-semibold text-[#111111]">
                        {formatINR(partnerTwoShare)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Recent Orders */}
                <div className="bg-white border border-[#E6E2DA] p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-2xl text-[#111111]">
                      Recent Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-medium text-[#A68232] hover:underline cursor-pointer"
                    >
                      Manage All
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-sm text-[#5C564E]">
                      No customer orders yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead className="border-b border-[#E6E2DA] text-[#5C564E]">
                          <tr>
                            <th className="py-2 pr-4 font-medium">Order ID</th>
                            <th className="py-2 pr-4 font-medium">Customer</th>
                            <th className="py-2 pr-4 font-medium">Status</th>
                            <th className="py-2 pr-4 font-medium">Payment</th>
                            <th className="py-2 text-right font-medium">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E2DA]/70">
                          {orders.slice(0, 6).map((o) => (
                            <tr key={o.id}>
                              <td className="py-3 pr-4 font-mono font-medium">{o.orderNumber}</td>
                              <td className="py-3 pr-4">{o.customerName}</td>
                              <td className="py-3 pr-4 capitalize">{o.status}</td>
                              <td className="py-3 pr-4">{o.paymentMethod}</td>
                              <td className="py-3 text-right font-semibold">{formatINR(o.total)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* PRODUCTS */}
            {tab === 'products' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6E2DA]">
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#111111]">
                      Products &amp; Margins
                    </h1>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Selling prices are public. Cost price and profit notes are stored privately for partners only.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportProductsToExcel(
                          filteredProducts,
                          costs,
                          partnerNamesRef,
                          `Products-${activeAdminLabelSlug}`
                        );
                        showNotice(`Exported products (${activeAdminLabelSlug}) to Excel.`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#2D6A4F] text-white text-xs font-semibold hover:bg-[#23543E] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Products (.xlsx)</span>
                    </button>
                    {products.length === 0 && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeedStarter}
                        className="px-4 py-2 border border-[#111111] text-xs font-medium hover:bg-[#F3F1EC] cursor-pointer"
                      >
                        Seed 5 Starter Items
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openNewProduct}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Product</span>
                    </button>
                  </div>
                </div>

                {renderAdminCategoryFilter()}

                {showProdForm && (
                  <form
                    onSubmit={handleSaveProduct}
                    className="bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-[#E6E2DA]">
                      <h2 className="font-display text-2xl text-[#111111]">
                        {editingProdIsNew ? 'New Product' : `Edit ${prodName}`}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowProdForm(false)}
                        className="text-xs text-[#5C564E] hover:text-[#111111] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium mb-1">Product Name</label>
                        <input
                          required
                          value={prodName}
                          onChange={(e) => setProdName(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">SKU</label>
                        <input
                          required
                          value={prodSku}
                          onChange={(e) => setProdSku(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-medium">Category</label>
                          <button
                            type="button"
                            onClick={() => setShowInlineAddCat((v) => !v)}
                            className="text-[11px] font-semibold text-[#A68232] hover:underline cursor-pointer"
                          >
                            {showInlineAddCat ? 'Close' : '+ Add Category'}
                          </button>
                        </div>
                        <select
                          value={prodCategory}
                          onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        >
                          {availableCategories.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        {showInlineAddCat && (
                          <div className="mt-2 flex gap-1.5">
                            <input
                              value={inlineCatName}
                              onChange={(e) => setInlineCatName(e.target.value)}
                              placeholder="e.g., Dupattas"
                              maxLength={40}
                              className="flex-1 min-w-0 border border-[#C9A24B] px-2.5 py-1.5 text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingCat}
                              onClick={handleQuickAddCategoryInProduct}
                              className="px-2.5 py-1.5 bg-black text-white text-[11px] font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer shrink-0 disabled:opacity-60"
                            >
                              Add
                            </button>
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Selling Price (₹)</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={prodPrice}
                          onChange={(e) => setProdPrice(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">MRP (₹)</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={prodMrp}
                          onChange={(e) => setProdMrp(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Stock Qty</label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={prodStock}
                          onChange={(e) => setProdStock(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    {/* Private Partner Cost & Margin */}
                    <div className="bg-[#F3F1EC] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Private Cost Price (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={prodCost}
                          onChange={(e) => setProdCost(e.target.value)}
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div className="flex flex-col justify-end">
                        <span className="text-xs text-[#5C564E]">Profit per unit</span>
                        <span
                          className={`text-lg font-semibold ${
                            previewMargin >= 0 ? 'text-[#2D6A4F]' : 'text-[#9E2A2B]'
                          }`}
                        >
                          {formatINR(previewMargin)}
                        </span>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Internal Note (Private)</label>
                        <input
                          value={prodNotes}
                          onChange={(e) => setProdNotes(e.target.value)}
                          placeholder="Batch / dispatch notes"
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Fabric</label>
                        <input
                          value={prodFabric}
                          onChange={(e) => setProdFabric(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Color</label>
                        <input
                          value={prodColor}
                          onChange={(e) => setProdColor(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Label (optional)</label>
                        <input
                          value={prodBadge}
                          onChange={(e) => setProdBadge(e.target.value)}
                          placeholder="e.g., Bestseller"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">Description</label>
                      <textarea
                        rows={2}
                        required
                        value={prodDesc}
                        onChange={(e) => setProdDesc(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                      />
                    </div>

                    {/* Which Admin is uploading this product? */}
                    <div className="bg-[#FFF9ED] border border-[#C9A24B]/50 p-4 space-y-2">
                      <label className="block text-xs font-semibold text-[#111111]">
                        Uploaded By Which Admin? *
                      </label>
                      <p className="text-[11px] text-[#5C564E]">
                        Customers who view this product will contact this admin on WhatsApp, and orders containing this product are linked to this admin.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {(['partner1', 'partner2'] as const).map((pid) => {
                          const info = getPartnerInfo(pid);
                          const selected = prodOwnerId === pid;
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => setProdOwnerId(pid)}
                              className={`p-3 text-left border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-black text-white border-black'
                                  : 'bg-white text-[#111111] border-[#E6E2DA] hover:border-[#111111]'
                              }`}
                            >
                              <div className="text-xs font-semibold">{info.name}</div>
                              <div
                                className={`text-[11px] mt-0.5 tabular-nums ${
                                  selected ? 'text-[#DFBE6F]' : 'text-[#5C564E]'
                                }`}
                              >
                                {info.phone || 'Add phone in Store & Partners tab'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Gallery / File Photo Uploader (1 required, up to 7 max — NO URL input) */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="block text-xs font-semibold text-[#111111]">
                            Product Photos from Gallery / Files * ({prodImages.length}/{MAX_PRODUCT_PHOTOS})
                          </label>
                          <p className="text-[11px] text-[#5C564E]">
                            Minimum 1 photo required, up to 7 photos optional. Photos are compressed automatically.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={uploadingImgs || prodImages.length >= MAX_PRODUCT_PHOTOS}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <span>
                            {uploadingImgs
                              ? 'Optimizing...'
                              : prodImages.length >= MAX_PRODUCT_PHOTOS
                              ? 'Max 7 Photos'
                              : 'Upload from Gallery / Files'}
                          </span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,image/webp"
                          multiple
                          onChange={handleGalleryFileChange}
                          className="hidden"
                        />
                      </div>

                      {prodImgError && (
                        <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2">
                          {prodImgError}
                        </p>
                      )}

                      {prodImages.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-8 border-2 border-dashed border-[#DCD6CC] bg-[#FAF9F6] text-center hover:border-[#C9A24B] transition-colors cursor-pointer"
                        >
                          <ImagePlus className="w-7 h-7 text-[#A68232] mx-auto mb-2" />
                          <span className="block text-xs font-semibold text-[#111111]">
                            Tap to select 1–7 photos from your Gallery or Files
                          </span>
                          <span className="block text-[11px] text-[#5C564E] mt-0.5">
                            JPG, PNG, or WebP supported
                          </span>
                        </button>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5">
                          {prodImages.map((src, idx) => (
                            <div
                              key={`upload-thumb-${idx}`}
                              className={`relative border-2 bg-[#F3F1EC] aspect-[3/4] overflow-hidden ${
                                idx === 0 ? 'border-[#C9A24B]' : 'border-[#E6E2DA]'
                              }`}
                            >
                              <img
                                src={src}
                                alt={`Product photo ${idx + 1}`}
                                className="w-full h-full object-cover object-top"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(idx)}
                                aria-label={`Remove photo ${idx + 1}`}
                                className="absolute top-1 right-1 w-6 h-6 bg-black/80 text-white flex items-center justify-center hover:bg-[#9E2A2B] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              {idx === 0 ? (
                                <span className="absolute bottom-0 inset-x-0 bg-[#C9A24B] text-black text-[10px] font-bold text-center py-0.5">
                                  Cover
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetCoverImage(idx)}
                                  className="absolute bottom-0 inset-x-0 bg-black/75 text-white text-[10px] py-0.5 flex items-center justify-center gap-0.5 hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                                >
                                  <Star className="w-2.5 h-2.5" />
                                  <span>Cover</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="block text-xs font-medium mb-1.5">Available Sizes</span>
                      <div className="flex flex-wrap gap-2">
                        {ALL_SIZES.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => toggleSizeOption(sz)}
                            className={`px-3 py-1.5 text-xs border cursor-pointer ${
                              prodSizes.includes(sz)
                                ? 'bg-black text-white border-black'
                                : 'bg-white text-[#111111] border-[#E6E2DA]'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-6 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prodActive}
                          onChange={(e) => setProdActive(e.target.checked)}
                        />
                        <span>Visible on Storefront</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prodFeatured}
                          onChange={(e) => setProdFeatured(e.target.checked)}
                        />
                        <span>Featured</span>
                      </label>
                    </div>

                    <div className="pt-2 flex gap-2">
                      <button
                        type="submit"
                        disabled={savingProd || uploadingImgs}
                        className="px-6 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {savingProd ? 'Saving...' : 'Save Product'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowProdForm(false)}
                        className="px-4 py-2.5 border border-[#E6E2DA] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div className="bg-white border border-[#E6E2DA] overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#E6E2DA] bg-[#F3F1EC] text-[#5C564E]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Product</th>
                        <th className="py-3 px-3 font-medium">Admin Owner</th>
                        <th className="py-3 px-3 font-medium">Photos</th>
                        <th className="py-3 px-3 font-medium">Price</th>
                        <th className="py-3 px-3 font-medium">Private Cost</th>
                        <th className="py-3 px-3 font-medium">Margin</th>
                        <th className="py-3 px-3 font-medium">Stock</th>
                        <th className="py-3 px-3 font-medium">Status</th>
                        <th className="py-3 px-4 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-[#5C564E]">
                            {products.length === 0
                              ? 'No products in database yet. Click "Seed 5 Starter Items" or "Add Product".'
                              : 'No products match this admin filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((p) => {
                          const c = costs[p.id]?.costPrice ?? 0;
                          const m = p.price - c;
                          const photoCount =
                            Array.isArray(p.imageUrls) && p.imageUrls.length > 0
                              ? p.imageUrls.length
                              : p.imageUrl
                              ? 1
                              : 0;
                          const ownerName =
                            p.uploadedByName ||
                            (p.uploadedByAdminId === 'partner2' ? partner2Label : partner1Label);
                          return (
                            <tr key={p.id}>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3 min-w-[200px]">
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-12 object-cover object-top bg-[#F3F1EC] shrink-0"
                                  />
                                  <div>
                                    <div className="font-medium text-[#111111]">{p.name}</div>
                                    <div className="text-[11px] text-[#5C564E]">
                                      {p.category} · {p.sku}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className="font-medium text-[#111111]">{ownerName}</span>
                                {p.uploadedByPhone && (
                                  <div className="text-[10px] text-[#5C564E]">{p.uploadedByPhone}</div>
                                )}
                              </td>
                              <td className="py-3 px-3">{photoCount}</td>
                              <td className="py-3 px-3 font-medium">{formatINR(p.price)}</td>
                              <td className="py-3 px-3 text-[#5C564E]">{formatINR(c)}</td>
                              <td className="py-3 px-3 font-semibold text-[#2D6A4F]">{formatINR(m)}</td>
                              <td className="py-3 px-3">{p.stock}</td>
                              <td className="py-3 px-3">{p.active ? 'Live' : 'Hidden'}</td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(p)}
                                  className="p-1.5 text-[#111111] hover:text-[#A68232] cursor-pointer"
                                  aria-label={`Edit ${p.name}`}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p.id)}
                                  className="p-1.5 text-[#5C564E] hover:text-[#9E2A2B] cursor-pointer"
                                  aria-label={`Delete ${p.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* CATEGORIES MANAGER */}
            {tab === 'categories' && (
              <div className="space-y-6 max-w-4xl">
                <div className="pb-5 border-b border-[#E6E2DA]">
                  <h1 className="font-display text-3xl font-semibold text-[#111111]">
                    Store Categories
                  </h1>
                  <p className="text-xs text-[#5C564E] mt-1">
                    Add new shopping categories and upload an optional thumbnail photo from your Gallery or Files. New categories appear immediately on the storefront and in the Add Product dropdown.
                  </p>
                </div>

                {/* Add Category Form */}
                <form
                  onSubmit={handleAddCategory}
                  className="bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl text-[#111111] flex items-center gap-2">
                    <Tag className="w-5 h-5 text-[#A68232]" />
                    <span>Add New Category</span>
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium mb-1">Category Name *</label>
                      <input
                        required
                        minLength={2}
                        maxLength={40}
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="e.g., Dupattas, Gowns, Kids Wear"
                        className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium mb-1">
                        Category Photo (Optional)
                      </label>
                      <button
                        type="button"
                        disabled={uploadingCatImg}
                        onClick={() => catFileInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#DCD6CC] bg-[#FAF9F6] text-xs font-medium hover:border-[#111111] cursor-pointer disabled:opacity-60"
                      >
                        <ImagePlus className="w-4 h-4 text-[#A68232]" />
                        <span>
                          {uploadingCatImg
                            ? 'Optimizing...'
                            : newCatImage
                            ? 'Change Photo'
                            : 'Upload from Gallery'}
                        </span>
                      </button>
                      <input
                        ref={catFileInputRef}
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        onChange={handleCategoryPhotoPick}
                        className="hidden"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={savingCat || uploadingCatImg}
                        className="w-full py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {savingCat ? 'Adding...' : 'Add'}
                      </button>
                    </div>
                  </div>

                  {newCatImage && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={newCatImage}
                        alt="New category preview"
                        className="w-14 h-14 rounded-lg object-cover object-top border border-[#C9A24B]"
                      />
                      <button
                        type="button"
                        onClick={() => setNewCatImage('')}
                        className="text-xs text-[#9E2A2B] hover:underline cursor-pointer"
                      >
                        Remove photo
                      </button>
                    </div>
                  )}

                  {catError && (
                    <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2">
                      {catError}
                    </p>
                  )}
                </form>

                {/* Hidden file input for updating existing category thumbnail */}
                <input
                  ref={updateCatFileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleUpdateExistingCategoryPhoto}
                  className="hidden"
                />

                {/* Existing Categories Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {availableCategories.map((catName) => {
                    const slug = slugifyCategoryId(catName);
                    const customDoc = customCategories.find(
                      (c) => c.name.toLowerCase() === catName.toLowerCase()
                    );
                    const isDefault = CATEGORIES.some(
                      (d) => d.toLowerCase() === catName.toLowerCase()
                    );
                    const productCount = products.filter(
                      (p) => (p.category || '').toLowerCase() === catName.toLowerCase()
                    ).length;
                    const firstProdImg = products.find(
                      (p) => (p.category || '').toLowerCase() === catName.toLowerCase()
                    )?.imageUrl;
                    const thumbSrc =
                      customDoc?.imageUrl ||
                      CATEGORY_THUMBNAILS[catName] ||
                      firstProdImg ||
                      BRAND_LOGO_URL;

                    return (
                      <div
                        key={catName}
                        className="bg-white border border-[#E6E2DA] p-4 flex items-center gap-3.5"
                      >
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-black shrink-0 border border-[#E6E2DA]">
                          <img
                            src={thumbSrc}
                            alt={catName}
                            className={`w-full h-full ${
                              thumbSrc === BRAND_LOGO_URL
                                ? 'object-contain p-1'
                                : 'object-cover object-top'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#111111] truncate">
                            {catName}
                          </div>
                          <div className="text-[11px] text-[#5C564E] mt-0.5 tabular-nums">
                            {productCount} product{productCount === 1 ? '' : 's'}
                            {isDefault ? ' · Built-in' : ' · Custom'}
                          </div>
                          <div className="flex items-center gap-3 mt-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                setUpdatingCatTarget({ id: customDoc?.id || slug, name: catName });
                                updateCatFileInputRef.current?.click();
                              }}
                              className="text-[#A68232] font-medium hover:underline cursor-pointer"
                            >
                              {customDoc?.imageUrl ? 'Change Photo' : 'Add Photo'}
                            </button>
                            {!isDefault && customDoc && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(customDoc.id, catName)}
                                className="text-[#9E2A2B] hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ORDERS */}
            {tab === 'orders' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E2DA]">
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#111111]">
                      Customer Orders
                    </h1>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Update fulfillment status, tracking details, and private order cost. Notify buyers via WhatsApp in one tap.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportTrackingAndOrdersToExcel(
                          filteredOrders,
                          financials,
                          costs,
                          partnerNamesRef,
                          `Tracking-Orders-${activeAdminLabelSlug}`
                        );
                        showNotice(`Exported tracking codes & orders (${activeAdminLabelSlug}).`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-black text-[#DFBE6F] text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Tracking &amp; Orders</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        exportOrdersToExcel(
                          filteredOrders,
                          financials,
                          costs,
                          partnerNamesRef,
                          `Orders-${activeAdminLabelSlug}`
                        );
                        showNotice(`Exported Fashion612-Orders-${activeAdminLabelSlug}.xlsx`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2D6A4F] text-white text-xs font-semibold hover:bg-[#23543E] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Orders (.xlsx)</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {renderAdminCategoryFilter()}
                  <div className="flex flex-wrap gap-1 bg-[#F3F1EC] p-1">
                    {(['all', 'placed', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderFilter(st)}
                          className={`px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                            orderFilter === st ? 'bg-white text-[#111111] shadow-sm' : 'text-[#5C564E]'
                          }`}
                        >
                          {st}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="bg-white border border-[#E6E2DA] p-8 text-center text-sm text-[#5C564E]">
                    No orders match this filter.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredOrders.map((order) => {
                      const isEditing = editingOrderId === order.id;
                      const fin = financials[order.id];
                      const ownerIds = Array.from(getOrderAdminIds(order));
                      const ownerNames =
                        ownerIds.length > 0
                          ? ownerIds
                              .map((id) => (id === 'partner2' ? partner2Label : partner1Label))
                              .join(', ')
                          : 'Unassigned';
                      return (
                        <div key={order.id} className="bg-white border border-[#E6E2DA] p-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6E2DA]">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                                <span className="font-mono">{order.orderNumber}</span>
                                <span className="text-[#5C564E] font-normal">·</span>
                                <span className="capitalize text-[#A68232]">{order.status}</span>
                                <span className="text-[#5C564E] font-normal">·</span>
                                <span className="text-xs font-medium text-[#111111]">
                                  Admin: {ownerNames}
                                </span>
                              </div>
                              <p className="text-xs text-[#5C564E] mt-0.5 tabular-nums">
                                {formatOrderDate(order.createdAt)} · {order.paymentMethod}
                                {order.paymentRef ? ` (Ref: ${order.paymentRef})` : ''} · Total{' '}
                                <span className="font-semibold text-[#111111]">{formatINR(order.total)}</span>
                                {fin ? ` · Net Profit: ${formatINR(fin.netProfit)}` : ''}
                              </p>
                              <p className="text-xs text-[#111111] mt-1">
                                Tracking Code:{' '}
                                <span className="font-mono font-semibold text-[#A68232] select-all">
                                  {order.trackingId || 'Not assigned'}
                                </span>
                                {order.courierName ? ` · Courier: ${order.courierName}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 text-xs">
                              <a
                                href={buildWhatsAppStatusUrl(order.phone, order)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[#2D6A4F] font-medium hover:underline"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp Buyer</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing ? setEditingOrderId(null) : startEditOrder(order)
                                }
                                className="px-3 py-1.5 border border-[#111111] text-xs font-medium hover:bg-black hover:text-white transition-colors cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Update'}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 text-xs">
                            <div>
                              <p className="font-semibold text-[#111111] mb-1">
                                {order.customerName} · {order.phone}
                              </p>
                              <p className="text-[#5C564E]">
                                {order.address}, {order.city}, {order.state} - {order.pincode}
                              </p>
                            </div>
                            <div className="space-y-1">
                              {order.items.map((it, idx) => (
                                <div key={idx} className="flex justify-between gap-2 tabular-nums">
                                  <span className="text-[#5C564E]">
                                    {it.name} ({it.size}) ×{it.quantity}
                                    {it.uploadedByName ? ` · ${it.uploadedByName}` : ''}
                                  </span>
                                  <span className="font-medium shrink-0">
                                    {formatINR(it.price * it.quantity)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {isEditing && (
                            <div className="mt-4 pt-4 border-t border-[#E6E2DA] bg-[#F3F1EC] p-4 space-y-3 text-xs">
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <div>
                                  <label className="block font-medium mb-1">Status</label>
                                  <select
                                    value={ordStatus}
                                    onChange={(e) => setOrdStatus(e.target.value as OrderStatus)}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  >
                                    <option value="placed">Placed</option>
                                    <option value="confirmed">Confirmed</option>
                                    <option value="shipped">Shipped</option>
                                    <option value="delivered">Delivered</option>
                                    <option value="cancelled">Cancelled</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-medium mb-1">Courier</label>
                                  <input
                                    value={ordCourier}
                                    onChange={(e) => setOrdCourier(e.target.value)}
                                    placeholder="e.g., Delhivery"
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  />
                                </div>
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <label className="font-medium">Unique Tracking Code</label>
                                    <button
                                      type="button"
                                      onClick={handleGenerateUniqueTracking}
                                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#A68232] hover:underline cursor-pointer"
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                      <span>Generate</span>
                                    </button>
                                  </div>
                                  <input
                                    value={ordTracking}
                                    onChange={(e) => {
                                      setOrdTracking(e.target.value.toUpperCase());
                                      setOrdError('');
                                    }}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2 font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="block font-medium mb-1">Private Cost (₹)</label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={ordCost}
                                    onChange={(e) => setOrdCost(e.target.value)}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2 tabular-nums"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block font-medium mb-1">Internal Partner Note</label>
                                  <input
                                    value={ordNote}
                                    onChange={(e) => setOrdNote(e.target.value)}
                                    placeholder="Private dispatch note"
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  />
                                </div>
                                <div className="flex items-end">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveOrder(order)}
                                    className="w-full py-2 bg-black text-white font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                                  >
                                    Save Update
                                  </button>
                                </div>
                              </div>
                              {ordError && (
                                <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2">
                                  {ordError}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* CUSTOMERS DIRECTORY (ADMIN-ONLY PII) */}
            {tab === 'customers' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E2DA]">
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#111111]">
                      Registered Customers
                    </h1>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Private customer directory visible strictly to authorized Fashion 612 partners for order fulfillment.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      exportCustomersToExcel(
                        filteredCustomers,
                        orders,
                        partnerNamesRef,
                        `Customers-${activeAdminLabelSlug}`
                      );
                      showNotice(`Exported Fashion612-Customers-${activeAdminLabelSlug}.xlsx`);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2D6A4F] text-white text-xs font-semibold hover:bg-[#23543E] transition-colors cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Customers (.xlsx)</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {renderAdminCategoryFilter()}
                  <div className="flex items-center gap-2.5 bg-white border border-[#E6E2DA] px-3 py-2 flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[#5C564E] shrink-0" />
                    <input
                      type="search"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search by name, mobile, city, email, or PIN..."
                      aria-label="Search registered customers"
                      className="flex-1 text-xs bg-transparent focus:outline-none text-[#111111]"
                    />
                  </div>
                </div>

                <div className="bg-white border border-[#E6E2DA] overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#E6E2DA] bg-[#F3F1EC] text-[#5C564E]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Customer</th>
                        <th className="py-3 px-3 font-medium">Admin Owner(s)</th>
                        <th className="py-3 px-3 font-medium">Mobile No.</th>
                        <th className="py-3 px-3 font-medium">Full Address</th>
                        <th className="py-3 px-3 font-medium">City / State / PIN</th>
                        <th className="py-3 px-3 font-medium">Terms Accepted</th>
                        <th className="py-3 px-4 font-medium">Registered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {filteredCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#5C564E]">
                            No registered customers match this filter yet.
                          </td>
                        </tr>
                      ) : (
                        filteredCustomers.map((c) => {
                          const cAdmins = Array.from(getCustomerAdminIds(c.userId));
                          const cAdminText =
                            cAdmins.length > 0
                              ? cAdmins
                                  .map((id) => (id === 'partner2' ? partner2Label : partner1Label))
                                  .join(', ')
                              : 'Unassigned';
                          return (
                            <tr key={c.userId}>
                              <td className="py-3 px-4">
                                <div className="font-medium text-[#111111]">{c.displayName}</div>
                                <div className="text-[11px] text-[#5C564E]">{c.email}</div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-medium text-[#111111]">
                                {cAdminText}
                              </td>
                              <td className="py-3 px-3 font-mono">{c.phone || '—'}</td>
                              <td className="py-3 px-3 max-w-[240px] text-[#3B3630]">
                                {c.address || '—'}
                              </td>
                              <td className="py-3 px-3 text-[#3B3630]">
                                {[c.city, c.state, c.pincode].filter(Boolean).join(', ') || '—'}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={
                                    c.termsAccepted
                                      ? 'text-[#2D6A4F] font-semibold'
                                      : 'text-[#A68232]'
                                  }
                                >
                                  {c.termsAccepted ? 'Yes' : 'Pending'}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-[#5C564E]">
                                {formatOrderDate(c.createdAt)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SITE TEXTS CMS EDITOR */}
            {tab === 'texts' && (
              <form onSubmit={handleSaveSiteTexts} className="space-y-6 max-w-4xl">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E2DA]">
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#111111]">
                      Edit Site Texts
                    </h1>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Customize every customer-facing heading, button, privacy policy, and footer note. Changes update the live site immediately.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleResetSiteTexts}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E6E2DA] bg-white text-xs font-medium hover:border-[#111111] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Defaults</span>
                    </button>
                    <button
                      type="submit"
                      disabled={savingTexts}
                      className="px-5 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {savingTexts ? 'Saving...' : 'Save All Site Texts'}
                    </button>
                  </div>
                </div>

                {/* Group 1: Header & Search */}
                <div className="bg-white border border-[#E6E2DA] p-5 space-y-4">
                  <h2 className="font-display text-xl text-[#111111]">Header, Search &amp; Collection</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    {(
                      [
                        ['greetingPrefix', 'Greeting Prefix (e.g. Hello)'],
                        ['searchPlaceholder', 'Search Bar Placeholder'],
                        ['deliveryEmptyLabel', 'Empty Delivery PIN Text'],
                        ['allCategoryLabel', 'All Category Label'],
                        ['collectionEyebrow', 'Collection Eyebrow'],
                        ['collectionHeading', 'Collection Heading'],
                        ['offerBadgeText', 'Offer Line on Product Cards'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block font-medium mb-1">{label}</label>
                        <input
                          value={draftTexts[key]}
                          onChange={(e) =>
                            setDraftTexts((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Group 2: Story & Trust */}
                <div className="bg-white border border-[#E6E2DA] p-5 space-y-4">
                  <h2 className="font-display text-xl text-[#111111]">Brand Story &amp; Trust Promise</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-medium mb-1">Story Eyebrow</label>
                      <input
                        value={draftTexts.storyEyebrow}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, storyEyebrow: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Story Heading</label>
                      <input
                        value={draftTexts.storyHeading}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, storyHeading: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Story Paragraph</label>
                      <textarea
                        rows={3}
                        value={draftTexts.storyBody}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, storyBody: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Trust 1 Title</label>
                      <input
                        value={draftTexts.trustOneTitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, trustOneTitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Trust 1 Description</label>
                      <input
                        value={draftTexts.trustOneBody}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, trustOneBody: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Trust 2 Title</label>
                      <input
                        value={draftTexts.trustTwoTitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, trustTwoTitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Trust 2 Description</label>
                      <input
                        value={draftTexts.trustTwoBody}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, trustTwoBody: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Trust 3 Title</label>
                      <input
                        value={draftTexts.trustThreeTitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, trustThreeTitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Trust 3 Description</label>
                      <input
                        value={draftTexts.trustThreeBody}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, trustThreeBody: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Group 3: Login, Checkout & Terms */}
                <div className="bg-white border border-[#E6E2DA] p-5 space-y-4">
                  <h2 className="font-display text-xl text-[#111111]">
                    Login, Checkout Gate &amp; Privacy Terms
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-medium mb-1">Login Heading</label>
                      <input
                        value={draftTexts.loginHeading}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, loginHeading: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Checkout Gate Title</label>
                      <input
                        value={draftTexts.checkoutGateTitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, checkoutGateTitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Login Side Tagline</label>
                      <textarea
                        rows={2}
                        value={draftTexts.loginSideTagline}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, loginSideTagline: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Login Subtitle</label>
                      <textarea
                        rows={2}
                        value={draftTexts.loginSubtitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, loginSubtitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Login Privacy Note</label>
                      <textarea
                        rows={2}
                        value={draftTexts.loginFooterNote}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, loginFooterNote: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Checkout Gate Subtitle</label>
                      <textarea
                        rows={2}
                        value={draftTexts.checkoutGateSubtitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, checkoutGateSubtitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Terms Heading</label>
                      <input
                        value={draftTexts.termsTitle}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, termsTitle: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Terms Checkbox Label</label>
                      <textarea
                        rows={2}
                        value={draftTexts.termsCheckboxLabel}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, termsCheckboxLabel: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Full Terms &amp; Conditions Text</label>
                      <textarea
                        rows={8}
                        value={draftTexts.termsBody}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, termsBody: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-xs leading-relaxed"
                      />
                    </div>
                  </div>
                </div>

                {/* Group 4: Footer */}
                <div className="bg-white border border-[#E6E2DA] p-5 space-y-4">
                  <h2 className="font-display text-xl text-[#111111]">Footer Text</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">Footer Description</label>
                      <textarea
                        rows={2}
                        value={draftTexts.footerDescription}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, footerDescription: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Copyright Line</label>
                      <input
                        value={draftTexts.footerCopyright}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, footerCopyright: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Footer Subline</label>
                      <input
                        value={draftTexts.footerSubline}
                        onChange={(e) =>
                          setDraftTexts((p) => ({ ...p, footerSubline: e.target.value }))
                        }
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingTexts}
                    className="px-6 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingTexts ? 'Saving...' : 'Save All Site Texts'}
                  </button>
                </div>
              </form>
            )}

            {/* COUPONS */}
            {tab === 'coupons' && (
              <div className="space-y-6 max-w-3xl">
                <div className="pb-5 border-b border-[#E6E2DA]">
                  <h1 className="font-display text-3xl font-semibold text-[#111111]">
                    Promotional Coupons
                  </h1>
                </div>

                <form
                  onSubmit={handleSaveCoupon}
                  className="bg-white border border-[#E6E2DA] p-5 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end text-xs"
                >
                  <div>
                    <label className="block font-medium mb-1">Code</label>
                    <input
                      required
                      value={cpCode}
                      onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                      placeholder="EID15"
                      className="w-full border border-[#E6E2DA] px-2.5 py-2 uppercase font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Type</label>
                    <select
                      value={cpType}
                      onChange={(e) => setCpType(e.target.value as 'percent' | 'flat')}
                      className="w-full border border-[#E6E2DA] px-2.5 py-2"
                    >
                      <option value="percent">% Off</option>
                      <option value="flat">Flat ₹ Off</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Value</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={cpValue}
                      onChange={(e) => setCpValue(e.target.value)}
                      className="w-full border border-[#E6E2DA] px-2.5 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Min Order (₹)</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={cpMin}
                      onChange={(e) => setCpMin(e.target.value)}
                      className="w-full border border-[#E6E2DA] px-2.5 py-2 tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="col-span-2 sm:col-span-1 py-2 bg-black text-white font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                  >
                    Save Code
                  </button>
                </form>

                <div className="bg-white border border-[#E6E2DA] divide-y divide-[#E6E2DA]">
                  {coupons.length === 0 ? (
                    <p className="p-6 text-sm text-[#5C564E]">No database coupons saved yet.</p>
                  ) : (
                    coupons.map((cp) => (
                      <div key={cp.code} className="p-4 flex items-center justify-between text-xs tabular-nums">
                        <div>
                          <span className="font-mono font-semibold text-sm text-[#111111]">
                            {cp.code}
                          </span>
                          <span className="text-[#5C564E] ml-2">
                            {cp.type === 'percent' ? `${cp.value}% off` : `${formatINR(cp.value)} off`} · Min {formatINR(cp.minOrder)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCouponAdmin(cp.code);
                            await loadAll();
                            showNotice('Coupon removed.');
                          }}
                          className="p-1.5 text-[#5C564E] hover:text-[#9E2A2B] cursor-pointer"
                          aria-label={`Delete coupon ${cp.code}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* STORE & PARTNER SETTINGS */}
            {tab === 'settings' && (
              <div className="space-y-8 max-w-3xl">
                <div className="pb-5 border-b border-[#E6E2DA]">
                  <h1 className="font-display text-3xl font-semibold text-[#111111]">
                    Store &amp; Partner Settings
                  </h1>
                </div>

                {/* Shareable Store Link Card (Always includes https:// so WhatsApp shows the rich preview card) */}
                <div className="bg-black text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] uppercase tracking-widest text-[#DFBE6F]">
                      WhatsApp &amp; Instagram Share Link
                    </p>
                    <p className="text-sm font-mono truncate">{STORE_SHARE_URL}</p>
                    <p className="text-[11px] text-white/70">
                      Always include <span className="text-[#DFBE6F] font-mono">https://</span> when pasting in WhatsApp so the Fashion 612 logo card and title preview appear automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyStoreLink}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#C9A24B] text-black text-xs font-semibold hover:bg-[#DFBE6F] transition-colors cursor-pointer shrink-0"
                  >
                    {copiedStoreLink ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>Copy Share Link</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Public Storefront Config */}
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-white border border-[#E6E2DA] p-6 space-y-5"
                >
                  <div>
                    <h2 className="font-display text-2xl text-[#111111]">
                      Partner Contacts, Social Media, UPI &amp; Shipping
                    </h2>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Leave any social media field blank to hide its icon and link completely from the website.
                    </p>
                  </div>

                  {/* Both Admin Partner Numbers */}
                  <div className="bg-[#F3F1EC] p-4 space-y-3 text-xs">
                    <p className="font-semibold text-[#111111]">
                      Both Partners&apos; WhatsApp / Phone Numbers
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium mb-1">Partner 1 Name</label>
                        <input
                          value={cfgP1Name}
                          onChange={(e) => setCfgP1Name(e.target.value)}
                          placeholder="Partner 1"
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Partner 1 WhatsApp / Phone</label>
                        <input
                          value={cfgP1Phone}
                          onChange={(e) => setCfgP1Phone(e.target.value)}
                          placeholder="919876543210"
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Partner 2 Name</label>
                        <input
                          value={cfgP2Name}
                          onChange={(e) => setCfgP2Name(e.target.value)}
                          placeholder="Partner 2"
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Partner 2 WhatsApp / Phone</label>
                        <input
                          value={cfgP2Phone}
                          onChange={(e) => setCfgP2Phone(e.target.value)}
                          placeholder="919XXXXXXXXX"
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Optional Social Media Profiles */}
                  <div className="border border-[#E6E2DA] p-4 space-y-3 text-xs">
                    <p className="font-semibold text-[#111111]">
                      Social Media Links (Optional — Blank fields stay hidden)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium mb-1">Instagram Handle or Profile URL</label>
                        <input
                          value={cfgIg}
                          onChange={(e) => setCfgIg(e.target.value)}
                          placeholder="Leave blank to hide Instagram"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Facebook Page URL</label>
                        <input
                          value={cfgFb}
                          onChange={(e) => setCfgFb(e.target.value)}
                          placeholder="Leave blank to hide Facebook"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">YouTube Channel URL</label>
                        <input
                          value={cfgYt}
                          onChange={(e) => setCfgYt(e.target.value)}
                          placeholder="Leave blank to hide YouTube"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium mb-1">Other Label</label>
                          <input
                            value={cfgOtherLabel}
                            onChange={(e) => setCfgOtherLabel(e.target.value)}
                            placeholder="e.g., Telegram"
                            className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-medium mb-1">Other URL</label>
                          <input
                            value={cfgOtherUrl}
                            onChange={(e) => setCfgOtherUrl(e.target.value)}
                            placeholder="https://..."
                            className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-medium mb-1">Default Business WhatsApp Number</label>
                      <input
                        value={cfgWa}
                        onChange={(e) => setCfgWa(e.target.value)}
                        placeholder="919876543210"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">UPI ID (for Pre-paid Orders)</label>
                      <input
                        value={cfgUpi}
                        onChange={(e) => setCfgUpi(e.target.value)}
                        placeholder="fashion612@upi"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Shipping Fee (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={cfgShipFee}
                        onChange={(e) => setCfgShipFee(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Free Shipping Above (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={cfgFreeMin}
                        onChange={(e) => setCfgFreeMin(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="text-xs">
                    <label className="block font-medium mb-1">Top Announcement Banner</label>
                    <input
                      value={cfgAnnounce}
                      onChange={(e) => setCfgAnnounce(e.target.value)}
                      maxLength={160}
                      className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                  >
                    Save Store Details
                  </button>
                </form>

                {/* Partner Split */}
                <form
                  onSubmit={handleSavePartnerSettings}
                  className="bg-white border border-[#E6E2DA] p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl text-[#111111]">
                    Two-Partner Profit Split
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <input
                      placeholder="Partner 1 Name"
                      value={partners.partnerOneName}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerOneName: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Partner 1 Email"
                      value={partners.partnerOneEmail}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerOneEmail: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Partner 1 Phone"
                      value={partners.partnerOnePhone || ''}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerOnePhone: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={partners.partnerOneSplit}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setPartners((p) => ({
                          ...p,
                          partnerOneSplit: v,
                          partnerTwoSplit: 100 - v,
                        }));
                      }}
                      className="border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                    />
                    <input
                      placeholder="Partner 2 Name"
                      value={partners.partnerTwoName}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerTwoName: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Partner 2 Email"
                      value={partners.partnerTwoEmail}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerTwoEmail: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Partner 2 Phone"
                      value={partners.partnerTwoPhone || ''}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerTwoPhone: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums"
                    />
                    <input
                      readOnly
                      value={`${partners.partnerTwoSplit}%`}
                      className="border border-[#E6E2DA] bg-[#F3F1EC] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                  >
                    Save Split
                  </button>
                </form>

                {/* Partner Admin Invites */}
                <div className="bg-white border border-[#E6E2DA] p-6 space-y-4">
                  <h2 className="font-display text-2xl text-[#111111]">
                    Authorized Partner Admins
                  </h2>
                  <p className="text-xs text-[#5C564E]">
                    Invite your second partner's Google email below. Once they sign in with Google, they automatically unlock full Partner Admin access.
                  </p>

                  <form onSubmit={handleInvitePartner} className="flex flex-col sm:flex-row gap-2 text-xs">
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="partner2@gmail.com"
                      className="flex-1 border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                    <input
                      value={inviteLabel}
                      onChange={(e) => setInviteLabel(e.target.value)}
                      placeholder="Partner 2"
                      className="sm:w-36 border border-[#E6E2DA] px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-black text-white font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Invite</span>
                    </button>
                  </form>

                  <div className="divide-y divide-[#E6E2DA] text-xs">
                    <div className="py-2.5 flex justify-between">
                      <span>{PRIMARY_ADMIN_EMAIL}</span>
                      <span className="text-[#A68232] font-medium">Primary Partner</span>
                    </div>
                    {admins
                      .filter((a) => a.email !== PRIMARY_ADMIN_EMAIL)
                      .map((a) => (
                        <div key={a.uid} className="py-2.5 flex justify-between">
                          <span>{a.email}</span>
                          <span className="text-[#2D6A4F]">{a.label} · Active</span>
                        </div>
                      ))}
                    {invites.map((inv) => (
                      <div key={inv.id} className="py-2.5 flex items-center justify-between">
                        <span>
                          {inv.email} <span className="text-[#5C564E]">({inv.label} · Pending login)</span>
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deletePartnerInvite(inv.id);
                            await loadAll();
                            showNotice('Invite removed.');
                          }}
                          className="text-[#9E2A2B] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
