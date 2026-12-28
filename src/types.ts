export type ProductCategory = string;

export interface StoreCategory {
  id: string;
  name: string;
  imageUrl?: string;
  sortOrder?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProductStatus = 'draft' | 'published' | 'hidden';

export type OrderStatus =
  | 'placed'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export type PaymentMethod = 'COD' | 'UPI' | 'RAZORPAY';

export type PaymentStatus =
  | 'cod_pending'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded';

export type ReturnStatus =
  | 'none'
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'restocked';

export type RefundStatus = 'none' | 'pending' | 'processed';

export type SourcingMethod = 'own' | 'meesho';

export type SupplierFulfilmentStatus =
  | 'not_applicable'
  | 'pending_order'
  | 'ordered_from_supplier'
  | 'packed'
  | 'dispatched'
  | 'delivered';

export type InventoryLogReason =
  | 'initial_stock'
  | 'order_placed'
  | 'order_shipped'
  | 'order_cancelled'
  | 'return_restocked'
  | 'admin_adjust'
  | 'manual_oos'
  | 'restock';

export interface ProductVariant {
  variantId: string;
  size: string;
  color: string;
  physicalStock: number;
  reservedStock: number;
  manualOutOfStock?: boolean;
  lowStockThreshold?: number;
  updatedAt?: unknown;
}

/** Per-colour gallery image stored under /products/{productId}/gallery/{photoId}. */
export interface ProductGalleryImage {
  id: string;
  /** Colour label this photo belongs to ("" or "Standard" means general/default photo). */
  color: string;
  imageUrl: string;
  sortOrder: number;
  createdAt?: unknown;
}

/** Per-colour variant metadata stored directly on /products/{productId}. */
export interface ProductColorOption {
  name: string;
  hex: string;
  active: boolean;
  /** Optional colour-specific selling price override (uses product.price when omitted/0). */
  price?: number;
  /** Optional main image URL (https:// only; base64 gallery images live in /gallery subcollection). */
  imageUrl?: string;
  sortOrder?: number;
}

export interface Product {
  id: string;
  /** Clean URL slug for /product/<slug>. */
  slug?: string;
  /** Permanent, sequential, immutable public Fashion 612 code (e.g. F612-000001). */
  productCode?: string;
  sku: string;
  name: string;
  category: ProductCategory;
  description: string;
  fabric?: string;
  care?: string;
  sizeChart?: string;
  packContents?: string;
  dispatchTime?: string;
  /** Maximum days to reach (1–60) used in automatic rolling delivery mode or as reference in manual mode. */
  maxDeliveryDays?: number;
  /** 'auto' rolls delivery date forward each day from today + maxDeliveryDays; 'manual' keeps the admin's chosen deliveryDate until updated. */
  deliveryMode?: 'auto' | 'manual';
  /** Fixed reach-till date (YYYY-MM-DD) when deliveryMode is 'manual'. */
  deliveryDate?: string;
  returnPolicy?: string;
  /** Product Highlights & Additional Details (all optional, shown only when filled). */
  fitShape?: string;
  length?: string;
  neck?: string;
  sleeveLength?: string;
  sleeveStyling?: string;
  pattern?: string;
  printOrPatternType?: string;
  netQuantity?: string;
  numberOfPockets?: string;
  occasion?: string;
  hemline?: string;
  brand?: string;
  character?: string;
  genericName?: string;
  countryOfOrigin?: string;
  color?: string;
  colors?: string[];
  colorOptions?: ProductColorOption[];
  previousSlugs?: string[];
  price: number;
  mrp: number;
  /** Aggregate available stock mirrored for quick storefront reads. */
  stock: number;
  reservedStockTotal?: number;
  sizes: string[];
  variants?: ProductVariant[];
  manualOutOfStock?: boolean;
  archived?: boolean;
  /** Product visibility lifecycle: only 'published' items appear on the public store. */
  status?: ProductStatus;
  imageUrl: string;
  imageUrls?: string[];
  uploadedByAdminId?: 'partner1' | 'partner2';
  uploadedByName?: string;
  uploadedByPhone?: string;
  badge?: string;
  featured: boolean;
  active: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Strictly admin-only private product record stored under /productCosts/{productId}. */
export interface ProductCost {
  productId: string;
  costPrice: number;
  internalNotes?: string;
  /** Private supplier / source URL — NEVER stored on /products or exposed to customers. */
  supplierLink?: string;
  /** Private Meesho product code — NEVER stored on /products or exposed to customers. */
  meeshoProductCode?: string;
  sourcingMethod?: SourcingMethod;
  supplierNotes?: string;
  updatedAt?: unknown;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productCode?: string;
  productName: string;
  variantId: string;
  size: string;
  color: string;
  prevPhysical: number;
  newPhysical: number;
  prevReserved: number;
  newReserved: number;
  delta: number;
  reason: InventoryLogReason;
  orderId?: string;
  note?: string;
  actorUid: string;
  actorRole: 'customer' | 'admin';
  createdAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  houseBuilding: string;
  streetLocality: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault?: boolean;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  productCode?: string;
  sku: string;
  name: string;
  category: ProductCategory;
  size: string;
  color?: string;
  colorHex?: string;
  variantId?: string;
  price: number;
  mrp: number;
  quantity: number;
  imageUrl: string;
  uploadedByAdminId?: 'partner1' | 'partner2';
  uploadedByName?: string;
  uploadedByPhone?: string;
}

export interface OrderItem {
  productId: string;
  productCode?: string;
  sku: string;
  name: string;
  size: string;
  color?: string;
  colorHex?: string;
  variantId?: string;
  price: number;
  quantity: number;
  imageUrl: string;
  uploadedByAdminId?: 'partner1' | 'partner2';
  uploadedByName?: string;
  uploadedByPhone?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  isGuestOrder?: boolean;
  customerEmail: string;
  customerName: string;
  phone: string;
  address: string;
  houseBuilding?: string;
  streetLocality?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  billingAddress?: string;
  items: OrderItem[];
  assignedAdmins?: string[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  couponCode?: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  status: OrderStatus;
  returnStatus?: ReturnStatus;
  returnReason?: string;
  refundStatus?: RefundStatus;
  stockReserved?: boolean;
  stockDeducted?: boolean;
  idempotencyKey?: string;
  courierName?: string;
  trackingId?: string;
  termsAccepted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Non-PII public lookup doc keyed by ORDERNUMBER_PHONE10 for guest order tracking. */
export interface OrderTrackingRecord {
  orderNumber: string;
  trackingId?: string;
  status: OrderStatus;
  courierName?: string;
  paymentMethod: PaymentMethod;
  total: number;
  itemCount: number;
  itemsSummary?: string;
  city: string;
  state: string;
  updatedAt?: unknown;
}

/** Admin-only private order financial & supplier fulfilment metadata (/orderFinancials/{orderId}). */
export interface OrderFinancial {
  orderId: string;
  costTotal: number;
  netProfit: number;
  internalNote?: string;
  supplierFulfilmentStatus?: SupplierFulfilmentStatus;
  updatedAt?: unknown;
}

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  termsAccepted?: boolean;
  termsAcceptedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  active: boolean;
  /** Empty or omitted = applies store-wide; non-empty = applies only to these product IDs. */
  productIds?: string[];
  /** Optional expiry date (YYYY-MM-DD, inclusive until end of day IST). */
  expiresAt?: string;
  /** Optional max total redemptions (0 or omitted = unlimited). */
  maxUses?: number;
  /** Total times this coupon has been redeemed on placed orders. */
  usedCount?: number;
  updatedAt?: unknown;
}

export interface StorePublicConfig {
  whatsappNumber: string;
  partnerOneName?: string;
  partnerOnePhone?: string;
  partnerTwoName?: string;
  partnerTwoPhone?: string;
  businessEmail?: string;
  cityAddress?: string;
  supportHours?: string;
  instagramHandle: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  otherSocialLabel?: string;
  otherSocialUrl?: string;
  upiId: string;
  announcement?: string;
  shippingFee: number;
  freeShippingThreshold: number;
  codEnabled?: boolean;
  /** Keep false until a real server-verified Razorpay integration is configured. */
  onlinePaymentsEnabled?: boolean;
  /** Lowercase names of deleted built-in categories so they stay removed everywhere. */
  hiddenCategories?: string[];
  /** When true, customers can browse products but cannot add to bag or place orders. */
  maintenanceEnabled?: boolean;
  /** Optional ISO timestamp when maintenance automatically ends. */
  maintenanceUntil?: string;
  /** Optional custom message shown during maintenance. */
  maintenanceMessage?: string;
  /** Non-secret Cloudinary cloud name for fast external image hosting. */
  cloudinaryCloudName?: string;
  /** Non-secret Cloudinary UNSIGNED upload preset name (never store API secrets here). */
  cloudinaryUploadPreset?: string;
  updatedAt?: unknown;
}

export interface StoreSiteTexts {
  greetingPrefix: string;
  searchPlaceholder: string;
  deliveryEmptyLabel: string;
  allCategoryLabel: string;
  collectionEyebrow: string;
  collectionHeading: string;
  offerBadgeText: string;
  storyEyebrow: string;
  storyHeading: string;
  storyBody: string;
  trustOneTitle: string;
  trustOneBody: string;
  trustTwoTitle: string;
  trustTwoBody: string;
  trustThreeTitle: string;
  trustThreeBody: string;
  loginSideTagline: string;
  loginHeading: string;
  loginSubtitle: string;
  loginFooterNote: string;
  checkoutGateTitle: string;
  checkoutGateSubtitle: string;
  termsTitle: string;
  termsCheckboxLabel: string;
  termsBody: string;
  footerDescription: string;
  footerCopyright: string;
  footerSubline: string;
  updatedAt?: unknown;
}

export interface PartnerSettings {
  partnerOneName: string;
  partnerOneEmail: string;
  partnerOnePhone?: string;
  partnerOneSplit: number;
  partnerTwoName: string;
  partnerTwoEmail: string;
  partnerTwoPhone?: string;
  partnerTwoSplit: number;
  updatedAt?: unknown;
}

export interface AdminMember {
  uid: string;
  email: string;
  label: string;
  inviteId?: string;
  createdAt?: unknown;
}

export interface PartnerInvite {
  id: string;
  email: string;
  label: string;
  invitedBy: string;
  createdAt?: unknown;
}

export type LegalPageId =
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'shipping'
  | 'returns'
  | 'cancellation';

export type AppView = 'store' | 'login' | 'account' | 'admin' | 'track' | 'legal';
