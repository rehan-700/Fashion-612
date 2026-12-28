import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  ImagePlus,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Truck,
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
  InventoryLog,
  Order,
  OrderFinancial,
  OrderStatus,
  PartnerInvite,
  PartnerSettings,
  PaymentStatus,
  Product,
  ProductCategory,
  ProductColorOption,
  ProductCost,
  ProductStatus,
  ProductVariant,
  RefundStatus,
  ReturnStatus,
  SourcingMethod,
  StoreCategory,
  StorePublicConfig,
  StoreSiteTexts,
  SupplierFulfilmentStatus,
  UserProfile,
} from '../types';
import {
  addDaysToIsoDate,
  buildWhatsAppDirectUrl,
  buildWhatsAppStatusUrl,
  calculatePartnerSplit,
  cleanRealPhone,
  computeProductDeliveryInfo,
  formatFriendlyError,
  formatIndianPhoneDisplay,
  formatINR,
  formatWhatsAppDigits,
  generateTrackingCode,
  getTodayISTIso,
  isCouponExpired,
  isCouponLimitReached,
  isValidIsoDate,
  MAX_PRODUCT_SIZES,
  normalizeCategoryName,
  parseManualSizes,
  resolveCategoryNames,
  slugifyCategoryId,
  slugifyProductId,
} from '../utils/commerce';
import {
  buildDefaultVariants,
  buildVariantId,
  computeVariantAvailable,
  getNormalizedColorOptions,
  getOrderStatusLabel,
  getProductColors,
  getProductStatus,
  getResolvedVariants,
  isLegacyTestProduct,
  isLightSwatchHex,
  isLowStock,
  isRevenueEligibleOrder,
  normalizeHexColor,
  suggestColorHex,
} from '../utils/inventory';
import { getRazorpayGatewayStatus } from '../utils/payment';
import {
  compressGalleryImages,
  compressProductImage,
} from '../utils/imageUpload';
import {
  exportCustomersToExcel,
  exportFullReportToExcel,
  exportOrdersToExcel,
  exportProductsToExcel,
  exportTrackingAndOrdersToExcel,
} from '../utils/exportExcel';
import { BulkUploadPanel } from './BulkUploadPanel';
import {
  adjustVariantStockAdmin,
  approveReturnRestockAdmin,
  createPartnerInvite,
  deleteCategoryAdmin,
  deleteCouponAdmin,
  deletePartnerInvite,
  deleteProductAdmin,
  duplicateProductAdmin,
  fetchAdminsList,
  fetchAllCouponsAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchAllUsersAdmin,
  fetchInventoryLogsAdmin,
  fetchOrderFinancialsAdmin,
  fetchPartnerInvites,
  fetchPartnerSettings,
  fetchProductCostsAdmin,
  fetchProductGallery,
  fetchPublicCategories,
  formatOrderDate,
  removeAdminMember,
  saveCategoryAdmin,
  saveCouponAdmin,
  saveOrderFinancialAdmin,
  savePartnerSettings,
  saveProductAdmin,
  saveProductGalleryAdmin,
  saveSiteTexts,
  saveStorePublicConfig,
  seedStarterCatalogAdmin,
  setProductStatusAdmin,
  syncPartnerContactOnProducts,
  toggleProductOOSAdmin,
  updateCategoryImageOnlyAdmin,
  updateOrderAdmin,
  updateProductDeliveryAdmin,
  updateProductImagesOnlyAdmin,
} from '../services/store';
import {
  isBase64ImageUrl,
  isValidCloudinaryCloudName,
  isValidCloudinaryPreset,
  resolveCloudinaryConfig,
  uploadImageToCloudinary,
} from '../utils/cloudinary';
import {
  buildMaintenanceUntilIso,
  getMaintenanceStatus,
  isoToDatetimeLocal,
} from '../utils/maintenance';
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
  | 'inventory'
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
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [financials, setFinancials] = useState<Record<string, OrderFinancial>>({});
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [invSearch, setInvSearch] = useState('');
  const [invStockDrafts, setInvStockDrafts] = useState<Record<string, string>>({});
  const [invBusyKey, setInvBusyKey] = useState<string | null>(null);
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
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);
  const [deletingCat, setDeletingCat] = useState(false);
  const [showInlineAddCat, setShowInlineAddCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatError, setInlineCatError] = useState('');
  const [prodSaveError, setProdSaveError] = useState('');
  const catFileInputRef = useRef<HTMLInputElement | null>(null);
  const updateCatFileInputRef = useRef<HTMLInputElement | null>(null);
  const [updatingCatTarget, setUpdatingCatTarget] = useState<{ id: string; name: string } | null>(null);

  // Admin ownership filter shared across Products, Orders & Customers
  const [adminFilter, setAdminFilter] = useState<'all' | 'partner1' | 'partner2'>('all');

  // Order filter
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'all'>('all');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [ordStatus, setOrdStatus] = useState<OrderStatus>('placed');
  const [ordPaymentStatus, setOrdPaymentStatus] = useState<PaymentStatus>('cod_pending');
  const [ordReturnStatus, setOrdReturnStatus] = useState<ReturnStatus>('none');
  const [ordRefundStatus, setOrdRefundStatus] = useState<RefundStatus>('none');
  const [ordSupplierStatus, setOrdSupplierStatus] = useState<SupplierFulfilmentStatus>('not_applicable');
  const [ordCourier, setOrdCourier] = useState('');
  const [ordTracking, setOrdTracking] = useState('');
  const [ordCost, setOrdCost] = useState('0');
  const [ordNote, setOrdNote] = useState('');
  const [ordError, setOrdError] = useState('');
  const [restockingOrderId, setRestockingOrderId] = useState<string | null>(null);

  // Product editor state
  const [showProdForm, setShowProdForm] = useState(false);
  const [editingProdIsNew, setEditingProdIsNew] = useState(true);
  const [prodId, setProdId] = useState('');
  const [prodCode, setProdCode] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Kurtis');
  const [prodDesc, setProdDesc] = useState('');
  const [prodFabric, setProdFabric] = useState('');
  const [prodCare, setProdCare] = useState('');
  const [prodSizeChart, setProdSizeChart] = useState('');
  const [prodPackContents, setProdPackContents] = useState('');
  const [prodDispatchTime, setProdDispatchTime] = useState('');
  const [prodMaxDeliveryDays, setProdMaxDeliveryDays] = useState('5');
  const [prodDeliveryMode, setProdDeliveryMode] = useState<'auto' | 'manual'>('auto');
  const [prodDeliveryDate, setProdDeliveryDate] = useState('');
  const [busyDeliveryId, setBusyDeliveryId] = useState<string | null>(null);
  const [prodReturnPolicy, setProdReturnPolicy] = useState('');
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [showMoreDetailsForm, setShowMoreDetailsForm] = useState(false);
  const [prodFitShape, setProdFitShape] = useState('');
  const [prodLength, setProdLength] = useState('');
  const [prodNeck, setProdNeck] = useState('');
  const [prodSleeveLength, setProdSleeveLength] = useState('');
  const [prodSleeveStyling, setProdSleeveStyling] = useState('');
  const [prodPattern, setProdPattern] = useState('');
  const [prodPrintType, setProdPrintType] = useState('');
  const [prodNetQty, setProdNetQty] = useState('');
  const [prodPockets, setProdPockets] = useState('');
  const [prodOccasion, setProdOccasion] = useState('');
  const [prodHemline, setProdHemline] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodCharacter, setProdCharacter] = useState('');
  const [prodGenericName, setProdGenericName] = useState('');
  const [prodOrigin, setProdOrigin] = useState('');
  const [prodColor, setProdColor] = useState('');
  const [prodColorsText, setProdColorsText] = useState('');
  const [prodColorOptions, setProdColorOptions] = useState<ProductColorOption[]>([
    { name: 'Standard', hex: '#C9A24B', active: true, sortOrder: 0 },
  ]);
  const [prodPrice, setProdPrice] = useState('1499');
  const [prodMrp, setProdMrp] = useState('2499');
  const [prodNotes, setProdNotes] = useState('');
  const [prodMeeshoCode, setProdMeeshoCode] = useState('');
  const [prodSupplierLink, setProdSupplierLink] = useState('');
  const [prodSourcingMethod, setProdSourcingMethod] = useState<SourcingMethod>('own');
  const [prodSupplierNotes, setProdSupplierNotes] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodSizes, setProdSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [sizeInputError, setSizeInputError] = useState('');
  const [prodVariants, setProdVariants] = useState<ProductVariant[]>([]);
  const [bulkColorStock, setBulkColorStock] = useState<Record<string, string>>({});
  const [prodManualOOS, setProdManualOOS] = useState(false);
  const [prodArchived, setProdArchived] = useState(false);
  const [prodGallery, setProdGallery] = useState<Array<{ id?: string; color: string; imageUrl: string }>>([]);
  const [activeGalleryColor, setActiveGalleryColor] = useState<string>('');
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [prodImgError, setProdImgError] = useState('');
  const [prodOwnerId, setProdOwnerId] = useState<'partner1' | 'partner2'>('partner1');
  const [prodBadge, setProdBadge] = useState('');
  const [prodFeatured, setProdFeatured] = useState(true);
  const [prodStatus, setProdStatus] = useState<ProductStatus>('draft');
  const [savingProd, setSavingProd] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<string | null>(null);
  const [busyAdminUid, setBusyAdminUid] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Coupon form
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'percent' | 'flat'>('percent');
  const [cpValue, setCpValue] = useState('10');
  const [cpMin, setCpMin] = useState('799');
  const [cpExpiresAt, setCpExpiresAt] = useState('');
  const [cpMaxUses, setCpMaxUses] = useState('');
  const [cpUsedCount, setCpUsedCount] = useState(0);
  const [cpProductIds, setCpProductIds] = useState<string[]>([]);
  const [cpProductSearch, setCpProductSearch] = useState('');
  const [cpActive, setCpActive] = useState(true);
  const [editingCouponCode, setEditingCouponCode] = useState<string | null>(null);

  // Store & partner settings form
  const [cfgWa, setCfgWa] = useState(storeConfig.whatsappNumber);
  const [cfgP1Name, setCfgP1Name] = useState(storeConfig.partnerOneName || 'Partner 1');
  const [cfgP1Phone, setCfgP1Phone] = useState(storeConfig.partnerOnePhone || '');
  const [cfgP2Name, setCfgP2Name] = useState(storeConfig.partnerTwoName || 'Partner 2');
  const [cfgP2Phone, setCfgP2Phone] = useState(storeConfig.partnerTwoPhone || '');
  const [cfgEmail, setCfgEmail] = useState(storeConfig.businessEmail || '');
  const [cfgCityAddress, setCfgCityAddress] = useState(storeConfig.cityAddress || '');
  const [cfgSupportHours, setCfgSupportHours] = useState(storeConfig.supportHours || '');
  const [cfgIg, setCfgIg] = useState(storeConfig.instagramHandle || '');
  const [cfgFb, setCfgFb] = useState(storeConfig.facebookUrl || '');
  const [cfgYt, setCfgYt] = useState(storeConfig.youtubeUrl || '');
  const [cfgOtherLabel, setCfgOtherLabel] = useState(storeConfig.otherSocialLabel || '');
  const [cfgOtherUrl, setCfgOtherUrl] = useState(storeConfig.otherSocialUrl || '');
  const [cfgUpi, setCfgUpi] = useState(storeConfig.upiId);
  const [cfgAnnounce, setCfgAnnounce] = useState(storeConfig.announcement || '');
  const [cfgShipFee, setCfgShipFee] = useState(String(storeConfig.shippingFee));
  const [cfgFreeMin, setCfgFreeMin] = useState(String(storeConfig.freeShippingThreshold));
  const [cfgCodEnabled, setCfgCodEnabled] = useState(storeConfig.codEnabled !== false);
  const [cfgMaintEnabled, setCfgMaintEnabled] = useState(Boolean(storeConfig.maintenanceEnabled));
  const [cfgMaintUntil, setCfgMaintUntil] = useState(storeConfig.maintenanceUntil || '');
  const [cfgMaintMsg, setCfgMaintMsg] = useState(storeConfig.maintenanceMessage || '');
  const [savingMaint, setSavingMaint] = useState(false);
  const [cfgCloudName, setCfgCloudName] = useState(storeConfig.cloudinaryCloudName || '');
  const [cfgUploadPreset, setCfgUploadPreset] = useState(storeConfig.cloudinaryUploadPreset || '');
  const [savingCloudinary, setSavingCloudinary] = useState(false);
  const [migratingImages, setMigratingImages] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState('');
  const [migrationError, setMigrationError] = useState('');
  const [cfgError, setCfgError] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);
  const razorpayStatus = getRazorpayGatewayStatus(storeConfig);
  const activeCloudinary = resolveCloudinaryConfig({
    cloudinaryCloudName: cfgCloudName || storeConfig.cloudinaryCloudName,
    cloudinaryUploadPreset: cfgUploadPreset || storeConfig.cloudinaryUploadPreset,
  });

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
      const [prods, catList, costMap, ords, finMap, userList, cps, ptSettings, admList, invList, logsList] =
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
          fetchInventoryLogsAdmin(150),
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
      setInventoryLogs(logsList);
    } finally {
      setLoading(false);
    }
  };

  const availableCategories = resolveCategoryNames(
    CATEGORIES,
    customCategories,
    products.map((p) => p.category),
    storeConfig.hiddenCategories || []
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
      const compressed = await compressProductImage(file, 260_000);
      const cloudCfg = resolveCloudinaryConfig(storeConfig);
      if (cloudCfg.configured) {
        const secureUrl = await uploadImageToCloudinary(compressed, cloudCfg, {
          folder: 'fashion612/categories',
        });
        setNewCatImage(secureUrl);
      } else {
        setNewCatImage(compressed);
      }
    } catch (err) {
      setCatError(formatFriendlyError(err, 'Could not process image.'));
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
      const compressed = await compressProductImage(file, 260_000);
      const cloudCfg = resolveCloudinaryConfig(storeConfig);
      const finalUrl = cloudCfg.configured
        ? await uploadImageToCloudinary(compressed, cloudCfg, {
            folder: 'fashion612/categories',
          })
        : compressed;
      await saveCategoryAdmin(target.name, finalUrl, 100, target.id);
      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      showNotice(`Updated photo for "${target.name}".`);
    } catch (err) {
      setCatError(formatFriendlyError(err, 'Could not update category photo.'));
    } finally {
      setUploadingCatImg(false);
    }
  };

  const unhideCategoryIfNeeded = async (cleanName: string) => {
    const lower = cleanName.toLowerCase();
    const curHidden = storeConfig.hiddenCategories || [];
    if (!curHidden.includes(lower)) return;
    const nextHidden = curHidden.filter((h) => h !== lower);
    const updatedCfg: StorePublicConfig = { ...storeConfig, hiddenCategories: nextHidden };
    await saveStorePublicConfig(updatedCfg);
    onStoreConfigChanged(updatedCfg);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeCategoryName(newCatName);
    if (clean.length < 2) {
      setCatError('Category name must be at least 2 characters.');
      return;
    }
    if (availableCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCatError(`Category "${clean}" already exists.`);
      return;
    }
    setSavingCat(true);
    setCatError('');
    try {
      await unhideCategoryIfNeeded(clean);
      await saveCategoryAdmin(clean, newCatImage, availableCategories.length + 1);
      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      setNewCatName('');
      setNewCatImage('');
      showNotice(`Category "${clean}" added to storefront.`);
    } catch (err) {
      setCatError(formatFriendlyError(err, 'Could not save category.'));
    } finally {
      setSavingCat(false);
    }
  };

  const handleQuickAddCategoryInProduct = async () => {
    const clean = normalizeCategoryName(inlineCatName);
    if (clean.length < 2) {
      setInlineCatError('Enter at least 2 characters for the category name.');
      return;
    }
    const existingMatch = availableCategories.find(
      (c) => c.toLowerCase() === clean.toLowerCase()
    );
    if (existingMatch) {
      setProdCategory(existingMatch);
      setInlineCatName('');
      setInlineCatError('');
      setShowInlineAddCat(false);
      showNotice(`Selected existing category "${existingMatch}".`);
      return;
    }
    setSavingCat(true);
    setInlineCatError('');
    try {
      await unhideCategoryIfNeeded(clean);
      await saveCategoryAdmin(clean, '', availableCategories.length + 1);
      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      setProdCategory(clean);
      setInlineCatName('');
      setShowInlineAddCat(false);
      showNotice(`Category "${clean}" added & selected.`);
    } catch (err) {
      setInlineCatError(formatFriendlyError(err, 'Could not add category.'));
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (name: string, customDocId?: string) => {
    const usedCount = products.filter(
      (p) => (p.category || '').toLowerCase() === name.toLowerCase()
    ).length;
    if (usedCount > 0) {
      setCatError(`Cannot delete "${name}" while ${usedCount} product(s) use it. Move or delete those products first.`);
      setConfirmDeleteCat(null);
      return;
    }
    setDeletingCat(true);
    setCatError('');
    try {
      const lower = normalizeCategoryName(name).toLowerCase();
      const isDefault = CATEGORIES.some((d) => d.toLowerCase() === lower);

      // Delete Firestore category document if one exists (custom or overridden built-in photo doc)
      if (customDocId) {
        await deleteCategoryAdmin(customDocId);
      }

      // If it is a built-in category, record it in hiddenCategories so it never reappears on reload
      if (isDefault) {
        const curHidden = storeConfig.hiddenCategories || [];
        const nextHidden = Array.from(new Set([...curHidden, lower]));
        const updatedCfg: StorePublicConfig = { ...storeConfig, hiddenCategories: nextHidden };
        await saveStorePublicConfig(updatedCfg);
        onStoreConfigChanged(updatedCfg);
      }

      const updated = await fetchPublicCategories();
      setCustomCategories(updated);
      onCategoriesChanged(updated);
      setConfirmDeleteCat(null);
      showNotice(`Category "${name}" deleted.`);
    } catch (err) {
      setCatError(formatFriendlyError(err, 'Could not remove category.'));
    } finally {
      setDeletingCat(false);
    }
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
    setCfgEmail(storeConfig.businessEmail || '');
    setCfgCityAddress(storeConfig.cityAddress || '');
    setCfgSupportHours(storeConfig.supportHours || '');
    setCfgIg(storeConfig.instagramHandle || '');
    setCfgFb(storeConfig.facebookUrl || '');
    setCfgYt(storeConfig.youtubeUrl || '');
    setCfgOtherLabel(storeConfig.otherSocialLabel || '');
    setCfgOtherUrl(storeConfig.otherSocialUrl || '');
    setCfgUpi(storeConfig.upiId);
    setCfgAnnounce(storeConfig.announcement || '');
    setCfgShipFee(String(storeConfig.shippingFee));
    setCfgFreeMin(String(storeConfig.freeShippingThreshold));
    setCfgCodEnabled(storeConfig.codEnabled !== false);
    setCfgMaintEnabled(Boolean(storeConfig.maintenanceEnabled));
    setCfgMaintUntil(storeConfig.maintenanceUntil || '');
    setCfgMaintMsg(storeConfig.maintenanceMessage || '');
    setCfgCloudName(storeConfig.cloudinaryCloudName || '');
    setCfgUploadPreset(storeConfig.cloudinaryUploadPreset || '');
  }, [storeConfig]);

  // Derived KPI metrics (strictly exclude cancelled, returned, failed & refunded orders)
  const revenueOrders = orders.filter((o) => isRevenueEligibleOrder(o));
  const pendingOrders = orders.filter(
    (o) => o.status === 'placed' || o.status === 'pending' || o.status === 'confirmed' || o.status === 'processing'
  );
  const totalRevenue = revenueOrders.reduce((s, o) => s + o.total, 0);

  const totalProfit = revenueOrders.reduce((sum, order) => {
    const fin = financials[order.id];
    if (fin) return sum + fin.netProfit;
    const estCost = order.items.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    return sum + (order.total - order.shippingFee - estCost);
  }, 0);

  const allVariantRows = products.flatMap((p) => {
    const variants = getResolvedVariants(p);
    return variants.map((v) => ({ product: p, variant: v, available: computeVariantAvailable(v) }));
  });
  const lowStockCount = allVariantRows.filter(
    (r) => !r.product.archived && !r.product.manualOutOfStock && isLowStock(r.available, r.variant.lowStockThreshold ?? 5)
  ).length;
  const oosProductsCount = products.filter(
    (p) => !p.archived && (p.manualOutOfStock || p.stock <= 0)
  ).length;

  const orderStatusCounts = orders.reduce<Record<string, number>>((acc, o) => {
    const key = o.status === 'pending' ? 'placed' : o.status;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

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
    setProdCode('');
    setProdSku(`F612-${Math.floor(100 + Math.random() * 900)}`);
    setProdName('');
    setProdCategory(availableCategories[0] || 'Kurtis');
    setProdDesc('');
    setProdFabric('');
    setProdCare('');
    setProdSizeChart('');
    setProdPackContents('');
    setProdDispatchTime('');
    setProdMaxDeliveryDays('5');
    setProdDeliveryMode('auto');
    setProdDeliveryDate(addDaysToIsoDate(getTodayISTIso(), 5));
    setProdReturnPolicy('');
    setProdFitShape('');
    setProdLength('');
    setProdNeck('');
    setProdSleeveLength('');
    setProdSleeveStyling('');
    setProdPattern('');
    setProdPrintType('');
    setProdNetQty('');
    setProdPockets('');
    setProdOccasion('');
    setProdHemline('');
    setProdBrand('');
    setProdCharacter('');
    setProdGenericName('');
    setProdOrigin('India');
    setShowMoreDetailsForm(false);
    setShowBulkUpload(false);
    setProdColor('');
    setProdColorsText('');
    setProdColorOptions([{ name: 'Standard', hex: '#C9A24B', active: true, sortOrder: 0 }]);
    setProdPrice('1499');
    setProdMrp('2499');
    setProdNotes('');
    setProdMeeshoCode('');
    setProdSupplierLink('');
    setProdSourcingMethod('own');
    setProdSupplierNotes('');
    setProdStock('10');
    setProdSizes(['S', 'M', 'L', 'XL']);
    setCustomSizeInput('');
    setSizeInputError('');
    setProdVariants(buildDefaultVariants(['S', 'M', 'L', 'XL'], ['Standard'], 10));
    setBulkColorStock({});
    setProdManualOOS(false);
    setProdArchived(false);
    setProdGallery([]);
    setActiveGalleryColor('');
    setLoadingGallery(false);
    setProdImgError('');
    setProdSaveError('');
    setInlineCatError('');
    setProdOwnerId(defaultOwner);
    setProdBadge('New Arrival');
    setProdFeatured(true);
    setProdStatus('draft');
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
    const colorsList = getProductColors(p);
    setEditingProdIsNew(false);
    setProdId(p.id);
    setProdCode(p.productCode || '');
    setProdSku(p.sku);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdDesc(p.description || '');
    setProdFabric(p.fabric || '');
    setProdCare(p.care || '');
    setProdSizeChart(p.sizeChart || '');
    setProdPackContents(p.packContents || '');
    setProdDispatchTime(p.dispatchTime || '');
    const initDays = p.maxDeliveryDays && p.maxDeliveryDays >= 1 ? p.maxDeliveryDays : 0;
    setProdMaxDeliveryDays(initDays ? String(initDays) : '');
    setProdDeliveryMode(p.deliveryMode === 'manual' ? 'manual' : 'auto');
    setProdDeliveryDate(
      isValidIsoDate(p.deliveryDate)
        ? p.deliveryDate
        : initDays
        ? addDaysToIsoDate(getTodayISTIso(), initDays)
        : ''
    );
    setProdReturnPolicy(p.returnPolicy || '');
    setProdFitShape(p.fitShape || '');
    setProdLength(p.length || '');
    setProdNeck(p.neck || '');
    setProdSleeveLength(p.sleeveLength || '');
    setProdSleeveStyling(p.sleeveStyling || '');
    setProdPattern(p.pattern || '');
    setProdPrintType(p.printOrPatternType || '');
    setProdNetQty(p.netQuantity || '');
    setProdPockets(p.numberOfPockets || '');
    setProdOccasion(p.occasion || '');
    setProdHemline(p.hemline || '');
    setProdBrand(p.brand || '');
    setProdCharacter(p.character || '');
    setProdGenericName(p.genericName || '');
    setProdOrigin(p.countryOfOrigin || '');
    setShowMoreDetailsForm(
      Boolean(
        p.fitShape || p.length || p.neck || p.sleeveLength || p.sleeveStyling ||
        p.pattern || p.printOrPatternType || p.netQuantity || p.numberOfPockets ||
        p.occasion || p.hemline || p.brand || p.character || p.genericName || p.countryOfOrigin
      )
    );
    setShowBulkUpload(false);
    const normColorOpts = getNormalizedColorOptions(p);
    setProdColorOptions(normColorOpts);
    setProdColor(p.color || colorsList[0] || '');
    setProdColorsText(
      normColorOpts
        .map((opt) => opt.name)
        .filter((x) => x && x !== 'Standard')
        .join(', ')
    );
    setProdPrice(String(p.price));
    setProdMrp(String(p.mrp));
    setProdNotes(c?.internalNotes || '');
    setProdMeeshoCode(c?.meeshoProductCode || '');
    setProdSupplierLink(c?.supplierLink || '');
    setProdSourcingMethod(c?.sourcingMethod === 'meesho' ? 'meesho' : 'own');
    setProdSupplierNotes(c?.supplierNotes || '');
    setProdStock(String(p.stock));
    setProdSizes(p.sizes);
    setCustomSizeInput('');
    setSizeInputError('');
    setProdVariants(getResolvedVariants(p));
    setBulkColorStock({});
    setProdManualOOS(Boolean(p.manualOutOfStock));
    setProdArchived(Boolean(p.archived));
    const initColor = colorsList[0] === 'Standard' ? '' : (colorsList[0] || '');
    setActiveGalleryColor(initColor);
    setProdGallery(existingGallery.map((url) => ({ color: initColor, imageUrl: url })));
    setLoadingGallery(true);
    fetchProductGallery(p.id)
      .then((docs) => {
        if (docs.length > 0) {
          setProdGallery(docs.map((d) => ({ id: d.id, color: d.color, imageUrl: d.imageUrl })));
        }
      })
      .finally(() => setLoadingGallery(false));
    setProdImgError('');
    setProdSaveError('');
    setInlineCatError('');
    setProdOwnerId(p.uploadedByAdminId === 'partner2' ? 'partner2' : 'partner1');
    setProdBadge(p.badge || '');
    setProdFeatured(p.featured);
    setProdStatus(getProductStatus(p));
    setShowProdForm(true);
  };

  const syncColorOptionsState = (next: ProductColorOption[]) => {
    const ordered = next.map((opt, idx) => ({ ...opt, sortOrder: idx }));
    setProdColorOptions(ordered);
    const nonEmptyNames = ordered.map((o) => o.name.trim()).filter(Boolean);
    setProdColorsText(nonEmptyNames.filter((x) => x !== 'Standard').join(', '));
    setProdColor(nonEmptyNames[0] || '');
    return ordered;
  };

  const handleAddColorRow = () => {
    setProdColorOptions((prev) => {
      // Replace lone placeholder "Standard" seamlessly if admin starts adding real colours
      if (prev.length === 1 && prev[0].name.trim().toLowerCase() === 'standard') {
        return [{ name: '', hex: '#8B8B8B', active: true, sortOrder: 0 }];
      }
      return [
        ...prev,
        { name: '', hex: '#8B8B8B', active: true, sortOrder: prev.length },
      ];
    });
  };

  const handleUpdateColorRow = (
    idx: number,
    patch: Partial<ProductColorOption> & { name?: string }
  ) => {
    const current = prodColorOptions[idx];
    if (!current) return;
    const oldName = current.name.trim();
    const nextOpt: ProductColorOption = { ...current, ...patch };
    if (patch.name !== undefined && patch.hex === undefined) {
      // Auto-suggest swatch hex when typing colour name if current hex is default/unset or matches previous auto-suggest
      const prevSuggested = suggestColorHex(oldName);
      if (
        !current.hex ||
        current.hex.toUpperCase() === '#8B8B8B' ||
        current.hex.toUpperCase() === prevSuggested.toUpperCase()
      ) {
        nextOpt.hex = suggestColorHex(patch.name);
      }
    }
    const nextList = prodColorOptions.map((item, i) => (i === idx ? nextOpt : item));
    syncColorOptionsState(nextList);

    // Keep gallery photo tags and variant stock matrix synced when renaming a colour
    if (patch.name !== undefined) {
      const newName = patch.name.trim();
      if (oldName && newName && oldName.toLowerCase() !== newName.toLowerCase()) {
        setProdGallery((prev) =>
          prev.map((g) =>
            g.color.trim().toLowerCase() === oldName.toLowerCase()
              ? { ...g, color: newName }
              : g
          )
        );
        setProdVariants((prev) =>
          prev.map((v) =>
            v.color.trim().toLowerCase() === oldName.toLowerCase()
              ? { ...v, color: newName, variantId: buildVariantId(v.size, newName) }
              : v
          )
        );
        if (activeGalleryColor.trim().toLowerCase() === oldName.toLowerCase()) {
          setActiveGalleryColor(newName);
        }
      }
    }
  };

  const handleMoveColorRow = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= prodColorOptions.length) return;
    const copy = [...prodColorOptions];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    syncColorOptionsState(copy);
  };

  const handleRemoveColorRow = (idx: number) => {
    if (prodColorOptions.length <= 1) {
      syncColorOptionsState([{ name: 'Standard', hex: '#C9A24B', active: true, sortOrder: 0 }]);
      return;
    }
    const removedName = prodColorOptions[idx]?.name.trim().toLowerCase() || '';
    const nextList = prodColorOptions.filter((_, i) => i !== idx);
    syncColorOptionsState(nextList);
    if (removedName && activeGalleryColor.trim().toLowerCase() === removedName) {
      setActiveGalleryColor(nextList[0]?.name.trim() || '');
    }
  };

  const handleRegenerateVariants = () => {
    const optionColors = prodColorOptions
      .map((o) => o.name.trim())
      .filter(Boolean);
    const colors = optionColors.length > 0 ? optionColors : ['Standard'];
    const sizes = prodSizes.length > 0 ? prodSizes : ['Free Size'];
    const fresh = buildDefaultVariants(sizes, colors, Number(prodStock) || 0).map((nv) => {
      const existing = prodVariants.find((ev) => ev.variantId === nv.variantId);
      return existing ? { ...existing, size: nv.size, color: nv.color } : nv;
    });
    setProdVariants(fresh);
  };

  const getDraftVariant = (color: string, size: string): ProductVariant => {
    const id = buildVariantId(size, color);
    const found = prodVariants.find((v) => v.variantId === id);
    if (found) return found;
    return {
      variantId: id,
      size,
      color,
      physicalStock: 0,
      reservedStock: 0,
      manualOutOfStock: false,
      lowStockThreshold: 5,
    };
  };

  const syncTotalStockFromVariants = (nextVariants: ProductVariant[]) => {
    const validColors = new Set(
      prodColorOptions
        .map((o) => o.name.trim().toLowerCase())
        .filter(Boolean)
    );
    const validSizes = new Set(
      (prodSizes.length > 0 ? prodSizes : ['Free Size']).map((s) => s.trim().toLowerCase())
    );
    const totalAvail = nextVariants
      .filter((v) => {
        const cMatch = validColors.size === 0 || validColors.has(v.color.trim().toLowerCase());
        const sMatch = validSizes.has(v.size.trim().toLowerCase());
        return cMatch && sMatch;
      })
      .reduce((sum, v) => sum + computeVariantAvailable(v), 0);
    setProdStock(String(totalAvail));
  };

  const handleSetVariantStock = (color: string, size: string, nextPhysical: number) => {
    const safeVal = Math.max(0, Math.min(100000, Math.round(nextPhysical || 0)));
    const id = buildVariantId(size, color);
    setProdVariants((prev) => {
      const exists = prev.some((v) => v.variantId === id);
      const next = exists
        ? prev.map((v) =>
            v.variantId === id
              ? {
                  ...v,
                  size,
                  color,
                  physicalStock: safeVal,
                  ...(safeVal > 0 ? { manualOutOfStock: false } : {}),
                }
              : v
          )
        : [
            ...prev,
            {
              variantId: id,
              size,
              color,
              physicalStock: safeVal,
              reservedStock: 0,
              manualOutOfStock: false,
              lowStockThreshold: 5,
            },
          ];
      syncTotalStockFromVariants(next);
      return next;
    });
  };

  const handleApplyBulkStockForColor = (color: string, qty: number) => {
    const safeVal = Math.max(0, Math.min(100000, Math.round(qty || 0)));
    const sizes = prodSizes.length > 0 ? prodSizes : ['Free Size'];
    setProdVariants((prev) => {
      let next = [...prev];
      for (const size of sizes) {
        const id = buildVariantId(size, color);
        const idx = next.findIndex((v) => v.variantId === id);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            size,
            color,
            physicalStock: safeVal,
            ...(safeVal > 0 ? { manualOutOfStock: false } : {}),
          };
        } else {
          next.push({
            variantId: id,
            size,
            color,
            physicalStock: safeVal,
            reservedStock: 0,
            manualOutOfStock: false,
            lowStockThreshold: 5,
          });
        }
      }
      syncTotalStockFromVariants(next);
      return next;
    });
  };

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingImgs(true);
    setProdImgError('');
    try {
      const { dataUrls, errors } = await compressGalleryImages(files);
      const cloudCfg = resolveCloudinaryConfig(storeConfig);
      if (dataUrls.length > 0) {
        const tagColor = activeGalleryColor.trim();
        const uploadedUrls: string[] = [];
        for (let i = 0; i < dataUrls.length; i += 1) {
          if (cloudCfg.configured) {
            try {
              const secureUrl = await uploadImageToCloudinary(dataUrls[i], cloudCfg, {
                folder: 'fashion612/products',
              });
              uploadedUrls.push(secureUrl);
            } catch (uploadErr) {
              setProdImgError(
                uploadErr instanceof Error
                  ? uploadErr.message
                  : 'Cloudinary upload failed. Check Settings -> Fast Image Hosting.'
              );
              break;
            }
          } else {
            uploadedUrls.push(dataUrls[i]);
          }
        }
        if (uploadedUrls.length > 0) {
          setProdGallery((prev) => [
            ...prev,
            ...uploadedUrls.map((url) => ({ color: tagColor, imageUrl: url })),
          ]);
          if (cloudCfg.configured) {
            showNotice(`Uploaded ${uploadedUrls.length} photo(s) to Cloudinary.`);
          }
        }
      }
      if (errors.length > 0) {
        setProdImgError(errors[0]);
      }
    } finally {
      setUploadingImgs(false);
    }
  };

  const handleSetCoverImage = (idx: number) => {
    setProdGallery((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const chosen = prev[idx];
      return [chosen, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleRemoveImage = (idx: number) => {
    setProdGallery((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleChangeImageColor = (idx: number, nextColor: string) => {
    setProdGallery((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, color: nextColor } : item))
    );
  };

  const handleSetMainForColor = (idx: number) => {
    setProdGallery((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const chosen = prev[idx];
      return [chosen, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProdImgError('');
    setProdSaveError('');

    const cleanName = prodName.trim();
    const cleanSku = prodSku.trim();
    const cleanDesc = prodDesc.trim();
    const priceNum = Math.round(Number(prodPrice));
    const mrpNum = Math.round(Number(prodMrp) || priceNum);
    const stockNum = Math.round(Number(prodStock) || 0);

    if (cleanName.length < 2 || cleanName.length > 120) {
      setProdSaveError('Product name must be between 2 and 120 characters.');
      return;
    }
    if (cleanSku.length < 2 || cleanSku.length > 32) {
      setProdSaveError('SKU must be between 2 and 32 characters.');
      return;
    }
    if (cleanDesc.length > 0 && cleanDesc.length < 2) {
      setProdSaveError('Description must be at least 2 characters (or leave it blank to use the default text).');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 1 || priceNum > 500000) {
      setProdSaveError('Selling Price must be between ₹1 and ₹5,00,000.');
      return;
    }
    if (!Number.isFinite(mrpNum) || mrpNum < priceNum || mrpNum > 1000000) {
      setProdSaveError('MRP must be at least the Selling Price and no more than ₹10,00,000.');
      return;
    }
    if (!Number.isFinite(stockNum) || stockNum < 0 || stockNum > 100000) {
      setProdSaveError('Stock Qty must be between 0 and 1,00,000.');
      return;
    }
    if (prodGallery.length < 1) {
      setProdImgError('Please upload at least 1 photo from your Gallery or Files.');
      setProdSaveError('Please upload at least 1 product photo before saving.');
      return;
    }

    const ownerInfo = getPartnerInfo(prodOwnerId);
    const id = editingProdIsNew ? slugifyProductId(cleanName) : prodId;

    // Validate & normalize structured colour options
    const seenColorKeys = new Set<string>();
    const cleanColorOptions: ProductColorOption[] = [];
    for (let i = 0; i < prodColorOptions.length; i += 1) {
      const raw = prodColorOptions[i];
      const nameTrim = (raw.name || '').trim().slice(0, 60);
      if (!nameTrim) {
        if (prodColorOptions.length > 1) {
          setProdSaveError(`Colour #${i + 1} needs a name (or remove that row).`);
          return;
        }
        continue;
      }
      const key = nameTrim.toLowerCase();
      if (seenColorKeys.has(key)) {
        setProdSaveError(`Duplicate colour name "${nameTrim}". Please use unique colour names.`);
        return;
      }
      seenColorKeys.add(key);
      const overridePrice =
        typeof raw.price === 'number' && Number.isFinite(raw.price) && raw.price > 0
          ? Math.round(raw.price)
          : undefined;
      cleanColorOptions.push({
        name: nameTrim,
        hex: normalizeHexColor(raw.hex, nameTrim),
        active: raw.active !== false,
        sortOrder: cleanColorOptions.length,
        ...(overridePrice ? { price: overridePrice } : {}),
        ...(raw.imageUrl && !raw.imageUrl.startsWith('data:') ? { imageUrl: raw.imageUrl } : {}),
      });
    }
    if (cleanColorOptions.length === 0) {
      cleanColorOptions.push({ name: 'Standard', hex: '#C9A24B', active: true, sortOrder: 0 });
    }
    const allColorNames = cleanColorOptions.map((c) => c.name);
    const activeColorNames = cleanColorOptions.filter((c) => c.active !== false).map((c) => c.name);
    if (activeColorNames.length === 0) {
      setProdSaveError('Keep at least 1 colour Active so customers can order this product.');
      return;
    }
    const cleanSizes = prodSizes.length > 0 ? prodSizes.slice(0, MAX_PRODUCT_SIZES) : ['Free Size'];
    const hasExistingMatrix = !editingProdIsNew && prodVariants.length > 0;
    const mergedVariants = buildDefaultVariants(cleanSizes, allColorNames, stockNum).map((nv) => {
      const existing = prodVariants.find((ev) => ev.variantId === nv.variantId);
      if (existing) {
        return { ...existing, size: nv.size, color: nv.color };
      }
      // On existing products with a saved variant matrix, keep any untouched new colour/size at 0
      // (matching what the Stock by Colour & Size table displays) rather than silently taking remainder math.
      return hasExistingMatrix ? { ...nv, physicalStock: 0 } : nv;
    });
    const finalVariants = mergedVariants.length > 0 ? mergedVariants : buildDefaultVariants(cleanSizes, allColorNames, stockNum);
    const totalAvailable = finalVariants.reduce((sum, v) => sum + computeVariantAvailable(v), 0);

    const firstActiveColorKey = (activeColorNames[0] || '').trim().toLowerCase();
    const firstActiveColorPhoto = firstActiveColorKey
      ? prodGallery.find((g) => (g.color || '').trim().toLowerCase() === firstActiveColorKey)
      : undefined;
    const primaryCardImage = firstActiveColorPhoto?.imageUrl || prodGallery[0].imageUrl;

    setSavingProd(true);
    try {
      const res = await saveProductAdmin(
        {
          id,
          ...(prodCode ? { productCode: prodCode } : {}),
          sku: cleanSku,
          name: cleanName,
          category: prodCategory,
          description: cleanDesc,
          fabric: prodFabric.trim(),
          care: prodCare.trim(),
          sizeChart: prodSizeChart.trim(),
          packContents: prodPackContents.trim(),
          dispatchTime: prodDispatchTime.trim(),
          maxDeliveryDays: Math.max(0, Math.min(90, Math.round(Number(prodMaxDeliveryDays) || 0))),
          deliveryMode: prodDeliveryMode,
          deliveryDate:
            prodDeliveryMode === 'manual' && isValidIsoDate(prodDeliveryDate)
              ? prodDeliveryDate
              : '',
          returnPolicy: prodReturnPolicy.trim(),
          fitShape: prodFitShape.trim(),
          length: prodLength.trim(),
          neck: prodNeck.trim(),
          sleeveLength: prodSleeveLength.trim(),
          sleeveStyling: prodSleeveStyling.trim(),
          pattern: prodPattern.trim(),
          printOrPatternType: prodPrintType.trim(),
          netQuantity: prodNetQty.trim(),
          numberOfPockets: prodPockets.trim(),
          occasion: prodOccasion.trim(),
          hemline: prodHemline.trim(),
          brand: prodBrand.trim(),
          character: prodCharacter.trim(),
          genericName: prodGenericName.trim(),
          countryOfOrigin: prodOrigin.trim(),
          color: activeColorNames[0] === 'Standard' ? prodColor : activeColorNames[0],
          colors: activeColorNames,
          colorOptions: cleanColorOptions,
          price: priceNum,
          mrp: mrpNum,
          stock: totalAvailable,
          sizes: cleanSizes,
          variants: finalVariants,
          manualOutOfStock: prodManualOOS,
          archived: prodArchived,
          imageUrl: primaryCardImage,
          imageUrls: [primaryCardImage],
          uploadedByAdminId: prodOwnerId,
          uploadedByName: ownerInfo.name,
          uploadedByPhone: ownerInfo.phone,
          badge: prodBadge,
          featured: prodFeatured,
          status: prodStatus,
          active: prodStatus === 'published' && !prodArchived,
        },
        {
          costPrice: 0,
          internalNotes: prodNotes,
          meeshoProductCode: prodMeeshoCode.trim(),
          supplierLink: prodSupplierLink.trim(),
          sourcingMethod: prodSourcingMethod,
          supplierNotes: prodSupplierNotes.trim(),
        },
        prodNotes,
        editingProdIsNew,
        user.uid
      );
      await saveProductGalleryAdmin(
        id,
        prodGallery.map((g, idx) => ({
          id: g.id,
          color: g.color,
          imageUrl: g.imageUrl,
          sortOrder: idx,
        }))
      );
      setShowProdForm(false);
      await loadAll();
      onCatalogChanged();
      showNotice(
        editingProdIsNew
          ? `Product saved as ${prodStatus.toUpperCase()} (${res?.productCode || 'assigned'}) with ${prodGallery.length} photo(s).`
          : `Product updated (${prodStatus.toUpperCase()}) with ${prodGallery.length} photo(s).`
      );
    } catch (err) {
      setProdSaveError(formatFriendlyError(err, 'Could not save product. Please check your inputs and try again.'));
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

  const handleQuickStatusChange = async (p: Product, nextStatus: ProductStatus) => {
    setBusyStatusId(p.id);
    try {
      await setProductStatusAdmin(p.id, nextStatus);
      await loadAll();
      onCatalogChanged();
      showNotice(
        nextStatus === 'published'
          ? `"${p.name}" is now Published on the storefront.`
          : nextStatus === 'hidden'
          ? `"${p.name}" is now Hidden from customers.`
          : `"${p.name}" moved to Draft.`
      );
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not update product status.'));
    } finally {
      setBusyStatusId(null);
    }
  };

  const handleDuplicateProduct = async (p: Product) => {
    setDuplicatingId(p.id);
    try {
      const res = await duplicateProductAdmin(p, costs[p.id], user.uid);
      await loadAll();
      onCatalogChanged();
      showNotice(`Duplicated as Draft (${res.productCode}). Edit details before publishing.`);
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not duplicate product.'));
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleNudgeManualDelivery = async (p: Product, deltaDays: number) => {
    const todayIso = getTodayISTIso();
    const baseIso = isValidIsoDate(p.deliveryDate) ? p.deliveryDate : addDaysToIsoDate(todayIso, Math.max(1, p.maxDeliveryDays || 5));
    const nextIso = addDaysToIsoDate(baseIso, deltaDays);
    setBusyDeliveryId(p.id);
    try {
      await updateProductDeliveryAdmin(p.id, {
        maxDeliveryDays: p.maxDeliveryDays || 5,
        deliveryMode: 'manual',
        deliveryDate: nextIso,
      });
      await loadAll();
      onCatalogChanged();
      showNotice(`Updated "${p.name}" reach-till date to ${nextIso}.`);
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not update delivery date.'));
    } finally {
      setBusyDeliveryId(null);
    }
  };

  const handleAdjustVariantStock = async (
    product: Product,
    variant: ProductVariant,
    nextPhysical: number,
    manualOOS: boolean,
    note: string
  ) => {
    const key = `${product.id}::${variant.variantId}`;
    setInvBusyKey(key);
    try {
      await adjustVariantStockAdmin({
        product,
        variantId: variant.variantId,
        newPhysicalStock: nextPhysical,
        manualOutOfStock: manualOOS,
        reason: manualOOS ? 'manual_oos' : nextPhysical > variant.physicalStock ? 'restock' : 'admin_adjust',
        note,
        actorUid: user.uid,
      });
      await loadAll();
      onCatalogChanged();
      showNotice(`Updated stock for ${product.name} (${variant.size}, ${variant.color}).`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not update variant stock.');
    } finally {
      setInvBusyKey(null);
    }
  };

  const handleToggleProductOOS = async (p: Product) => {
    const nextOOS = !p.manualOutOfStock;
    await toggleProductOOSAdmin(p.id, nextOOS, Boolean(p.archived));
    await loadAll();
    onCatalogChanged();
    showNotice(nextOOS ? `${p.name} marked Out of Stock.` : `${p.name} marked back In Stock.`);
  };

  const startEditOrder = (order: Order) => {
    const fin = financials[order.id];
    const estCost = order.items.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    setEditingOrderId(order.id);
    setOrdStatus(order.status);
    setOrdPaymentStatus(
      order.paymentStatus || (order.paymentMethod === 'COD' ? 'cod_pending' : 'pending')
    );
    setOrdReturnStatus(order.returnStatus || 'none');
    setOrdRefundStatus(order.refundStatus || 'none');
    setOrdSupplierStatus(fin?.supplierFulfilmentStatus || 'not_applicable');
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
          `Tracking code "${cleanTracking}" is already used by Order ${duplicate.orderNumber}. Click "Generate" to avoid duplicates.`
        );
        return;
      }
    }
    setOrdError('');
    await updateOrderAdmin(
      order.id,
      {
        status: ordStatus,
        courierName: ordCourier,
        trackingId: cleanTracking,
        paymentStatus: ordPaymentStatus,
        returnStatus: ordReturnStatus,
        refundStatus: ordRefundStatus,
      },
      user.uid
    );
    const costVal = Math.max(0, Number(ordCost) || 0);
    const netProfit = order.total - order.shippingFee - costVal;
    await saveOrderFinancialAdmin(
      order.id,
      costVal,
      netProfit,
      ordNote,
      ordSupplierStatus
    );
    setEditingOrderId(null);
    await loadAll();
    onCatalogChanged();
    showNotice(`Order ${order.orderNumber} updated.`);
  };

  const handleApproveReturnRestock = async (order: Order) => {
    setRestockingOrderId(order.id);
    try {
      await approveReturnRestockAdmin(order.id, user.uid);
      await loadAll();
      onCatalogChanged();
      showNotice(`Return inspected & restocked for ${order.orderNumber}.`);
    } catch (err) {
      setOrdError(err instanceof Error ? err.message : 'Could not restock return.');
    } finally {
      setRestockingOrderId(null);
    }
  };

  const resetCouponForm = () => {
    setCpCode('');
    setCpType('percent');
    setCpValue('10');
    setCpMin('799');
    setCpExpiresAt('');
    setCpMaxUses('');
    setCpUsedCount(0);
    setCpProductIds([]);
    setCpProductSearch('');
    setCpActive(true);
    setEditingCouponCode(null);
  };

  const handleEditCoupon = (cp: Coupon) => {
    setEditingCouponCode(cp.code);
    setCpCode(cp.code);
    setCpType(cp.type);
    setCpValue(String(cp.value));
    setCpMin(String(cp.minOrder));
    setCpExpiresAt(cp.expiresAt || '');
    setCpMaxUses(cp.maxUses && cp.maxUses > 0 ? String(cp.maxUses) : '');
    setCpUsedCount(Math.max(0, Number(cp.usedCount) || 0));
    setCpProductIds(Array.isArray(cp.productIds) ? cp.productIds : []);
    setCpActive(cp.active !== false);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpCode.trim()) return;
    await saveCouponAdmin({
      code: cpCode,
      type: cpType,
      value: Number(cpValue) || 10,
      minOrder: Number(cpMin) || 0,
      active: cpActive,
      productIds: cpProductIds,
      expiresAt: cpExpiresAt.trim(),
      maxUses: Number(cpMaxUses) > 0 ? Math.round(Number(cpMaxUses)) : 0,
      usedCount: cpUsedCount,
    });
    resetCouponForm();
    await loadAll();
    showNotice(editingCouponCode ? 'Coupon updated.' : 'Coupon saved.');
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
    setCfgError('');
    setSavingCfg(true);
    try {
      const p1Name = cfgP1Name.trim() || 'Partner 1';
      const p1Phone = formatWhatsAppDigits(cfgP1Phone) || cleanRealPhone(cfgP1Phone);
      const p2Name = cfgP2Name.trim() || 'Partner 2';
      const p2Phone = formatWhatsAppDigits(cfgP2Phone) || cleanRealPhone(cfgP2Phone);
      const rawWa = formatWhatsAppDigits(cfgWa) || cleanRealPhone(cfgWa);
      const oldP1Phone = formatWhatsAppDigits(storeConfig.partnerOnePhone) || cleanRealPhone(storeConfig.partnerOnePhone);
      // Sync default business WhatsApp with Partner 1 when blank or when Partner 1 was updated from the same previous number
      const nextWa = !rawWa || (p1Phone && rawWa === oldP1Phone) ? p1Phone : rawWa;

      const updated: StorePublicConfig = {
        whatsappNumber: nextWa,
        partnerOneName: p1Name,
        partnerOnePhone: p1Phone,
        partnerTwoName: p2Name,
        partnerTwoPhone: p2Phone,
        businessEmail: cfgEmail.trim(),
        cityAddress: cfgCityAddress.trim(),
        supportHours: cfgSupportHours.trim(),
        instagramHandle: cfgIg.trim(),
        facebookUrl: cfgFb.trim(),
        youtubeUrl: cfgYt.trim(),
        otherSocialLabel: cfgOtherLabel.trim(),
        otherSocialUrl: cfgOtherUrl.trim(),
        upiId: cfgUpi.trim(),
        announcement: cfgAnnounce.trim(),
        shippingFee: Number(cfgShipFee) || 0,
        freeShippingThreshold: Number(cfgFreeMin) || 0,
        codEnabled: cfgCodEnabled,
        onlinePaymentsEnabled: false,
        hiddenCategories: storeConfig.hiddenCategories || [],
        maintenanceEnabled: cfgMaintEnabled,
        maintenanceUntil: cfgMaintUntil.trim(),
        maintenanceMessage: cfgMaintMsg.trim(),
        cloudinaryCloudName: cfgCloudName.trim(),
        cloudinaryUploadPreset: cfgUploadPreset.trim(),
      };
      await saveStorePublicConfig(updated);

      const syncedPartners: PartnerSettings = {
        ...partners,
        partnerOneName: p1Name,
        partnerOnePhone: p1Phone,
        partnerTwoName: p2Name,
        partnerTwoPhone: p2Phone,
      };
      await savePartnerSettings(syncedPartners);
      await syncPartnerContactOnProducts(
        { partnerOneName: p1Name, partnerOnePhone: p1Phone, partnerTwoName: p2Name, partnerTwoPhone: p2Phone },
        products
      );

      setPartners(syncedPartners);
      setCfgWa(nextWa);
      setCfgP1Phone(p1Phone);
      setCfgP2Phone(p2Phone);
      onStoreConfigChanged(updated);
      await loadAll();
      onCatalogChanged();
      showNotice('Store contacts & payment settings saved across website and products.');
    } catch (err) {
      setCfgError(formatFriendlyError(err, 'Could not save store settings. Please try again.'));
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSavePartnerSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfgError('');
    setSavingCfg(true);
    try {
      const p1Name = partners.partnerOneName.trim() || 'Partner 1';
      const p1Phone = formatWhatsAppDigits(partners.partnerOnePhone) || cleanRealPhone(partners.partnerOnePhone);
      const p2Name = partners.partnerTwoName.trim() || 'Partner 2';
      const p2Phone = formatWhatsAppDigits(partners.partnerTwoPhone) || cleanRealPhone(partners.partnerTwoPhone);
      const oldP1Phone = formatWhatsAppDigits(storeConfig.partnerOnePhone) || cleanRealPhone(storeConfig.partnerOnePhone);
      const curWa = formatWhatsAppDigits(storeConfig.whatsappNumber) || cleanRealPhone(storeConfig.whatsappNumber);
      const nextWa = !curWa || (p1Phone && curWa === oldP1Phone) ? p1Phone : curWa;

      const cleanedPartners: PartnerSettings = {
        ...partners,
        partnerOneName: p1Name,
        partnerOnePhone: p1Phone,
        partnerTwoName: p2Name,
        partnerTwoPhone: p2Phone,
      };
      await savePartnerSettings(cleanedPartners);

      // Keep public store config partner names, phones & default WhatsApp in sync
      const syncedPublic: StorePublicConfig = {
        ...storeConfig,
        whatsappNumber: nextWa,
        partnerOneName: p1Name,
        partnerOnePhone: p1Phone,
        partnerTwoName: p2Name,
        partnerTwoPhone: p2Phone,
        hiddenCategories: storeConfig.hiddenCategories || [],
      };
      await saveStorePublicConfig(syncedPublic);
      await syncPartnerContactOnProducts(
        { partnerOneName: p1Name, partnerOnePhone: p1Phone, partnerTwoName: p2Name, partnerTwoPhone: p2Phone },
        products
      );

      setPartners(cleanedPartners);
      setCfgWa(nextWa);
      setCfgP1Name(p1Name);
      setCfgP1Phone(p1Phone);
      setCfgP2Name(p2Name);
      setCfgP2Phone(p2Phone);
      onStoreConfigChanged(syncedPublic);
      await loadAll();
      onCatalogChanged();
      showNotice('Partner split & phone settings saved across website and products.');
    } catch (err) {
      setCfgError(formatFriendlyError(err, 'Could not save partner settings. Please try again.'));
    } finally {
      setSavingCfg(false);
    }
  };

  const handleInvitePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.includes('@')) return;
    await createPartnerInvite(inviteEmail, inviteLabel, user.uid);
    setInviteEmail('');
    await loadAll();
    showNotice('Partner invite created. They gain Admin access after signing in with Google or a verified email account.');
  };

  const handleRemoveAdmin = async (member: AdminMember) => {
    if (member.uid === user.uid) {
      showNotice('You cannot remove your own admin access.');
      return;
    }
    if (admins.length <= 1) {
      showNotice('Cannot remove the last remaining admin.');
      return;
    }
    setBusyAdminUid(member.uid);
    try {
      await removeAdminMember(member.uid);
      await loadAll();
      showNotice(`Removed admin access for ${member.email}.`);
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not remove admin.'));
    } finally {
      setBusyAdminUid(null);
    }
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
    if (adminFilter !== 'all' && (p.uploadedByAdminId || 'partner1') !== adminFilter) return false;
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    const priv = costs[p.id];
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.productCode || '').toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (priv?.meeshoProductCode || '').toLowerCase().includes(q)
    );
  });

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'all' && o.status !== orderFilter) {
      if (!(orderFilter === 'placed' && o.status === 'pending')) return false;
    }
    if (adminFilter !== 'all' && !getOrderAdminIds(o).has(adminFilter)) return false;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (o.orderNumber || '').toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.phone || '').toLowerCase().includes(q) ||
      (o.trackingId || '').toLowerCase().includes(q) ||
      (o.items || []).some(
        (it) =>
          (it.productCode || '').toLowerCase().includes(q) ||
          (it.name || '').toLowerCase().includes(q)
      )
    );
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
    setSizeInputError('');
    setProdSizes((prev) =>
      prev.includes(size)
        ? prev.filter((s) => s !== size)
        : prev.length >= MAX_PRODUCT_SIZES
        ? prev
        : [...prev, size]
    );
  };

  const handleAddManualSizes = () => {
    const res = parseManualSizes(customSizeInput, prodSizes, MAX_PRODUCT_SIZES);
    if (res.error && res.added.length === 0) {
      setSizeInputError(res.error);
      return;
    }
    setSizeInputError(res.error || '');
    setProdSizes(res.nextSizes);
    setCustomSizeInput('');
  };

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

        <nav className="flex lg:flex-col overflow-x-auto scrollbar-none p-2 lg:p-3 gap-1">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'products', label: `Products (${products.length})` },
              { id: 'inventory', label: `Inventory (${allVariantRows.length})` },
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
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Total Sales (Excl. Cancelled/Returned)</p>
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
                    <p className="text-xs text-[#5C564E] mb-1">Low Stock Variants</p>
                    <p className="text-2xl font-semibold text-[#A68232]">
                      {lowStockCount}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Out of Stock Products</p>
                    <p className={`text-2xl font-semibold ${oosProductsCount > 0 ? 'text-[#9E2A2B]' : 'text-[#111111]'}`}>
                      {oosProductsCount}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-5">
                    <p className="text-xs text-[#5C564E] mb-1">Customers / Active Styles</p>
                    <p className="text-2xl font-semibold text-[#111111]">
                      {customers.length} <span className="text-sm font-normal text-[#5C564E]">/ {products.filter((p) => p.active && !p.archived).length}</span>
                    </p>
                  </div>
                </div>

                {/* Order Status Breakdown */}
                <div className="bg-white border border-[#E6E2DA] p-5">
                  <h2 className="font-display text-xl text-[#111111] mb-3">
                    Orders by Status
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs tabular-nums">
                    {(
                      ['placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'] as const
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setOrderFilter(st);
                          setTab('orders');
                        }}
                        className="bg-[#FAF9F6] border border-[#E6E2DA] p-3 text-left hover:border-[#C9A24B] transition-colors cursor-pointer"
                      >
                        <div className="text-[#5C564E]">{getOrderStatusLabel(st)}</div>
                        <div className="text-lg font-semibold text-[#111111] mt-0.5">
                          {orderStatusCounts[st] || 0}
                        </div>
                      </button>
                    ))}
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
                      onClick={() => {
                        setShowProdForm(false);
                        setShowBulkUpload((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border transition-colors cursor-pointer ${
                        showBulkUpload
                          ? 'bg-[#C9A24B] text-black border-[#C9A24B]'
                          : 'bg-white text-[#111111] border-[#111111] hover:bg-[#F3F1EC]'
                      }`}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Bulk Upload (.xlsx)</span>
                    </button>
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

                {showBulkUpload && (
                  <BulkUploadPanel
                    categories={availableCategories}
                    storeConfig={storeConfig}
                    onStoreConfigChanged={onStoreConfigChanged}
                    partner1Info={getPartnerInfo('partner1')}
                    partner2Info={getPartnerInfo('partner2')}
                    actorUid={user.uid}
                    onComplete={async () => {
                      await loadAll();
                      await onCatalogChanged();
                    }}
                    onClose={() => setShowBulkUpload(false)}
                  />
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {renderAdminCategoryFilter()}
                  <div className="flex items-center gap-2 bg-white border border-[#E6E2DA] px-3 py-2 flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[#5C564E] shrink-0" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search by name, F612 code, SKU, or private Meesho code..."
                      className="flex-1 text-xs bg-transparent focus:outline-none text-[#111111]"
                    />
                  </div>
                </div>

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

                    <div className="bg-[#FAF9F6] border border-[#E6E2DA] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#5C564E]">
                        Permanent Fashion 612 Product Code (Public &amp; Immutable)
                      </span>
                      <span className="font-mono font-semibold text-[#111111]">
                        {prodCode || 'Auto-assigned sequentially on save (e.g. F612-000006)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium mb-1">Product Name</label>
                        <input
                          required
                          minLength={2}
                          maxLength={120}
                          value={prodName}
                          onChange={(e) => setProdName(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">SKU</label>
                        <input
                          required
                          minLength={2}
                          maxLength={32}
                          value={prodSku}
                          onChange={(e) => setProdSku(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
                      <div className="col-span-2 sm:col-span-1">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-xs font-medium">Category</label>
                          <button
                            type="button"
                            onClick={() => {
                              setShowInlineAddCat((v) => !v);
                              setInlineCatError('');
                            }}
                            className="text-[11px] font-semibold text-[#A68232] hover:underline cursor-pointer whitespace-nowrap"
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
                          <div className="mt-2 space-y-1.5">
                            <div className="flex gap-1.5">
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
                                {savingCat ? '...' : 'Add'}
                              </button>
                            </div>
                            {inlineCatError && (
                              <p className="text-[11px] text-[#9E2A2B] bg-[#9E2A2B]/10 px-2 py-1 break-words">
                                {inlineCatError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Selling Price (₹)</label>
                        <input
                          type="number"
                          min={1}
                          max={500000}
                          required
                          value={prodPrice}
                          onChange={(e) => setProdPrice(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                        <p className="text-[10px] text-[#5C564E] mt-0.5">Max ₹5,00,000</p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">MRP (₹)</label>
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          required
                          value={prodMrp}
                          onChange={(e) => setProdMrp(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                        <p className="text-[10px] text-[#5C564E] mt-0.5">Max ₹10,00,000</p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Stock Qty</label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          required
                          value={prodStock}
                          onChange={(e) => setProdStock(e.target.value)}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    {/* Private Partner Sourcing Reference */}
                    <div className="bg-[#F3F1EC] border border-[#DCD6CC] p-4 space-y-3 tabular-nums">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#111111]">
                        <Lock className="w-3.5 h-3.5 text-[#A68232]" />
                        <span>Optional Private Admin-Only Sourcing Notes (NEVER visible to customers)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Supplier / Source Link (Private)
                          </label>
                          <input
                            type="url"
                            value={prodSupplierLink}
                            onChange={(e) => setProdSupplierLink(e.target.value)}
                            placeholder="https://... (Admin-only, never public)"
                            className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Sourcing Method
                          </label>
                          <select
                            value={prodSourcingMethod}
                            onChange={(e) => setProdSourcingMethod(e.target.value as SourcingMethod)}
                            className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                          >
                            <option value="own">Own Inventory</option>
                            <option value="meesho">Meesho-Sourced</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Private Supplier Code
                          </label>
                          <input
                            value={prodMeeshoCode}
                            onChange={(e) => setProdMeeshoCode(e.target.value)}
                            placeholder="e.g., s-123456789 (Private)"
                            className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#111111]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium mb-1">Supplier Notes (Private)</label>
                          <input
                            value={prodSupplierNotes}
                            onChange={(e) => setProdSupplierNotes(e.target.value)}
                            placeholder="Catalog / supplier note"
                            className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                          />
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
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Fabric (optional)</label>
                        <input
                          value={prodFabric}
                          onChange={(e) => setProdFabric(e.target.value)}
                          placeholder="e.g., Cotton, Georgette, Silk"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Care Instructions (optional)</label>
                        <input
                          value={prodCare}
                          onChange={(e) => setProdCare(e.target.value)}
                          placeholder="Leave blank if not needed"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div className="sm:col-span-2 border border-[#E6E2DA] bg-[#FAF9F6] p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <label className="block text-xs font-semibold text-[#111111]">
                              Colours ({prodColorOptions.length})
                            </label>
                            <p className="text-[11px] text-[#5C564E]">
                              Add each colour with its swatch, optional price override, and active toggle. Swatch hex auto-fills from the colour name.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleAddColorRow}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-black text-white text-[11px] font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Colour</span>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {prodColorOptions.map((opt, idx) => (
                            <div
                              key={`color-opt-${idx}`}
                              className={`flex flex-wrap sm:flex-nowrap items-center gap-2 bg-white border p-2 ${
                                opt.active === false ? 'border-[#E6E2DA] opacity-70' : 'border-[#DCD6CC]'
                              }`}
                            >
                              <input
                                type="color"
                                value={normalizeHexColor(opt.hex, opt.name)}
                                onChange={(e) => handleUpdateColorRow(idx, { hex: e.target.value.toUpperCase() })}
                                aria-label={`Swatch colour for ${opt.name || `colour ${idx + 1}`}`}
                                className="w-9 h-9 p-0.5 bg-white border border-[#DCD6CC] cursor-pointer shrink-0"
                              />
                              <input
                                type="text"
                                value={opt.name}
                                onChange={(e) => handleUpdateColorRow(idx, { name: e.target.value })}
                                placeholder="e.g., Brown, White, Black"
                                className="flex-1 min-w-[120px] border border-[#E6E2DA] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#111111]"
                              />
                              <input
                                type="number"
                                min={0}
                                max={500000}
                                value={opt.price && opt.price > 0 ? opt.price : ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  handleUpdateColorRow(idx, {
                                    price: raw ? Math.max(0, Math.round(Number(raw) || 0)) : undefined,
                                  });
                                }}
                                placeholder="₹ Same price"
                                title="Optional colour-specific selling price"
                                className="w-28 border border-[#E6E2DA] px-2 py-1.5 text-xs tabular-nums focus:outline-none focus:border-[#111111]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateColorRow(idx, { active: opt.active === false ? true : false })
                                }
                                className={`px-2 py-1.5 text-[10px] font-semibold border cursor-pointer shrink-0 ${
                                  opt.active === false
                                    ? 'bg-[#F3F1EC] text-[#5C564E] border-[#DCD6CC]'
                                    : 'bg-[#2D6A4F]/10 text-[#2D6A4F] border-[#2D6A4F]/40'
                                }`}
                                title={opt.active === false ? 'Hidden from customers — tap to show' : 'Visible to customers — tap to hide'}
                              >
                                {opt.active === false ? 'Hidden' : 'Active'}
                              </button>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveColorRow(idx, -1)}
                                  aria-label={`Move ${opt.name || 'colour'} up`}
                                  className="p-1 text-[#5C564E] hover:text-[#111111] disabled:opacity-30 cursor-pointer"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === prodColorOptions.length - 1}
                                  onClick={() => handleMoveColorRow(idx, 1)}
                                  aria-label={`Move ${opt.name || 'colour'} down`}
                                  className="p-1 text-[#5C564E] hover:text-[#111111] disabled:opacity-30 cursor-pointer"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveColorRow(idx)}
                                  aria-label={`Remove ${opt.name || 'colour'}`}
                                  className="p-1 text-[#5C564E] hover:text-[#9E2A2B] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Inline Stock by Colour & Size editor so admins can easily restock any colour */}
                        {(() => {
                          const namedColors = prodColorOptions.filter((o) => o.name.trim().length > 0);
                          const sizesForStock = prodSizes.length > 0 ? prodSizes : ['Free Size'];
                          if (namedColors.length === 0) return null;
                          const oosColorNames = namedColors
                            .filter((opt) => opt.active !== false)
                            .filter((opt) => {
                              const tot = sizesForStock.reduce(
                                (sum, sz) => sum + computeVariantAvailable(getDraftVariant(opt.name.trim(), sz)),
                                0
                              );
                              return tot <= 0;
                            })
                            .map((opt) => opt.name.trim());
                          return (
                            <div className="mt-3 pt-3 border-t border-[#E6E2DA] space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="block text-xs font-semibold text-[#111111]">
                                    Stock by Colour &amp; Size
                                  </span>
                                  <p className="text-[11px] text-[#5C564E]">
                                    Set stock for each colour and size directly. Total stock updates automatically.
                                  </p>
                                </div>
                                <span className="text-[11px] font-semibold text-[#111111] tabular-nums bg-white border border-[#DCD6CC] px-2.5 py-1">
                                  Total: {namedColors.reduce((allSum, opt) => allSum + sizesForStock.reduce((s, sz) => s + computeVariantAvailable(getDraftVariant(opt.name.trim(), sz)), 0), 0)}
                                </span>
                              </div>

                              {oosColorNames.length > 0 && (
                                <p className="text-[11px] font-medium text-[#9E2A2B] bg-[#FDF2F2] border border-[#F5C2C2] px-2.5 py-1.5">
                                  Out of stock right now: <strong>{oosColorNames.join(', ')}</strong>. Enter a quantity below or tap <strong>+10 all</strong> to restock.
                                </p>
                              )}

                              <div className="space-y-2">
                                {namedColors.map((opt, cIdx) => {
                                  const colorName = opt.name.trim();
                                  const hex = normalizeHexColor(opt.hex, colorName);
                                  const light = isLightSwatchHex(hex);
                                  const colorTotal = sizesForStock.reduce(
                                    (sum, sz) => sum + computeVariantAvailable(getDraftVariant(colorName, sz)),
                                    0
                                  );
                                  const bulkVal = bulkColorStock[colorName] ?? '10';
                                  return (
                                    <div
                                      key={`stock-color-${cIdx}-${colorName}`}
                                      className={`bg-white border p-2.5 space-y-2 ${
                                        colorTotal <= 0 && opt.active !== false
                                          ? 'border-[#E2B4B4]'
                                          : 'border-[#DCD6CC]'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span
                                            className={`w-4 h-4 rounded-full border shrink-0 ${
                                              light ? 'border-[#BDB5A8]' : 'border-black/15'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                            aria-hidden="true"
                                          />
                                          <span className="text-xs font-semibold text-[#111111] truncate">
                                            {colorName}
                                          </span>
                                          <span
                                            className={`text-[10px] font-semibold px-1.5 py-0.5 tabular-nums ${
                                              colorTotal <= 0
                                                ? 'bg-[#FDF2F2] text-[#9E2A2B]'
                                                : 'bg-[#2D6A4F]/10 text-[#2D6A4F]'
                                            }`}
                                          >
                                            {colorTotal <= 0 ? 'Out of stock' : `${colorTotal} in stock`}
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <input
                                            type="number"
                                            min={0}
                                            max={10000}
                                            value={bulkVal}
                                            onChange={(e) =>
                                              setBulkColorStock((prev) => ({
                                                ...prev,
                                                [colorName]: e.target.value,
                                              }))
                                            }
                                            aria-label={`Set all sizes stock for ${colorName}`}
                                            className="w-14 border border-[#E6E2DA] px-2 py-1 text-[11px] tabular-nums focus:outline-none focus:border-[#111111]"
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleApplyBulkStockForColor(colorName, Number(bulkVal) || 0)
                                            }
                                            className="px-2 py-1 bg-black text-white text-[10px] font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                                          >
                                            Set all
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleApplyBulkStockForColor(colorName, 10)}
                                            className="px-2 py-1 border border-[#DCD6CC] bg-[#FAF9F6] text-[#111111] text-[10px] font-semibold hover:border-[#111111] transition-colors cursor-pointer"
                                          >
                                            +10 all
                                          </button>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap gap-2">
                                        {sizesForStock.map((sz) => {
                                          const v = getDraftVariant(colorName, sz);
                                          const avail = computeVariantAvailable(v);
                                          return (
                                            <label
                                              key={`stock-cell-${colorName}-${sz}`}
                                              className="flex flex-col gap-0.5 text-[10px] text-[#5C564E]"
                                            >
                                              <span className="font-semibold text-[#111111] flex items-center gap-1">
                                                <span>{sz}</span>
                                                {v.reservedStock > 0 && (
                                                  <span className="text-[9px] text-[#A68232]">
                                                    ({v.reservedStock} res)
                                                  </span>
                                                )}
                                              </span>
                                              <input
                                                type="number"
                                                min={0}
                                                max={100000}
                                                value={v.physicalStock}
                                                onChange={(e) =>
                                                  handleSetVariantStock(
                                                    colorName,
                                                    sz,
                                                    Math.max(0, Number(e.target.value) || 0)
                                                  )
                                                }
                                                aria-label={`Stock for ${colorName} size ${sz}`}
                                                className={`w-16 border px-2 py-1 text-xs font-medium tabular-nums focus:outline-none focus:border-[#111111] ${
                                                  avail <= 0
                                                    ? 'border-[#E2B4B4] bg-[#FDF2F2] text-[#9E2A2B]'
                                                    : 'border-[#E6E2DA] bg-white text-[#111111]'
                                                }`}
                                              />
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Label (optional)</label>
                        <input
                          value={prodBadge}
                          onChange={(e) => setProdBadge(e.target.value)}
                          placeholder="e.g., Bestseller, New Arrival"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Pack Contents (optional)</label>
                        <input
                          value={prodPackContents}
                          onChange={(e) => setProdPackContents(e.target.value)}
                          placeholder="e.g., 1 Kurti, 1 Pant, 1 Dupatta"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Dispatch Time (optional)</label>
                        <input
                          value={prodDispatchTime}
                          onChange={(e) => setProdDispatchTime(e.target.value)}
                          placeholder="e.g., Dispatches in 2-3 working days"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Description (optional)</label>
                        <textarea
                          rows={3}
                          value={prodDesc}
                          onChange={(e) => setProdDesc(e.target.value)}
                          placeholder="Honest fit, fabric feel, and occasion details for customers."
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Size Chart (optional — one row per line, use | or comma)
                        </label>
                        <textarea
                          rows={3}
                          value={prodSizeChart}
                          onChange={(e) => setProdSizeChart(e.target.value)}
                          placeholder={'Size | Bust | Waist | Length\nS | 36" | 30" | 44"\nM | 38" | 32" | 44"'}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    {/* Delivery Estimate: Max Days to Reach (Auto rolling OR Manual daily) */}
                    <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Truck className="w-4 h-4 text-[#A68232]" />
                          <span className="text-xs font-semibold text-[#111111]">
                            Estimated Delivery (Reach Till) — Optional
                          </span>
                        </div>
                        <div className="inline-flex border border-[#DCD6CC] bg-white text-[11px]">
                          <button
                            type="button"
                            onClick={() => setProdDeliveryMode('auto')}
                            className={`px-3 py-1.5 font-medium cursor-pointer transition-colors ${
                              prodDeliveryMode === 'auto'
                                ? 'bg-black text-[#DFBE6F]'
                                : 'text-[#5C564E] hover:text-[#111111]'
                            }`}
                          >
                            Automatic
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setProdDeliveryMode('manual');
                              if (!isValidIsoDate(prodDeliveryDate)) {
                                const d = Math.max(1, Number(prodMaxDeliveryDays) || 5);
                                setProdDeliveryDate(addDaysToIsoDate(getTodayISTIso(), d));
                              }
                            }}
                            className={`px-3 py-1.5 font-medium cursor-pointer transition-colors ${
                              prodDeliveryMode === 'manual'
                                ? 'bg-black text-[#DFBE6F]'
                                : 'text-[#5C564E] hover:text-[#111111]'
                            }`}
                          >
                            Manual (Daily)
                          </button>
                        </div>
                      </div>

                      {prodDeliveryMode === 'auto' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block font-medium mb-1">
                              Max Days to Reach (1–90)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={90}
                              value={prodMaxDeliveryDays}
                              onChange={(e) => setProdMaxDeliveryDays(e.target.value)}
                              placeholder="e.g., 5 or 7"
                              className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                            />
                          </div>
                          <div className="flex items-end">
                            <p className="text-[11px] text-[#5C564E] leading-relaxed">
                              Shifts forward automatically every day from today (India IST). Leave blank or 0 to hide.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block font-medium mb-1">
                              Reach Till Date (Update Manually Daily)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="date"
                                value={prodDeliveryDate}
                                onChange={(e) => setProdDeliveryDate(e.target.value)}
                                className="flex-1 bg-white border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const base = isValidIsoDate(prodDeliveryDate) ? prodDeliveryDate : getTodayISTIso();
                                  setProdDeliveryDate(addDaysToIsoDate(base, -1));
                                }}
                                className="px-2.5 py-2 border border-[#DCD6CC] bg-white font-semibold hover:border-[#111111] cursor-pointer"
                                title="Subtract 1 day"
                              >
                                -1d
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const base = isValidIsoDate(prodDeliveryDate) ? prodDeliveryDate : getTodayISTIso();
                                  setProdDeliveryDate(addDaysToIsoDate(base, 1));
                                }}
                                className="px-2.5 py-2 border border-[#DCD6CC] bg-white font-semibold hover:border-[#111111] cursor-pointer"
                                title="Add 1 day"
                              >
                                +1d
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-col justify-end gap-1">
                            <label className="block font-medium">Reference Max Days</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={90}
                                value={prodMaxDeliveryDays}
                                onChange={(e) => setProdMaxDeliveryDays(e.target.value)}
                                placeholder="5"
                                className="w-20 bg-white border border-[#E6E2DA] px-2.5 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const d = Math.max(1, Number(prodMaxDeliveryDays) || 5);
                                  setProdDeliveryDate(addDaysToIsoDate(getTodayISTIso(), d));
                                }}
                                className="px-2.5 py-2 text-[11px] font-medium border border-[#DCD6CC] bg-white hover:border-[#111111] cursor-pointer whitespace-nowrap"
                              >
                                Set to Today + {Math.max(1, Number(prodMaxDeliveryDays) || 5)}d
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {(() => {
                        const preview = computeProductDeliveryInfo({
                          maxDeliveryDays: Number(prodMaxDeliveryDays) || 0,
                          deliveryMode: prodDeliveryMode,
                          deliveryDate: prodDeliveryDate,
                        });
                        if (!preview) return null;
                        return (
                          <div
                            className={`text-[11px] px-3 py-2 border flex items-center gap-2 ${
                              preview.isExpired
                                ? 'bg-[#FDF0F0] border-[#9E2A2B]/30 text-[#9E2A2B]'
                                : 'bg-white border-[#C9A24B]/50 text-[#111111]'
                            }`}
                          >
                            <Calendar className="w-3.5 h-3.5 shrink-0 text-[#A68232]" />
                            <span>
                              <strong>Customer sees:</strong> {preview.headline} — {preview.subline}
                            </span>
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">Return Policy Override (optional)</label>
                      <input
                        value={prodReturnPolicy}
                        onChange={(e) => setProdReturnPolicy(e.target.value)}
                        placeholder="Leave blank to use store default return policy"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm focus:outline-none focus:border-[#111111]"
                      />
                    </div>

                    {/* Product Highlights & Additional Details */}
                    <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-3">
                      <button
                        type="button"
                        onClick={() => setShowMoreDetailsForm((v) => !v)}
                        className="w-full flex items-center justify-between text-left cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#111111]">
                            Product Highlights &amp; Additional Details (Optional)
                          </p>
                          <p className="text-[11px] text-[#5C564E]">
                            Fit/Shape, Length, Neck, Sleeves, Pattern, Occasion, Brand, Country of Origin — blank fields are hidden from customers.
                          </p>
                        </div>
                        {showMoreDetailsForm ? (
                          <ChevronUp className="w-4 h-4 text-[#5C564E] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#5C564E] shrink-0" />
                        )}
                      </button>
                      {showMoreDetailsForm && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E6E2DA] text-xs">
                          <div>
                            <label className="block font-medium mb-1">Fit / Shape</label>
                            <input
                              value={prodFitShape}
                              onChange={(e) => setProdFitShape(e.target.value)}
                              placeholder="e.g., Oversize, Straight, A-Line"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Length</label>
                            <input
                              value={prodLength}
                              onChange={(e) => setProdLength(e.target.value)}
                              placeholder="e.g., Regular, Knee Length"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Neck</label>
                            <input
                              value={prodNeck}
                              onChange={(e) => setProdNeck(e.target.value)}
                              placeholder="e.g., Round, V-Neck, Collar"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Sleeve Length</label>
                            <input
                              value={prodSleeveLength}
                              onChange={(e) => setProdSleeveLength(e.target.value)}
                              placeholder="e.g., Three-Quarter Sleeves"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Sleeve Styling</label>
                            <input
                              value={prodSleeveStyling}
                              onChange={(e) => setProdSleeveStyling(e.target.value)}
                              placeholder="e.g., Regular, Puff, Bell"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Pattern</label>
                            <input
                              value={prodPattern}
                              onChange={(e) => setProdPattern(e.target.value)}
                              placeholder="e.g., Printed, Solid, Embroidered"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Print Or Pattern Type</label>
                            <input
                              value={prodPrintType}
                              onChange={(e) => setProdPrintType(e.target.value)}
                              placeholder="e.g., Typography, Floral"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Net Quantity (N)</label>
                            <input
                              value={prodNetQty}
                              onChange={(e) => setProdNetQty(e.target.value)}
                              placeholder="e.g., 1"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Number of Pockets</label>
                            <input
                              value={prodPockets}
                              onChange={(e) => setProdPockets(e.target.value)}
                              placeholder="e.g., No Pocket, 1, 2"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Occasion</label>
                            <input
                              value={prodOccasion}
                              onChange={(e) => setProdOccasion(e.target.value)}
                              placeholder="e.g., Casual, Festive, Party"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Hemline</label>
                            <input
                              value={prodHemline}
                              onChange={(e) => setProdHemline(e.target.value)}
                              placeholder="e.g., Straight, Curved, Flared"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Brand</label>
                            <input
                              value={prodBrand}
                              onChange={(e) => setProdBrand(e.target.value)}
                              placeholder="e.g., Fashion 612"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Character</label>
                            <input
                              value={prodCharacter}
                              onChange={(e) => setProdCharacter(e.target.value)}
                              placeholder="e.g., Not Applicable"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Generic Name</label>
                            <input
                              value={prodGenericName}
                              onChange={(e) => setProdGenericName(e.target.value)}
                              placeholder="e.g., Tshirts, Kurtis, Sarees"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block font-medium mb-1">Country of Origin</label>
                            <input
                              value={prodOrigin}
                              onChange={(e) => setProdOrigin(e.target.value)}
                              placeholder="India"
                              className="w-full border border-[#E6E2DA] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                        </div>
                      )}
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

                    {/* Unlimited Per-Colour Gallery Uploader */}
                    {(() => {
                      const colorOptions = Array.from(
                        new Set(
                          prodColorOptions
                            .map((o) => o.name.trim())
                            .filter((n) => n && n.toLowerCase() !== 'standard')
                        )
                      );
                      const tabColors: Array<{ key: string; label: string; hex?: string }> = [
                        ...colorOptions.map((c) => {
                          const opt = prodColorOptions.find((o) => o.name.trim().toLowerCase() === c.toLowerCase());
                          return { key: c, label: c, hex: opt?.hex };
                        }),
                        { key: '', label: colorOptions.length > 0 ? 'General / Unassigned' : 'All Photos' },
                      ];
                      const activeKeyLower = activeGalleryColor.trim().toLowerCase();
                      const visibleWithIdx = prodGallery
                        .map((item, globalIdx) => ({ ...item, globalIdx }))
                        .filter((item) => {
                          if (!activeKeyLower) return colorOptions.length === 0 || !item.color.trim();
                          return item.color.trim().toLowerCase() === activeKeyLower;
                        });
                      const currentTabLabel =
                        tabColors.find((t) => t.key.toLowerCase() === activeKeyLower)?.label || 'All Photos';

                      return (
                        <div className="space-y-3 border border-[#E6E2DA] bg-[#FAF9F6] p-3.5 sm:p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <label className="block text-xs font-semibold text-[#111111]">
                                Product Photos by Colour * ({prodGallery.length} uploaded · No limit)
                              </label>
                              <p className="text-[11px] text-[#5C564E]">
                                Add your colours above, pick a colour tab below, and upload as many HD photos as you want for that exact colour. Shoppers will only see the selected colour&apos;s photos.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={uploadingImgs}
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <ImagePlus className="w-4 h-4" />
                              <span>
                                {uploadingImgs
                                  ? 'Optimizing HD...'
                                  : `Upload Photos (${currentTabLabel})`}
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
                          <p className={`text-[11px] ${resolveCloudinaryConfig(storeConfig).configured ? 'text-[#2D6A4F]' : 'text-[#8C6D1F]'}`}>
                            {resolveCloudinaryConfig(storeConfig).configured
                              ? 'Fast Cloudinary hosting active — photos upload directly and save as tiny links (saves ~95% database quota).'
                              : 'Tip: Connect free Cloudinary hosting in Settings to stop photos from using database quota.'}
                          </p>

                          {/* Colour Tabs */}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {tabColors.map((t) => {
                              const isTabActive = t.key.toLowerCase() === activeKeyLower;
                              const count = prodGallery.filter((g) => {
                                if (!t.key) return colorOptions.length === 0 || !g.color.trim();
                                return g.color.trim().toLowerCase() === t.key.toLowerCase();
                              }).length;
                              return (
                                <button
                                  key={`gal-tab-${t.key || '__general'}`}
                                  type="button"
                                  onClick={() => setActiveGalleryColor(t.key)}
                                  className={`px-3 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                    isTabActive
                                      ? 'bg-black text-[#DFBE6F] border-black'
                                      : 'bg-white text-[#111111] border-[#DCD6CC] hover:border-[#111111]'
                                  }`}
                                >
                                  {t.hex && (
                                    <span
                                      className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                                        isLightSwatchHex(t.hex) ? 'border-[#BDB5A8]' : 'border-white/50'
                                      }`}
                                      style={{ backgroundColor: t.hex }}
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{t.label}</span>
                                  <span
                                    className={`text-[10px] tabular-nums ${
                                      isTabActive ? 'text-[#DFBE6F]/80' : 'text-[#5C564E]'
                                    }`}
                                  >
                                    ({count})
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {prodImgError && (
                            <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2 break-words overflow-hidden">
                              {prodImgError}
                            </p>
                          )}

                          {loadingGallery ? (
                            <p className="text-xs text-[#5C564E] py-4 text-center">Loading saved colour photos...</p>
                          ) : visibleWithIdx.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="w-full py-7 border-2 border-dashed border-[#DCD6CC] bg-white text-center hover:border-[#C9A24B] transition-colors cursor-pointer"
                            >
                              <ImagePlus className="w-6 h-6 text-[#A68232] mx-auto mb-1.5" />
                              <span className="block text-xs font-semibold text-[#111111]">
                                Tap to add HD photos for &ldquo;{currentTabLabel}&rdquo;
                              </span>
                              <span className="block text-[11px] text-[#5C564E] mt-0.5">
                                Unlimited photos · JPG, PNG, or WebP supported
                              </span>
                            </button>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                              {visibleWithIdx.map(({ imageUrl, color, globalIdx }) => (
                                <div
                                  key={`upload-thumb-${globalIdx}`}
                                  className={`flex flex-col border-2 bg-white overflow-hidden ${
                                    globalIdx === 0 ? 'border-[#C9A24B]' : 'border-[#E6E2DA]'
                                  }`}
                                >
                                  <div className="relative aspect-[3/4] bg-[#F3F1EC]">
                                    <img
                                      src={imageUrl}
                                      alt={`Product photo ${globalIdx + 1}`}
                                      className="w-full h-full object-cover object-top"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveImage(globalIdx)}
                                      aria-label={`Remove photo ${globalIdx + 1}`}
                                      className="absolute top-1 right-1 w-6 h-6 bg-black/80 text-white flex items-center justify-center hover:bg-[#9E2A2B] cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                    {globalIdx === 0 ? (
                                      <span className="absolute bottom-0 inset-x-0 bg-[#C9A24B] text-black text-[10px] font-bold text-center py-0.5">
                                        Cover
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleSetMainForColor(globalIdx)}
                                        className="absolute bottom-0 inset-x-0 bg-black/75 text-white text-[10px] py-0.5 flex items-center justify-center gap-0.5 hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                                      >
                                        <Star className="w-2.5 h-2.5" />
                                        <span>Set Main</span>
                                      </button>
                                    )}
                                  </div>
                                  {colorOptions.length > 0 && (
                                    <select
                                      value={color}
                                      onChange={(e) => handleChangeImageColor(globalIdx, e.target.value)}
                                      aria-label={`Move photo ${globalIdx + 1} to colour`}
                                      className="w-full px-1.5 py-1 text-[10px] bg-white border-t border-[#E6E2DA] text-[#111111] focus:outline-none"
                                    >
                                      <option value="">Unassigned / General</option>
                                      {colorOptions.map((c) => (
                                        <option key={`opt-${globalIdx}-${c}`} value={c}>
                                          {c}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="block text-xs font-medium">
                          Available Sizes ({prodSizes.length}/{MAX_PRODUCT_SIZES})
                        </span>
                        <button
                          type="button"
                          onClick={handleRegenerateVariants}
                          className="text-[11px] font-semibold text-[#A68232] hover:underline cursor-pointer"
                        >
                          Sync Variant Stock Matrix ({prodVariants.length})
                        </button>
                      </div>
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

                      {/* Manual / Custom Size Entry */}
                      <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-3 space-y-2">
                        <label className="block text-[11px] font-medium text-[#111111]">
                          Add Manual / Custom Size (e.g. 28, 30, 32, 2.4, UK 7, 1-2 Yrs, 3XL)
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={customSizeInput}
                            onChange={(e) => {
                              setCustomSizeInput(e.target.value);
                              if (sizeInputError) setSizeInputError('');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddManualSizes();
                              }
                            }}
                            placeholder="Type one or comma-separated sizes"
                            className="flex-1 bg-white border border-[#E6E2DA] px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleAddManualSizes}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Size</span>
                          </button>
                        </div>
                        {sizeInputError && (
                          <p className="text-[11px] text-[#9E2A2B]">{sizeInputError}</p>
                        )}
                        {prodSizes.length > 0 && (
                          <div className="pt-1">
                            <p className="text-[10px] text-[#5C564E] mb-1.5">
                              Selected sizes on this product (tap × to remove):
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {prodSizes.map((sz) => (
                                <span
                                  key={sz}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-black text-[#DFBE6F] text-[11px] font-medium"
                                >
                                  <span>{sz}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProdSizes((prev) => prev.filter((item) => item !== sz))
                                    }
                                    aria-label={`Remove size ${sz}`}
                                    className="text-white/75 hover:text-white cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {prodVariants.length > 0 && (
                        <div className="border border-[#E6E2DA] overflow-x-auto">
                          <table className="w-full text-left text-xs tabular-nums">
                            <thead className="bg-[#FAF9F6] border-b border-[#E6E2DA] text-[#5C564E]">
                              <tr>
                                <th className="py-2 px-3 font-medium">Size</th>
                                <th className="py-2 px-3 font-medium">Colour</th>
                                <th className="py-2 px-3 font-medium">Physical</th>
                                <th className="py-2 px-3 font-medium">Reserved</th>
                                <th className="py-2 px-3 font-medium">Available</th>
                                <th className="py-2 px-3 font-medium">Manual OOS</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E6E2DA]">
                              {prodVariants.map((v, idx) => (
                                <tr key={v.variantId}>
                                  <td className="py-1.5 px-3 font-medium">{v.size}</td>
                                  <td className="py-1.5 px-3">{v.color}</td>
                                  <td className="py-1.5 px-3">
                                    <input
                                      type="number"
                                      min={0}
                                      value={v.physicalStock}
                                      onChange={(e) => {
                                        const val = Math.max(0, Number(e.target.value) || 0);
                                        setProdVariants((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, physicalStock: val } : row
                                          )
                                        );
                                      }}
                                      className="w-16 border border-[#E6E2DA] px-2 py-1 text-xs"
                                    />
                                  </td>
                                  <td className="py-1.5 px-3 text-[#5C564E]">{v.reservedStock}</td>
                                  <td className="py-1.5 px-3 font-semibold text-[#111111]">
                                    {computeVariantAvailable(v)}
                                  </td>
                                  <td className="py-1.5 px-3">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(v.manualOutOfStock)}
                                      onChange={(e) =>
                                        setProdVariants((prev) =>
                                          prev.map((row, i) =>
                                            i === idx
                                              ? { ...row, manualOutOfStock: e.target.checked }
                                              : row
                                          )
                                        )
                                      }
                                    />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-5 text-xs">
                      <div className="flex items-center gap-2">
                        <label htmlFor="prod-status-select" className="font-semibold text-[#111111]">
                          Status
                        </label>
                        <select
                          id="prod-status-select"
                          value={prodStatus}
                          onChange={(e) => setProdStatus(e.target.value as ProductStatus)}
                          className="border border-[#DCD6CC] bg-white px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:border-[#111111]"
                        >
                          <option value="draft">Draft (Not visible)</option>
                          <option value="published">Published (Live on store)</option>
                          <option value="hidden">Hidden (Paused)</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prodFeatured}
                          onChange={(e) => setProdFeatured(e.target.checked)}
                        />
                        <span>Featured</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-[#9E2A2B]">
                        <input
                          type="checkbox"
                          checked={prodManualOOS}
                          onChange={(e) => setProdManualOOS(e.target.checked)}
                        />
                        <span>Manual Out of Stock</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-[#5C564E]">
                        <input
                          type="checkbox"
                          checked={prodArchived}
                          onChange={(e) => setProdArchived(e.target.checked)}
                        />
                        <span>Archive (Keep code permanent)</span>
                      </label>
                    </div>

                    {prodSaveError && (
                      <div
                        role="alert"
                        className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 border border-[#9E2A2B]/25 px-3 py-2.5 break-words overflow-hidden"
                      >
                        {prodSaveError}
                      </div>
                    )}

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
                        <th className="py-3 px-3 font-medium">Stock</th>
                        <th className="py-3 px-3 font-medium">Status</th>
                        <th className="py-3 px-4 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#5C564E]">
                            {products.length === 0
                              ? 'No products in database yet. Click "Seed 5 Starter Items" or "Add Product".'
                              : 'No products match this admin filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((p) => {
                          const st = getProductStatus(p);
                          const isTest = isLegacyTestProduct(p);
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
                            <tr key={p.id} className={isTest ? 'bg-[#FDF0F0]/60' : ''}>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3 min-w-[200px]">
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-12 object-cover object-top bg-[#F3F1EC] shrink-0"
                                  />
                                  <div>
                                    <div className="font-medium text-[#111111] flex flex-wrap items-center gap-1.5">
                                      <span>{p.name}</span>
                                      {isTest && (
                                        <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-[#9E2A2B] text-white uppercase">
                                          Test item
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[#5C564E]">
                                      <span className="font-mono font-semibold text-[#111111]">
                                        {p.productCode || p.sku}
                                      </span>{' '}
                                      · {p.category}
                                    </div>
                                    {costs[p.id]?.meeshoProductCode && (
                                      <div className="text-[10px] font-mono text-[#A68232] mt-0.5">
                                        Ref (Private): {costs[p.id].meeshoProductCode}
                                      </div>
                                    )}
                                    {costs[p.id]?.supplierLink && (
                                      <a
                                        href={costs[p.id].supplierLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block text-[10px] text-[#2D6A4F] hover:underline mt-0.5 truncate max-w-[220px]"
                                      >
                                        Supplier Link (Private)
                                      </a>
                                    )}
                                    {(() => {
                                      const deliv = computeProductDeliveryInfo(p);
                                      if (!deliv) return null;
                                      return (
                                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                          <span
                                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 ${
                                              deliv.isExpired
                                                ? 'bg-[#FDF0F0] text-[#9E2A2B]'
                                                : 'bg-[#F3F1EC] text-[#111111]'
                                            }`}
                                          >
                                            <Truck className="w-2.5 h-2.5 text-[#A68232]" />
                                            {deliv.headline} ({deliv.mode === 'manual' ? 'Manual' : 'Auto'})
                                          </span>
                                          {deliv.mode === 'manual' && (
                                            <span className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                disabled={busyDeliveryId === p.id}
                                                onClick={() => handleNudgeManualDelivery(p, -1)}
                                                className="px-1.5 py-0.5 border border-[#DCD6CC] bg-white hover:border-[#111111] cursor-pointer disabled:opacity-50"
                                                title="Move reach-till date back 1 day"
                                              >
                                                -1d
                                              </button>
                                              <button
                                                type="button"
                                                disabled={busyDeliveryId === p.id}
                                                onClick={() => handleNudgeManualDelivery(p, 1)}
                                                className="px-1.5 py-0.5 border border-[#DCD6CC] bg-white hover:border-[#111111] cursor-pointer disabled:opacity-50"
                                                title="Move reach-till date forward 1 day"
                                              >
                                                +1d
                                              </button>
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className="font-medium text-[#111111]">{ownerName}</span>
                                <div className="text-[10px] text-[#5C564E]">
                                  {costs[p.id]?.sourcingMethod === 'meesho' ? 'Sourced' : 'Own Stock'}
                                </div>
                              </td>
                              <td className="py-3 px-3">{photoCount}</td>
                              <td className="py-3 px-3 font-medium">{formatINR(p.price)}</td>
                              <td className="py-3 px-3">
                                <span className={p.stock <= 0 || p.manualOutOfStock ? 'text-[#9E2A2B] font-semibold' : ''}>
                                  {p.stock}
                                </span>
                                {(p.reservedStockTotal ?? 0) > 0 && (
                                  <div className="text-[10px] text-[#5C564E]">
                                    Res: {p.reservedStockTotal}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <div className="flex flex-col items-start gap-1">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                      p.archived
                                        ? 'bg-[#E6E2DA] text-[#5C564E]'
                                        : st === 'published'
                                        ? 'bg-[#2D6A4F]/15 text-[#2D6A4F]'
                                        : st === 'draft'
                                        ? 'bg-[#C9A24B]/20 text-[#8A6920]'
                                        : 'bg-[#F3F1EC] text-[#5C564E]'
                                    }`}
                                  >
                                    {p.archived ? 'Archived' : st}
                                  </span>
                                  {!p.archived && (
                                    <button
                                      type="button"
                                      disabled={busyStatusId === p.id}
                                      onClick={() =>
                                        handleQuickStatusChange(
                                          p,
                                          st === 'published' ? 'hidden' : 'published'
                                        )
                                      }
                                      className="text-[10px] font-medium text-[#111111] underline hover:text-[#A68232] cursor-pointer disabled:opacity-50"
                                    >
                                      {busyStatusId === p.id
                                        ? 'Saving...'
                                        : st === 'published'
                                        ? 'Hide'
                                        : 'Publish'}
                                    </button>
                                  )}
                                  {!p.archived && st === 'published' && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleProductOOS(p)}
                                      className={`text-[10px] font-medium underline cursor-pointer ${
                                        p.manualOutOfStock || p.stock <= 0
                                          ? 'text-[#9E2A2B]'
                                          : 'text-[#5C564E]'
                                      }`}
                                    >
                                      {p.manualOutOfStock ? 'Mark In Stock' : 'Mark OOS'}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={duplicatingId === p.id}
                                  onClick={() => handleDuplicateProduct(p)}
                                  className="p-1.5 text-[#5C564E] hover:text-[#111111] cursor-pointer disabled:opacity-50"
                                  aria-label={`Duplicate ${p.name}`}
                                  title="Duplicate as Draft"
                                >
                                  <Copy className="w-4 h-4" />
                                </button>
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

            {/* INVENTORY MANAGEMENT & TRANSACTION LOG */}
            {tab === 'inventory' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E2DA]">
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#111111] flex items-center gap-2">
                      <Boxes className="w-7 h-7 text-[#A68232]" />
                      <span>Inventory Management</span>
                    </h1>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Manage physical, reserved, and available stock per variant. Meesho codes stay private to admins only.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-[#E6E2DA] px-3 py-2 w-full sm:w-80">
                    <Search className="w-4 h-4 text-[#5C564E] shrink-0" />
                    <input
                      type="search"
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      placeholder="Search F612 code, name, or Meesho code..."
                      className="flex-1 text-xs bg-transparent focus:outline-none text-[#111111]"
                    />
                  </div>
                </div>

                {/* Inventory Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div className="bg-white border border-[#E6E2DA] p-4">
                    <div className="text-[#5C564E]">Total Variants</div>
                    <div className="text-2xl font-semibold text-[#111111] mt-0.5">{allVariantRows.length}</div>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-4">
                    <div className="text-[#5C564E]">Available Units</div>
                    <div className="text-2xl font-semibold text-[#2D6A4F] mt-0.5">
                      {allVariantRows.reduce((s, r) => s + r.available, 0)}
                    </div>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-4">
                    <div className="text-[#5C564E]">Low Stock Alerts</div>
                    <div className="text-2xl font-semibold text-[#A68232] mt-0.5">{lowStockCount}</div>
                  </div>
                  <div className="bg-white border border-[#E6E2DA] p-4">
                    <div className="text-[#5C564E]">Reserved by Orders</div>
                    <div className="text-2xl font-semibold text-[#111111] mt-0.5">
                      {allVariantRows.reduce((s, r) => s + r.variant.reservedStock, 0)}
                    </div>
                  </div>
                </div>

                {/* Variant Inventory Table */}
                <div className="bg-white border border-[#E6E2DA] overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#E6E2DA] bg-[#F3F1EC] text-[#5C564E]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Product / F612 Code</th>
                        <th className="py-3 px-3 font-medium">Meesho (Private)</th>
                        <th className="py-3 px-3 font-medium">Variant</th>
                        <th className="py-3 px-3 font-medium">Physical</th>
                        <th className="py-3 px-3 font-medium">Reserved</th>
                        <th className="py-3 px-3 font-medium">Available</th>
                        <th className="py-3 px-3 font-medium">Status</th>
                        <th className="py-3 px-4 text-right font-medium">Quick Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2DA]">
                      {allVariantRows
                        .filter(({ product: p, variant: v }) => {
                          const q = invSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            p.name.toLowerCase().includes(q) ||
                            (p.productCode || '').toLowerCase().includes(q) ||
                            (costs[p.id]?.meeshoProductCode || '').toLowerCase().includes(q) ||
                            v.size.toLowerCase().includes(q) ||
                            v.color.toLowerCase().includes(q)
                          );
                        })
                        .map(({ product: p, variant: v, available }) => {
                          const key = `${p.id}::${v.variantId}`;
                          const draftVal = invStockDrafts[key] ?? String(v.physicalStock);
                          const low = isLowStock(available, v.lowStockThreshold ?? 5);
                          const busy = invBusyKey === key;
                          const priv = costs[p.id];
                          return (
                            <tr key={key}>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5 min-w-[180px]">
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    className="w-8 h-10 object-cover object-top bg-[#F3F1EC] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-medium text-[#111111] truncate max-w-[180px]">{p.name}</div>
                                    <div className="text-[11px] font-mono text-[#5C564E]">{p.productCode || p.sku}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px]">
                                {priv?.meeshoProductCode ? (
                                  <span className="text-[#A68232]">{priv.meeshoProductCode}</span>
                                ) : (
                                  <span className="text-[#5C564E]">—</span>
                                )}
                                <div className="text-[10px] font-sans text-[#5C564E]">
                                  {priv?.sourcingMethod === 'meesho' ? 'Meesho' : 'Own'}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className="font-medium">{v.size}</span>
                                <span className="text-[#5C564E]"> · {v.color}</span>
                              </td>
                              <td className="py-3 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={draftVal}
                                  onChange={(e) =>
                                    setInvStockDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  className="w-16 border border-[#E6E2DA] px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="py-3 px-3 text-[#5C564E]">{v.reservedStock}</td>
                              <td className="py-3 px-3 font-semibold">{available}</td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                {v.manualOutOfStock || p.manualOutOfStock ? (
                                  <span className="text-[#9E2A2B] font-semibold">Manual OOS</span>
                                ) : available <= 0 ? (
                                  <span className="text-[#9E2A2B] font-semibold">Out of Stock</span>
                                ) : low ? (
                                  <span className="inline-flex items-center gap-1 text-[#A68232] font-semibold">
                                    <AlertTriangle className="w-3 h-3" /> Low
                                  </span>
                                ) : (
                                  <span className="text-[#2D6A4F] font-medium">In Stock</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleAdjustVariantStock(
                                      p,
                                      v,
                                      Math.max(0, Number(draftVal) || 0),
                                      Boolean(v.manualOutOfStock),
                                      'Admin stock adjustment'
                                    )
                                  }
                                  className="px-2.5 py-1 bg-black text-white text-[11px] font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer disabled:opacity-50"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleAdjustVariantStock(
                                      p,
                                      v,
                                      v.physicalStock,
                                      !v.manualOutOfStock,
                                      v.manualOutOfStock ? 'Re-enabled variant' : 'Manually marked out of stock'
                                    )
                                  }
                                  className="px-2.5 py-1 border border-[#E6E2DA] text-[11px] font-medium hover:border-[#111111] cursor-pointer disabled:opacity-50"
                                >
                                  {v.manualOutOfStock ? 'Restock' : 'Mark OOS'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                {/* Inventory Transaction History */}
                <div className="bg-white border border-[#E6E2DA] p-5 space-y-3">
                  <h2 className="font-display text-2xl text-[#111111]">
                    Inventory Transaction History
                  </h2>
                  {inventoryLogs.length === 0 ? (
                    <p className="text-xs text-[#5C564E]">
                      No stock movement logs yet. Future orders, cancellations, restocks, and manual adjustments appear here automatically.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead className="border-b border-[#E6E2DA] text-[#5C564E]">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Date</th>
                            <th className="py-2 pr-3 font-medium">Product</th>
                            <th className="py-2 pr-3 font-medium">Variant</th>
                            <th className="py-2 pr-3 font-medium">Reason</th>
                            <th className="py-2 pr-3 font-medium">Delta</th>
                            <th className="py-2 pr-3 font-medium">Physical</th>
                            <th className="py-2 font-medium">Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E2DA]/70">
                          {inventoryLogs.slice(0, 60).map((log) => (
                            <tr key={log.id}>
                              <td className="py-2 pr-3 whitespace-nowrap text-[#5C564E]">
                                {formatOrderDate(log.createdAt)}
                              </td>
                              <td className="py-2 pr-3">
                                <span className="font-mono text-[11px] font-semibold mr-1.5">{log.productCode}</span>
                                <span>{log.productName}</span>
                              </td>
                              <td className="py-2 pr-3 whitespace-nowrap">
                                {log.size} · {log.color}
                              </td>
                              <td className="py-2 pr-3 capitalize">{log.reason.replace(/_/g, ' ')}</td>
                              <td className={`py-2 pr-3 font-semibold ${log.delta >= 0 ? 'text-[#2D6A4F]' : 'text-[#9E2A2B]'}`}>
                                {log.delta >= 0 ? `+${log.delta}` : log.delta}
                              </td>
                              <td className="py-2 pr-3 text-[#5C564E]">
                                {log.prevPhysical} → {log.newPhysical}
                              </td>
                              <td className="py-2 text-[#5C564E]">{log.note || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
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
                    <p
                      role="alert"
                      className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 border border-[#9E2A2B]/25 px-3 py-2 break-words overflow-hidden"
                    >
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
                          <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px]">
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
                            {confirmDeleteCat === catName ? (
                              <span className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={deletingCat}
                                  onClick={() => handleDeleteCategory(catName, customDoc?.id)}
                                  className="px-2 py-0.5 bg-[#9E2A2B] text-white font-semibold hover:bg-[#7D2021] cursor-pointer disabled:opacity-60"
                                >
                                  {deletingCat ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingCat}
                                  onClick={() => setConfirmDeleteCat(null)}
                                  className="text-[#5C564E] hover:underline cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setCatError('');
                                  setConfirmDeleteCat(catName);
                                }}
                                className="inline-flex items-center gap-1 text-[#9E2A2B] hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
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

                <div className="flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {renderAdminCategoryFilter()}
                    <div className="flex items-center gap-2 bg-white border border-[#E6E2DA] px-3 py-2 flex-1 max-w-md">
                      <Search className="w-4 h-4 text-[#5C564E] shrink-0" />
                      <input
                        type="search"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Search Order ID, customer, phone, tracking, or F612 code..."
                        className="flex-1 text-xs bg-transparent focus:outline-none text-[#111111]"
                      />
                    </div>
                  </div>
                  <div className="flex overflow-x-auto scrollbar-none gap-1 bg-[#F3F1EC] p-1 max-w-full">
                    {(
                      ['all', 'placed', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned'] as const
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderFilter(st)}
                        className={`px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                          orderFilter === st ? 'bg-white text-[#111111] shadow-sm' : 'text-[#5C564E]'
                        }`}
                      >
                        {st === 'all' ? 'All' : getOrderStatusLabel(st)}
                      </button>
                    ))}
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
                                {(order.isGuestOrder || order.userId === 'guest') && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#C9A24B]/25 text-[#6D5218] uppercase">
                                    Guest
                                  </span>
                                )}
                                <span className="text-[#5C564E] font-normal">·</span>
                                <span className="capitalize text-[#A68232]">{getOrderStatusLabel(order.status)}</span>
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
                            <div className="space-y-2">
                              {order.items.map((it, idx) => (
                                <div key={idx} className="flex items-start justify-between gap-2.5 tabular-nums">
                                  <div className="flex items-start gap-2 min-w-0">
                                    {it.imageUrl && (
                                      <img
                                        src={it.imageUrl}
                                        alt={it.name}
                                        referrerPolicy="no-referrer"
                                        className="w-9 h-11 object-cover object-top bg-[#F3F1EC] border border-[#E6E2DA] shrink-0"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-[#111111] font-medium leading-snug truncate">
                                        {it.name}
                                      </p>
                                      <p className="text-[11px] text-[#5C564E] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                                        {it.color && it.color !== 'Standard' && (
                                          <span className="inline-flex items-center gap-1 font-semibold text-[#111111]">
                                            <span
                                              className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                                                isLightSwatchHex(it.colorHex || suggestColorHex(it.color))
                                                  ? 'border-[#BDB5A8]'
                                                  : 'border-black/15'
                                              }`}
                                              style={{ backgroundColor: it.colorHex || suggestColorHex(it.color) }}
                                              aria-hidden="true"
                                            />
                                            <span>Colour: {it.color}</span>
                                          </span>
                                        )}
                                        <span>Size: {it.size}</span>
                                        <span>· Qty: {it.quantity}</span>
                                        {it.uploadedByName ? ` · ${it.uploadedByName}` : ''}
                                      </p>
                                    </div>
                                  </div>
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
                                  <label className="block font-medium mb-1">Order Status</label>
                                  <select
                                    value={ordStatus}
                                    onChange={(e) => setOrdStatus(e.target.value as OrderStatus)}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  >
                                    <option value="placed">Pending / Placed</option>
                                    <option value="confirmed">Confirmed</option>
                                    <option value="processing">Processing</option>
                                    <option value="shipped">Shipped (Deducts Stock)</option>
                                    <option value="out_for_delivery">Out for Delivery</option>
                                    <option value="delivered">Delivered</option>
                                    <option value="cancelled">Cancelled (Releases Reserve)</option>
                                    <option value="returned">Returned (Manual Restock Only)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-medium mb-1">Payment Status</label>
                                  <select
                                    value={ordPaymentStatus}
                                    onChange={(e) => setOrdPaymentStatus(e.target.value as PaymentStatus)}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  >
                                    <option value="cod_pending">COD Pending</option>
                                    <option value="pending">Pending</option>
                                    <option value="paid">Paid</option>
                                    <option value="failed">Failed</option>
                                    <option value="refunded">Refunded</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-medium mb-1">Return Status</label>
                                  <select
                                    value={ordReturnStatus}
                                    onChange={(e) => setOrdReturnStatus(e.target.value as ReturnStatus)}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  >
                                    <option value="none">None</option>
                                    <option value="requested">Requested</option>
                                    <option value="approved">Approved</option>
                                    <option value="rejected">Rejected</option>
                                    <option value="restocked">Restocked</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-medium mb-1">Refund Status</label>
                                  <select
                                    value={ordRefundStatus}
                                    onChange={(e) => setOrdRefundStatus(e.target.value as RefundStatus)}
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  >
                                    <option value="none">None</option>
                                    <option value="pending">Pending</option>
                                    <option value="processed">Processed</option>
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
                                <div>
                                  <label className="block font-medium mb-1">
                                    Supplier Status (Private)
                                  </label>
                                  <select
                                    value={ordSupplierStatus}
                                    onChange={(e) =>
                                      setOrdSupplierStatus(e.target.value as SupplierFulfilmentStatus)
                                    }
                                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                                  >
                                    <option value="not_applicable">Own Stock / N/A</option>
                                    <option value="pending_order">Pending Supplier Order</option>
                                    <option value="ordered_from_supplier">Ordered on Meesho</option>
                                    <option value="packed">Packed</option>
                                    <option value="dispatched">Dispatched</option>
                                    <option value="delivered">Delivered</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block font-medium mb-1">Internal Partner Note</label>
                                  <input
                                    value={ordNote}
                                    onChange={(e) => setOrdNote(e.target.value)}
                                    placeholder="Private dispatch / Meesho reference note"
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

                              {(order.returnStatus === 'requested' || order.status === 'returned') &&
                                order.returnStatus !== 'restocked' && (
                                  <div className="pt-2 border-t border-[#DCD6CC] flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] text-[#3B3630]">
                                      {order.returnReason ? `Customer reason: "${order.returnReason}" · ` : ''}
                                      Returned stock is NEVER auto-restocked. Inspect item quality first.
                                    </span>
                                    <button
                                      type="button"
                                      disabled={restockingOrderId === order.id}
                                      onClick={() => handleApproveReturnRestock(order)}
                                      className="px-3 py-1.5 bg-[#2D6A4F] text-white text-[11px] font-semibold hover:bg-[#23543E] cursor-pointer disabled:opacity-60"
                                    >
                                      {restockingOrderId === order.id
                                        ? 'Restocking...'
                                        : 'Inspect Return & Approve Restock'}
                                    </button>
                                  </div>
                                )}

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
              <div className="space-y-6 max-w-4xl">
                <div className="pb-5 border-b border-[#E6E2DA]">
                  <h1 className="font-display text-3xl font-semibold text-[#111111]">
                    Promotional Coupons
                  </h1>
                  <p className="text-xs text-[#5C564E] mt-1">
                    Create store-wide codes or coupons for specific products, set an expiry date, and limit how many people can use each code.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveCoupon}
                  className="bg-white border border-[#E6E2DA] p-5 space-y-4 text-xs"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium mb-1">Coupon Code *</label>
                      <input
                        required
                        disabled={Boolean(editingCouponCode)}
                        value={cpCode}
                        onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                        placeholder="EID15"
                        className="w-full border border-[#E6E2DA] px-2.5 py-2 uppercase font-mono disabled:bg-[#F3F1EC]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Discount Type</label>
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
                      <label className="block font-medium mb-1">Value *</label>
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
                    <div>
                      <label className="block font-medium mb-1">Expiry Date (optional)</label>
                      <input
                        type="date"
                        value={cpExpiresAt}
                        onChange={(e) => setCpExpiresAt(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-2.5 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Max Uses (blank = unlimited)</label>
                      <input
                        type="number"
                        min={0}
                        placeholder="e.g. 50"
                        value={cpMaxUses}
                        onChange={(e) => setCpMaxUses(e.target.value)}
                        className="w-full border border-[#E6E2DA] px-2.5 py-2 tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Specific Product Restriction */}
                  <div className="border border-[#E6E2DA] bg-[#FAF9F6] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#111111]">
                          Applicable Products ({cpProductIds.length === 0 ? 'All Products' : `${cpProductIds.length} Selected`})
                        </span>
                        <p className="text-[11px] text-[#5C564E]">
                          Leave none selected for a store-wide coupon, or tick specific clothes below.
                        </p>
                      </div>
                      {cpProductIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCpProductIds([])}
                          className="text-[11px] text-[#9E2A2B] hover:underline cursor-pointer"
                        >
                          Clear selection (All)
                        </button>
                      )}
                    </div>
                    <input
                      type="search"
                      value={cpProductSearch}
                      onChange={(e) => setCpProductSearch(e.target.value)}
                      placeholder="Search products by name or code..."
                      className="w-full bg-white border border-[#E6E2DA] px-2.5 py-1.5 text-xs"
                    />
                    <div className="max-h-44 overflow-y-auto divide-y divide-[#E6E2DA] bg-white border border-[#E6E2DA]">
                      {products
                        .filter((p) => {
                          const q = cpProductSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            p.name.toLowerCase().includes(q) ||
                            (p.productCode || '').toLowerCase().includes(q) ||
                            p.sku.toLowerCase().includes(q) ||
                            p.category.toLowerCase().includes(q)
                          );
                        })
                        .map((p) => {
                          const checked = cpProductIds.includes(p.id);
                          return (
                            <label
                              key={`cp-prod-${p.id}`}
                              className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-[#FAF9F6]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setCpProductIds((prev) => Array.from(new Set([...prev, p.id])));
                                  } else {
                                    setCpProductIds((prev) => prev.filter((id) => id !== p.id));
                                  }
                                }}
                                className="accent-black"
                              />
                              <img
                                src={p.imageUrl}
                                alt=""
                                className="w-7 h-9 object-cover object-top bg-[#F3F1EC] shrink-0"
                              />
                              <span className="flex-1 min-w-0 truncate text-[#111111] font-medium">
                                {p.name}
                              </span>
                              <span className="text-[11px] text-[#5C564E] tabular-nums shrink-0">
                                {formatINR(p.price)}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cpActive}
                        onChange={(e) => setCpActive(e.target.checked)}
                        className="accent-black"
                      />
                      <span className="font-medium text-[#111111]">Coupon is Active</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {editingCouponCode && (
                        <button
                          type="button"
                          onClick={resetCouponForm}
                          className="px-4 py-2 border border-[#DCD6CC] text-[#111111] font-medium hover:border-[#111111] cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2 bg-black text-white font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer"
                      >
                        {editingCouponCode ? `Update ${editingCouponCode}` : 'Save Code'}
                      </button>
                    </div>
                  </div>
                </form>

                <div className="bg-white border border-[#E6E2DA] divide-y divide-[#E6E2DA]">
                  {coupons.length === 0 ? (
                    <p className="p-6 text-sm text-[#5C564E]">No database coupons saved yet.</p>
                  ) : (
                    coupons.map((cp) => {
                      const expired = isCouponExpired(cp);
                      const maxed = isCouponLimitReached(cp);
                      const used = Math.max(0, Number(cp.usedCount) || 0);
                      const max = Math.max(0, Number(cp.maxUses) || 0);
                      const prodCount = Array.isArray(cp.productIds) ? cp.productIds.length : 0;
                      const statusLabel = !cp.active
                        ? 'Paused'
                        : expired
                        ? 'Expired'
                        : maxed
                        ? 'Limit Reached'
                        : 'Active';
                      const statusClass =
                        statusLabel === 'Active'
                          ? 'bg-[#EEF7F2] text-[#2D6A4F]'
                          : 'bg-[#FDF0F0] text-[#9E2A2B]';
                      return (
                        <div key={cp.code} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-sm text-[#111111]">
                                {cp.code}
                              </span>
                              <span className={`px-2 py-0.5 text-[10px] font-semibold ${statusClass}`}>
                                {statusLabel}
                              </span>
                              <span className="text-[#5C564E]">
                                {cp.type === 'percent' ? `${cp.value}% off` : `${formatINR(cp.value)} off`} · Min {formatINR(cp.minOrder)}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#5C564E]">
                              <span>
                                Applies to: <strong className="text-[#111111]">{prodCount > 0 ? `${prodCount} specific product${prodCount === 1 ? '' : 's'}` : 'All products'}</strong>
                              </span>
                              <span>
                                Used: <strong className="text-[#111111]">{max > 0 ? `${used} / ${max}` : `${used} (Unlimited)`}</strong>
                              </span>
                              <span>
                                Expiry: <strong className="text-[#111111]">{cp.expiresAt || 'No expiry'}</strong>
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditCoupon(cp)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E6E2DA] text-[#111111] hover:border-[#111111] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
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
                        </div>
                      );
                    })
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

                {/* Site Maintenance Mode (browse-only with optional countdown timer) */}
                <div className="bg-white border border-[#C9A24B] p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl text-[#111111]">
                        Site Maintenance Mode
                      </h2>
                      <p className="text-xs text-[#5C564E] mt-1">
                        Turn this on while adding or updating products. Customers can still view products, but Add to Bag, Buy Now, and Checkout are paused with your countdown timer.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0 select-none">
                      <input
                        type="checkbox"
                        checked={cfgMaintEnabled}
                        onChange={(e) => setCfgMaintEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#C9A24B]"
                      />
                      <span className={cfgMaintEnabled ? 'text-[#9E2A2B]' : 'text-[#2D6A4F]'}>
                        {cfgMaintEnabled ? 'Maintenance ON' : 'Store Live (OFF)'}
                      </span>
                    </label>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="block font-medium text-[#111111] mb-1.5">
                        Quick Timer (optional — automatically re-opens purchasing when timer ends)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: '15 min', mins: 15 },
                          { label: '30 min', mins: 30 },
                          { label: '1 hour', mins: 60 },
                          { label: '2 hours', mins: 120 },
                          { label: '4 hours', mins: 240 },
                        ].map((preset) => (
                          <button
                            key={preset.mins}
                            type="button"
                            onClick={() => {
                              setCfgMaintEnabled(true);
                              setCfgMaintUntil(buildMaintenanceUntilIso(preset.mins));
                            }}
                            className="px-3 py-1.5 border border-[#DCD6CC] bg-[#FAF8F4] text-[#111111] hover:border-[#C9A24B] font-medium cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setCfgMaintUntil('')}
                          className="px-3 py-1.5 border border-[#DCD6CC] bg-white text-[#5C564E] hover:border-[#111111] cursor-pointer"
                        >
                          No timer (manual)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium mb-1">Custom End Date &amp; Time</label>
                        <input
                          type="datetime-local"
                          value={isoToDatetimeLocal(cfgMaintUntil)}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) {
                              setCfgMaintUntil('');
                              return;
                            }
                            const parsed = new Date(val);
                            if (Number.isFinite(parsed.getTime())) {
                              setCfgMaintUntil(parsed.toISOString());
                            }
                          }}
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Short Message (optional)</label>
                        <input
                          type="text"
                          maxLength={200}
                          value={cfgMaintMsg}
                          onChange={(e) => setCfgMaintMsg(e.target.value)}
                          placeholder="e.g., Adding new arrivals — back soon!"
                          className="w-full border border-[#E6E2DA] px-3 py-2 text-sm bg-white"
                        />
                      </div>
                    </div>

                    {(() => {
                      const previewStatus = getMaintenanceStatus({
                        maintenanceEnabled: cfgMaintEnabled,
                        maintenanceUntil: cfgMaintUntil,
                        maintenanceMessage: cfgMaintMsg,
                      });
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <span className="text-[11px] text-[#5C564E]">
                            {previewStatus.active
                              ? previewStatus.untilMs
                                ? `Purchasing paused until ${new Date(previewStatus.untilMs).toLocaleString()} (${previewStatus.countdownText} left)`
                                : 'Purchasing paused until you turn Maintenance OFF'
                              : 'Store is currently open for browsing & orders.'}
                          </span>
                          <button
                            type="button"
                            disabled={savingMaint}
                            onClick={async () => {
                              setSavingMaint(true);
                              setCfgError('');
                              try {
                                const updated: StorePublicConfig = {
                                  ...storeConfig,
                                  maintenanceEnabled: cfgMaintEnabled,
                                  maintenanceUntil: cfgMaintUntil.trim(),
                                  maintenanceMessage: cfgMaintMsg.trim(),
                                };
                                await saveStorePublicConfig(updated);
                                onStoreConfigChanged(updated);
                                showNotice(
                                  cfgMaintEnabled
                                    ? 'Site Maintenance Mode turned ON (browse only)'
                                    : 'Site Maintenance Mode turned OFF (store is live)'
                                );
                              } catch (err) {
                                setCfgError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Could not save maintenance setting.'
                                );
                              } finally {
                                setSavingMaint(false);
                              }
                            }}
                            className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {savingMaint ? 'Saving...' : 'Save Maintenance Mode'}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Fast Image Hosting (Cloudinary) — moves heavy photos out of Firestore */}
                <div className="bg-white border border-[#C9A24B] p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-2xl text-[#111111]">
                        Fast Image Hosting (Cloudinary)
                      </h2>
                      <p className="text-xs text-[#5C564E] mt-1">
                        Stores product &amp; category photos on Cloudinary (free plan) and saves only tiny links in Firebase — cuts database read/write usage by ~95% and speeds up mobile loading.
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 border shrink-0 self-start sm:self-center ${
                        activeCloudinary.configured
                          ? 'bg-[#2D6A4F]/10 text-[#2D6A4F] border-[#2D6A4F]/40'
                          : 'bg-[#FFF9ED] text-[#8C6D1F] border-[#C9A24B]/60'
                      }`}
                    >
                      {activeCloudinary.configured ? 'Connected' : 'Not Connected'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-medium mb-1">
                        Cloudinary Cloud Name
                      </label>
                      <input
                        type="text"
                        value={cfgCloudName}
                        onChange={(e) => setCfgCloudName(e.target.value.trim())}
                        placeholder="e.g., dxyz12345"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">
                        Unsigned Upload Preset Name
                      </label>
                      <input
                        type="text"
                        value={cfgUploadPreset}
                        onChange={(e) => setCfgUploadPreset(e.target.value.trim())}
                        placeholder="e.g., fashion612_uploads"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm bg-white font-mono"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-[#5C564E]">
                    Never paste your API Secret here. Only use an <strong>Unsigned</strong> upload preset from Cloudinary → Settings → Upload → Add upload preset.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={savingCloudinary}
                      onClick={async () => {
                        const cleanCloud = cfgCloudName.trim();
                        const cleanPreset = cfgUploadPreset.trim();
                        setCfgError('');
                        if ((cleanCloud || cleanPreset) && (!isValidCloudinaryCloudName(cleanCloud) || !isValidCloudinaryPreset(cleanPreset))) {
                          setCfgError('Enter both a valid Cloudinary Cloud Name and Unsigned Upload Preset (letters, numbers, hyphens, underscores only).');
                          return;
                        }
                        setSavingCloudinary(true);
                        try {
                          const updated: StorePublicConfig = {
                            ...storeConfig,
                            cloudinaryCloudName: cleanCloud,
                            cloudinaryUploadPreset: cleanPreset,
                          };
                          await saveStorePublicConfig(updated);
                          onStoreConfigChanged(updated);
                          showNotice(
                            cleanCloud && cleanPreset
                              ? 'Cloudinary image hosting saved! All new photo uploads will use Cloudinary.'
                              : 'Cloudinary settings cleared.'
                          );
                        } catch (err) {
                          setCfgError(
                            formatFriendlyError(err, 'Could not save Cloudinary settings.')
                          );
                        } finally {
                          setSavingCloudinary(false);
                        }
                      }}
                      className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {savingCloudinary ? 'Saving...' : 'Save Image Hosting'}
                    </button>

                    <button
                      type="button"
                      disabled={migratingImages || !resolveCloudinaryConfig({ cloudinaryCloudName: cfgCloudName, cloudinaryUploadPreset: cfgUploadPreset }).configured}
                      onClick={async () => {
                        const cloudCfg = resolveCloudinaryConfig({
                          cloudinaryCloudName: cfgCloudName,
                          cloudinaryUploadPreset: cfgUploadPreset,
                        });
                        if (!cloudCfg.configured) return;
                        setMigratingImages(true);
                        setMigrationError('');
                        setMigrationStatus('Scanning existing photos...');
                        let migratedCount = 0;
                        let updatedDocs = 0;
                        try {
                          // 1. Migrate category thumbnails saved as base64
                          for (const cat of customCategories) {
                            if (cat.imageUrl && isBase64ImageUrl(cat.imageUrl)) {
                              setMigrationStatus(`Uploading category photo: ${cat.name}...`);
                              const url = await uploadImageToCloudinary(cat.imageUrl, cloudCfg, {
                                folder: 'fashion612/categories',
                              });
                              await updateCategoryImageOnlyAdmin(cat.id, url);
                              migratedCount += 1;
                              updatedDocs += 1;
                            }
                          }

                          // 2. Migrate product cover & gallery photos saved as base64
                          for (let i = 0; i < products.length; i += 1) {
                            const prod = products[i];
                            setMigrationStatus(`Checking product ${i + 1}/${products.length}: ${prod.name}...`);

                            const galleryDocs = await fetchProductGallery(prod.id);
                            let galleryChanged = false;
                            const nextGallery = [];
                            for (const g of galleryDocs) {
                              if (isBase64ImageUrl(g.imageUrl)) {
                                setMigrationStatus(`Uploading photo for ${prod.name} (${g.color || 'General'})...`);
                                const url = await uploadImageToCloudinary(g.imageUrl, cloudCfg, {
                                  folder: 'fashion612/products',
                                });
                                nextGallery.push({ id: g.id, color: g.color, imageUrl: url, sortOrder: g.sortOrder });
                                galleryChanged = true;
                                migratedCount += 1;
                              } else {
                                nextGallery.push({ id: g.id, color: g.color, imageUrl: g.imageUrl, sortOrder: g.sortOrder });
                              }
                            }
                            if (galleryChanged) {
                              await saveProductGalleryAdmin(prod.id, nextGallery);
                              updatedDocs += 1;
                            }

                            const oldPrimary = prod.imageUrl || '';
                            const oldList = Array.isArray(prod.imageUrls) && prod.imageUrls.length > 0 ? prod.imageUrls : (oldPrimary ? [oldPrimary] : []);
                            let coverChanged = false;
                            const nextList: string[] = [];
                            for (const u of oldList) {
                              if (isBase64ImageUrl(u)) {
                                // Reuse uploaded gallery link if it matches to avoid duplicate Cloudinary uploads
                                const matchIdx = galleryDocs.findIndex((g) => g.imageUrl === u);
                                if (matchIdx >= 0 && nextGallery[matchIdx]?.imageUrl && !isBase64ImageUrl(nextGallery[matchIdx].imageUrl)) {
                                  nextList.push(nextGallery[matchIdx].imageUrl);
                                } else {
                                  const uploaded = await uploadImageToCloudinary(u, cloudCfg, {
                                    folder: 'fashion612/products',
                                  });
                                  nextList.push(uploaded);
                                  migratedCount += 1;
                                }
                                coverChanged = true;
                              } else {
                                nextList.push(u);
                              }
                            }
                            let nextPrimary = oldPrimary;
                            if (isBase64ImageUrl(oldPrimary)) {
                              const matchIdx = galleryDocs.findIndex((g) => g.imageUrl === oldPrimary);
                              if (matchIdx >= 0 && nextGallery[matchIdx]?.imageUrl && !isBase64ImageUrl(nextGallery[matchIdx].imageUrl)) {
                                nextPrimary = nextGallery[matchIdx].imageUrl;
                              } else if (nextList[0] && !isBase64ImageUrl(nextList[0])) {
                                nextPrimary = nextList[0];
                              } else {
                                nextPrimary = await uploadImageToCloudinary(oldPrimary, cloudCfg, {
                                  folder: 'fashion612/products',
                                });
                                migratedCount += 1;
                              }
                              coverChanged = true;
                            }
                            if (coverChanged) {
                              await updateProductImagesOnlyAdmin(prod.id, nextPrimary, nextList);
                              updatedDocs += 1;
                            }
                          }

                          setMigrationStatus(
                            migratedCount > 0
                              ? `Done! Moved ${migratedCount} photo(s) to Cloudinary (${updatedDocs} item(s) updated).`
                              : 'All existing photos are already fast links — nothing to move!'
                          );
                          await loadAll();
                          onCatalogChanged();
                        } catch (err) {
                          setMigrationError(
                            formatFriendlyError(
                              err,
                              'Migration stopped early. If the database quota is temporarily down, try again once quota resets.'
                            )
                          );
                          setMigrationStatus('');
                        } finally {
                          setMigratingImages(false);
                        }
                      }}
                      className="px-4 py-2.5 border border-[#111111] bg-[#FAF8F4] text-[#111111] text-xs font-semibold hover:bg-black hover:text-[#DFBE6F] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {migratingImages ? 'Moving Photos...' : 'Move Existing Photos to Cloudinary'}
                    </button>
                  </div>

                  {migrationStatus && (
                    <p className="text-xs font-medium text-[#2D6A4F] bg-[#2D6A4F]/10 border border-[#2D6A4F]/30 px-3 py-2">
                      {migrationStatus}
                    </p>
                  )}
                  {migrationError && (
                    <p className="text-xs font-medium text-[#9E2A2B] bg-[#FDF2F2] border border-[#F5C2C2] px-3 py-2">
                      {migrationError}
                    </p>
                  )}
                </div>

                {/* Public Storefront Config */}
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-white border border-[#E6E2DA] p-6 space-y-5"
                >
                  <div>
                    <h2 className="font-display text-2xl text-[#111111]">
                      Partner Contacts, Social Media &amp; Shipping
                    </h2>
                    <p className="text-xs text-[#5C564E] mt-1">
                      Saving here updates Partner 1/2 WhatsApp numbers, business email, city, and support hours everywhere on the website. Leave any social media field blank to hide it.
                    </p>
                  </div>

                  {cfgError && (
                    <div className="bg-[#FDF0F0] border border-[#9E2A2B]/30 text-[#9E2A2B] px-3 py-2 text-xs">
                      {cfgError}
                    </div>
                  )}

                  {!cleanRealPhone(cfgP1Phone) && !cleanRealPhone(cfgWa) && (
                    <div className="bg-[#FFF9ED] border border-[#C9A24B]/60 text-[#5C4A1A] px-3 py-2 text-xs">
                      No WhatsApp number is saved yet. Enter your 10-digit Indian mobile number below (+91 is added automatically for WhatsApp).
                    </div>
                  )}

                  {/* Both Admin Partner Numbers */}
                  <div className="bg-[#F3F1EC] p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-[#111111]">
                        Both Partners&apos; WhatsApp / Phone Numbers
                      </p>
                      <span className="text-[11px] text-[#5C564E]">
                        India (+91) applied automatically on save
                      </span>
                    </div>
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
                        <div className="flex items-stretch">
                          <span className="inline-flex items-center px-2.5 bg-[#E6E2DA]/70 border border-r-0 border-[#E6E2DA] text-xs font-semibold text-[#111111] tabular-nums">
                            +91
                          </span>
                          <input
                            value={cfgP1Phone}
                            onChange={(e) => setCfgP1Phone(e.target.value)}
                            placeholder="10-digit mobile (e.g. 9876543210)"
                            inputMode="tel"
                            className="flex-1 bg-white border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                          />
                        </div>
                        {buildWhatsAppDirectUrl(cfgP1Phone, 'Test message from Fashion 612 Admin') && (
                          <a
                            href={buildWhatsAppDirectUrl(cfgP1Phone, 'Test message from Fashion 612 Admin')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#2D6A4F] hover:underline mt-1"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Test WhatsApp ({formatIndianPhoneDisplay(cfgP1Phone)})</span>
                          </a>
                        )}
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
                        <div className="flex items-stretch">
                          <span className="inline-flex items-center px-2.5 bg-[#E6E2DA]/70 border border-r-0 border-[#E6E2DA] text-xs font-semibold text-[#111111] tabular-nums">
                            +91
                          </span>
                          <input
                            value={cfgP2Phone}
                            onChange={(e) => setCfgP2Phone(e.target.value)}
                            placeholder="10-digit mobile"
                            inputMode="tel"
                            className="flex-1 bg-white border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                          />
                        </div>
                        {buildWhatsAppDirectUrl(cfgP2Phone, 'Test message from Fashion 612 Admin') && (
                          <a
                            href={buildWhatsAppDirectUrl(cfgP2Phone, 'Test message from Fashion 612 Admin')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#2D6A4F] hover:underline mt-1"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Test WhatsApp ({formatIndianPhoneDisplay(cfgP2Phone)})</span>
                          </a>
                        )}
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
                      <label className="block font-medium mb-1">Business Email</label>
                      <input
                        type="email"
                        value={cfgEmail}
                        onChange={(e) => setCfgEmail(e.target.value)}
                        placeholder="support@example.com"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Support Hours</label>
                      <input
                        value={cfgSupportHours}
                        onChange={(e) => setCfgSupportHours(e.target.value)}
                        placeholder="e.g., Mon–Sat, 10 AM – 7 PM IST"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium mb-1">City / Business Address</label>
                      <input
                        value={cfgCityAddress}
                        onChange={(e) => setCfgCityAddress(e.target.value)}
                        placeholder="e.g., Mumbai, Maharashtra"
                        className="w-full border border-[#E6E2DA] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Default Business WhatsApp Number</label>
                      <div className="flex items-stretch">
                        <span className="inline-flex items-center px-2.5 bg-[#E6E2DA]/70 border border-r-0 border-[#E6E2DA] text-xs font-semibold text-[#111111] tabular-nums">
                          +91
                        </span>
                        <input
                          value={cfgWa}
                          onChange={(e) => setCfgWa(e.target.value)}
                          placeholder="Leave blank to use Partner 1 number"
                          inputMode="tel"
                          className="flex-1 border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      {formatWhatsAppDigits(cfgWa) && (
                        <p className="text-[11px] text-[#5C564E] mt-1">
                          Saves as <span className="font-mono">{formatIndianPhoneDisplay(cfgWa)}</span>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block font-medium mb-1">
                        Optional Future UPI ID (Hidden on storefront)
                      </label>
                      <input
                        value={cfgUpi}
                        onChange={(e) => setCfgUpi(e.target.value)}
                        placeholder="Saved for future online payments"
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

                  {/* Honest Payment Gateway Controls */}
                  <div className="border border-[#E6E2DA] bg-[#FAF9F6] p-4 space-y-3 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-[#111111]">
                      <ShieldCheck className="w-4 h-4 text-[#2D6A4F]" />
                      <span>Payment Methods &amp; Razorpay Status</span>
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfgCodEnabled}
                        onChange={(e) => setCfgCodEnabled(e.target.checked)}
                      />
                      <span className="font-medium text-[#111111]">
                        Enable Cash on Delivery (COD) at Checkout
                      </span>
                    </label>
                    <div className="bg-white border border-[#DCD6CC] p-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#111111]">Razorpay Online Payments</span>
                        <span className="text-[11px] font-semibold text-[#9E2A2B]">
                          Not Connected
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5C564E] leading-relaxed">
                        {razorpayStatus.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingCfg}
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer disabled:opacity-50"
                  >
                    {savingCfg ? 'Saving...' : 'Save Store Details'}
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
                    <div>
                      <div className="flex items-stretch">
                        <span className="inline-flex items-center px-2.5 bg-[#E6E2DA]/70 border border-r-0 border-[#E6E2DA] text-xs font-semibold text-[#111111] tabular-nums">
                          +91
                        </span>
                        <input
                          placeholder="Partner 1 Phone"
                          inputMode="tel"
                          value={partners.partnerOnePhone || ''}
                          onChange={(e) =>
                            setPartners((p) => ({ ...p, partnerOnePhone: e.target.value }))
                          }
                          className="flex-1 min-w-0 border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      {formatWhatsAppDigits(partners.partnerOnePhone) && (
                        <a
                          href={buildWhatsAppDirectUrl(
                            partners.partnerOnePhone || '',
                            'Hi! Testing Partner 1 WhatsApp link from Fashion 612 Admin.'
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-[11px] text-[#A68232] hover:underline mt-1"
                        >
                          Test WhatsApp ({formatIndianPhoneDisplay(partners.partnerOnePhone)})
                        </a>
                      )}
                    </div>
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
                      className="border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums self-start"
                    />
                    <input
                      placeholder="Partner 2 Name"
                      value={partners.partnerTwoName}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerTwoName: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm self-start"
                    />
                    <input
                      placeholder="Partner 2 Email"
                      value={partners.partnerTwoEmail}
                      onChange={(e) =>
                        setPartners((p) => ({ ...p, partnerTwoEmail: e.target.value }))
                      }
                      className="border border-[#E6E2DA] px-3 py-2 text-sm self-start"
                    />
                    <div>
                      <div className="flex items-stretch">
                        <span className="inline-flex items-center px-2.5 bg-[#E6E2DA]/70 border border-r-0 border-[#E6E2DA] text-xs font-semibold text-[#111111] tabular-nums">
                          +91
                        </span>
                        <input
                          placeholder="Partner 2 Phone"
                          inputMode="tel"
                          value={partners.partnerTwoPhone || ''}
                          onChange={(e) =>
                            setPartners((p) => ({ ...p, partnerTwoPhone: e.target.value }))
                          }
                          className="flex-1 min-w-0 border border-[#E6E2DA] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      {formatWhatsAppDigits(partners.partnerTwoPhone) && (
                        <a
                          href={buildWhatsAppDirectUrl(
                            partners.partnerTwoPhone || '',
                            'Hi! Testing Partner 2 WhatsApp link from Fashion 612 Admin.'
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-[11px] text-[#A68232] hover:underline mt-1"
                        >
                          Test WhatsApp ({formatIndianPhoneDisplay(partners.partnerTwoPhone)})
                        </a>
                      )}
                    </div>
                    <input
                      readOnly
                      value={`${partners.partnerTwoSplit}%`}
                      className="border border-[#E6E2DA] bg-[#F3F1EC] px-3 py-2 text-sm tabular-nums self-start"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingCfg}
                    className="px-5 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer disabled:opacity-50"
                  >
                    {savingCfg ? 'Saving...' : 'Save Split'}
                  </button>
                </form>

                {/* Partner Admin Invites */}
                <div className="bg-white border border-[#E6E2DA] p-6 space-y-4">
                  <h2 className="font-display text-2xl text-[#111111]">
                    Authorized Partner Admins
                  </h2>
                  <p className="text-xs text-[#5C564E]">
                    Invite a partner&apos;s email below. Once they sign in with Google (or a verified email account), they automatically unlock Partner Admin access. You can remove any other admin below.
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
                    {admins.length === 0 && (
                      <div className="py-2.5 flex justify-between">
                        <span>{PRIMARY_ADMIN_EMAIL}</span>
                        <span className="text-[#A68232] font-medium">Primary Partner</span>
                      </div>
                    )}
                    {admins.map((a) => {
                      const isSelf = a.uid === user.uid;
                      const isOnlyAdmin = admins.length <= 1;
                      const isPrimary = a.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
                      return (
                        <div key={a.uid} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="break-all font-medium text-[#111111]">{a.email}</span>
                            <span className="ml-2 text-[#2D6A4F]">
                              {isPrimary ? 'Primary Partner' : a.label} · Active
                              {isSelf ? ' (You)' : ''}
                            </span>
                          </div>
                          {!isSelf && !isOnlyAdmin && (
                            <button
                              type="button"
                              disabled={busyAdminUid === a.uid}
                              onClick={() => handleRemoveAdmin(a)}
                              className="text-[#9E2A2B] hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              {busyAdminUid === a.uid ? 'Removing...' : 'Remove'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {invites.map((inv) => (
                      <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="min-w-0 break-all">
                          {inv.email} <span className="text-[#5C564E]">({inv.label} · Pending login)</span>
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deletePartnerInvite(inv.id);
                            await loadAll();
                            showNotice('Invite removed.');
                          }}
                          className="text-[#9E2A2B] hover:underline cursor-pointer shrink-0"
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
