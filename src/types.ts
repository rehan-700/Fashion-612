export type ProductCategory = string;

export interface StoreCategory {
  id: string;
  name: string;
  imageUrl?: string;
  sortOrder?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'COD' | 'UPI';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  description: string;
  fabric?: string;
  care?: string;
  color?: string;
  price: number;
  mrp: number;
  stock: number;
  sizes: string[];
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

export interface ProductCost {
  productId: string;
  costPrice: number;
  internalNotes?: string;
  updatedAt?: unknown;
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

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  size: string;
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
  sku: string;
  name: string;
  size: string;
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
  customerEmail: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItem[];
  assignedAdmins?: string[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  couponCode?: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  status: OrderStatus;
  courierName?: string;
  trackingId?: string;
  termsAccepted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderFinancial {
  orderId: string;
  costTotal: number;
  netProfit: number;
  internalNote?: string;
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
  updatedAt?: unknown;
}

export interface StorePublicConfig {
  whatsappNumber: string;
  partnerOneName?: string;
  partnerOnePhone?: string;
  partnerTwoName?: string;
  partnerTwoPhone?: string;
  instagramHandle: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  otherSocialLabel?: string;
  otherSocialUrl?: string;
  upiId: string;
  announcement?: string;
  shippingFee: number;
  freeShippingThreshold: number;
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

export type AppView = 'store' | 'login' | 'account' | 'admin' | 'track';
