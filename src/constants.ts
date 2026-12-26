import {
  Coupon,
  PartnerSettings,
  Product,
  ProductCategory,
  ProductCost,
  StorePublicConfig,
  StoreSiteTexts,
} from './types';

export const BRAND_LOGO_URL =
  '/assets/aistudio/file_00000000844492118b719f9c4009253d_71422238.png';

export const STORE_SHARE_URL = 'https://fashion612.netlify.app/';

export const PRODUCT_IMAGE_PRESETS = [
  {
    label: 'Emerald Banarasi Anarkali',
    url: '/src/assets/images/prod_emerald_anarkali_1798141964922.jpg',
  },
  {
    label: 'Blush Organza Saree',
    url: '/src/assets/images/prod_blush_saree_1798141964042.jpg',
  },
  {
    label: 'Obsidian Gold Lehenga',
    url: '/src/assets/images/prod_obsidian_lehenga_1798141965655.jpg',
  },
  {
    label: 'Champagne Co-ord Set',
    url: '/src/assets/images/prod_ivory_coord_1798141965324.jpg',
  },
  {
    label: 'Charcoal Nehru Kurta Set',
    url: '/src/assets/images/prod_mens_sherwani_kurta_1798141965193.jpg',
  },
];

export const CATEGORY_THUMBNAILS: Record<ProductCategory | 'All', string> = {
  All: '/src/assets/images/prod_obsidian_lehenga_1798141965655.jpg',
  Kurtis: '/src/assets/images/prod_emerald_anarkali_1798141964922.jpg',
  Sarees: '/src/assets/images/prod_blush_saree_1798141964042.jpg',
  Lehengas: '/src/assets/images/prod_obsidian_lehenga_1798141965655.jpg',
  'Co-ord Sets': '/src/assets/images/prod_ivory_coord_1798141965324.jpg',
  Menswear: '/src/assets/images/prod_mens_sherwani_kurta_1798141965193.jpg',
};

export const PRIMARY_ADMIN_EMAIL = 'khanrehanmd.123@gmail.com';

export const CATEGORIES: ProductCategory[] = [
  'Kurtis',
  'Sarees',
  'Lehengas',
  'Co-ord Sets',
  'Menswear',
];

export const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'];

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const DEFAULT_STORE_CONFIG: StorePublicConfig = {
  whatsappNumber: '',
  partnerOneName: 'Partner 1',
  partnerOnePhone: '',
  partnerTwoName: 'Partner 2',
  partnerTwoPhone: '',
  businessEmail: '',
  cityAddress: '',
  supportHours: '10 AM – 8 PM (Mon–Sun)',
  instagramHandle: '',
  facebookUrl: '',
  youtubeUrl: '',
  otherSocialLabel: '',
  otherSocialUrl: '',
  upiId: '',
  announcement: 'Free delivery above ₹999 · Cash on Delivery available',
  shippingFee: 79,
  freeShippingThreshold: 999,
  codEnabled: true,
  onlinePaymentsEnabled: false,
  hiddenCategories: [],
};

export const DEFAULT_SITE_TEXTS: StoreSiteTexts = {
  greetingPrefix: 'Hello',
  searchPlaceholder: 'Search kurtis, sarees, lehengas, or product code',
  deliveryEmptyLabel: 'Set delivery PIN code',
  allCategoryLabel: 'For You',
  collectionEyebrow: 'Fashion 612 Store',
  collectionHeading: 'Shop All Styles',
  offerBadgeText: 'Save 10% with WELCOME10',
  storyEyebrow: 'About Fashion 612',
  storyHeading: 'New styles added every week.',
  storyBody:
    'Fashion 612 offers kurtis, sarees, lehengas, co-ord sets, and menswear with delivery across India. Every order is checked before dispatch, and you can pay by Cash on Delivery or reach us on WhatsApp for sizing help.',
  trustOneTitle: 'Free Delivery Over ₹999',
  trustOneBody: 'Delivery across India. Most orders ship in 1–3 working days.',
  trustTwoTitle: 'Cash on Delivery Available',
  trustTwoBody: 'Pay cash at your doorstep when your order arrives.',
  trustThreeTitle: 'Easy Size Help',
  trustThreeBody: '7-day size exchange support — message us on WhatsApp.',
  loginSideTagline:
    'Sign in or create an account to save your address, track orders, and keep your wishlist synced. You can also place Cash on Delivery orders as a guest.',
  loginHeading: 'Sign in to Fashion 612',
  loginSubtitle:
    'Use your email and password or continue with Google.',
  loginFooterNote:
    'Your name, mobile number, email, and delivery address are kept private and used only to deliver and support your orders.',
  checkoutGateTitle: 'Checkout your order',
  checkoutGateSubtitle:
    'Place a Cash on Delivery order as a guest with just your name, mobile number, and delivery address — or sign in to save it to your account.',
  termsTitle: 'Order Privacy & Terms',
  termsCheckboxLabel:
    'I confirm my delivery details are correct and agree that Fashion 612 may use them only to pack, ship, and support my order.',
  termsBody:
    'By placing an order on Fashion 612, you agree to the following:\n\n1. Order Details: Your name, mobile number, email (if provided), and delivery address are used only to confirm, ship, and support your order.\n\n2. Private Access: Your personal information is kept private and visible only to Fashion 612 admins handling order fulfillment and delivery.\n\n3. No Selling of Data: We never sell, rent, or publicly share your phone number or address.\n\n4. Delivery Accuracy: Please double-check your mobile number and PIN code so the courier can reach you.\n\n5. Cancellations & Exchanges: Orders can be cancelled while in "Pending" status. Size exchange requests are supported within 7 days of delivery.',
  footerDescription:
    'Kurtis, sarees, lehengas, co-ord sets, and menswear with delivery across India. Cash on Delivery available.',
  footerCopyright: '© 2026 Fashion 612. All rights reserved.',
  footerSubline: 'Since 2026 · Cash on Delivery Available',
};

export const DEFAULT_PARTNER_SETTINGS: PartnerSettings = {
  partnerOneName: 'Partner 1',
  partnerOneEmail: PRIMARY_ADMIN_EMAIL,
  partnerOnePhone: '',
  partnerOneSplit: 50,
  partnerTwoName: 'Partner 2',
  partnerTwoEmail: '',
  partnerTwoPhone: '',
  partnerTwoSplit: 50,
};

export const DEFAULT_COUPONS: Coupon[] = [
  {
    code: 'WELCOME10',
    type: 'percent',
    value: 10,
    minOrder: 799,
    active: true,
  },
  {
    code: 'FESTIVE200',
    type: 'flat',
    value: 200,
    minOrder: 1499,
    active: true,
  },
];

// Starter sample products ALWAYS default to status: 'draft' and active: false
// so customers never see sample/seed products on the public storefront.
export const STARTER_PRODUCTS: Product[] = [
  {
    id: 'f612-anarkali-emerald',
    slug: 'emerald-banarasi-silk-anarkali-set',
    productCode: 'F612-000001',
    sku: 'F612-KR-01',
    name: 'Emerald Banarasi Silk Anarkali Set',
    category: 'Kurtis',
    description:
      'Emerald Banarasi silk blend Anarkali with gold zari borders, matching churidar bottoms, and a woven silk dupatta.',
    fabric: 'Banarasi Silk Blend',
    care: '',
    color: 'Emerald Green / Antique Gold',
    colors: ['Emerald Green / Antique Gold'],
    price: 1699,
    mrp: 2999,
    stock: 14,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageUrl: '/src/assets/images/prod_emerald_anarkali_1798141964922.jpg',
    badge: 'Bestseller',
    featured: true,
    active: false,
    status: 'draft',
    ratingAvg: 0,
    ratingCount: 0,
  },
  {
    id: 'f612-saree-blush',
    slug: 'blush-rose-embroidered-organza-saree',
    productCode: 'F612-000002',
    sku: 'F612-SR-02',
    name: 'Blush Rose Embroidered Organza Saree',
    category: 'Sarees',
    description:
      'Blush rose organza saree with floral gold thread embroidery on the pallu and border. Includes an unstitched matching blouse piece.',
    fabric: 'Organza',
    care: '',
    color: 'Blush Rose / Gold',
    colors: ['Blush Rose / Gold'],
    price: 1899,
    mrp: 3499,
    stock: 9,
    sizes: ['Free Size'],
    imageUrl: '/src/assets/images/prod_blush_saree_1798141964042.jpg',
    badge: 'New Arrival',
    featured: true,
    active: false,
    status: 'draft',
    ratingAvg: 0,
    ratingCount: 0,
  },
  {
    id: 'f612-lehenga-obsidian',
    slug: 'obsidian-gold-heritage-lehenga-set',
    productCode: 'F612-000003',
    sku: 'F612-LH-03',
    name: 'Obsidian & Gold Heritage Lehenga Set',
    category: 'Lehengas',
    description:
      'Black festive lehenga with gold paisley thread embroidery, matching blouse, and a gold-bordered net dupatta.',
    fabric: 'Raw Silk Blend with Net Dupatta',
    care: '',
    color: 'Obsidian Black / Antique Gold',
    colors: ['Obsidian Black / Antique Gold'],
    price: 2799,
    mrp: 4999,
    stock: 6,
    sizes: ['S', 'M', 'L', 'XL'],
    imageUrl: '/src/assets/images/prod_obsidian_lehenga_1798141965655.jpg',
    badge: 'Limited Edit',
    featured: true,
    active: false,
    status: 'draft',
    ratingAvg: 0,
    ratingCount: 0,
  },
  {
    id: 'f612-coord-champagne',
    slug: 'champagne-tonal-embroidered-co-ord-set',
    productCode: 'F612-000004',
    sku: 'F612-CS-04',
    name: 'Champagne Tonal Embroidered Co-ord Set',
    category: 'Co-ord Sets',
    description:
      'Two-piece champagne cotton-linen co-ord set with yoke embroidery, mandarin collar, and ankle-length trousers.',
    fabric: 'Cotton Linen Blend',
    care: '',
    color: 'Champagne Beige',
    colors: ['Champagne Beige'],
    price: 1199,
    mrp: 1999,
    stock: 22,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    imageUrl: '/src/assets/images/prod_ivory_coord_1798141965324.jpg',
    badge: 'Everyday Edit',
    featured: true,
    active: false,
    status: 'draft',
    ratingAvg: 0,
    ratingCount: 0,
  },
  {
    id: 'f612-kurta-charcoal-men',
    slug: 'charcoal-silk-kurta-gold-nehru-jacket',
    productCode: 'F612-000005',
    sku: 'F612-MN-05',
    name: 'Charcoal Silk Kurta & Gold Nehru Jacket',
    category: 'Menswear',
    description:
      'Three-piece men’s festive set with a charcoal silk-cotton kurta, straight trousers, and a textured gold jacquard Nehru jacket.',
    fabric: 'Silk Cotton & Jacquard',
    care: '',
    color: 'Charcoal Black / Antique Gold',
    colors: ['Charcoal Black / Antique Gold'],
    price: 2299,
    mrp: 3899,
    stock: 11,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageUrl: '/src/assets/images/prod_mens_sherwani_kurta_1798141965193.jpg',
    badge: 'Festive Edit',
    featured: true,
    active: false,
    status: 'draft',
    ratingAvg: 0,
    ratingCount: 0,
  },
];

// Admin-only starter costs (seeded strictly to /productCosts, never exposed in /products)
export const STARTER_PRODUCT_COSTS: ProductCost[] = [
  { productId: 'f612-anarkali-emerald', costPrice: 1020, sourcingMethod: 'own', internalNotes: 'Standard batch margin' },
  { productId: 'f612-saree-blush', costPrice: 1150, sourcingMethod: 'own', internalNotes: 'Includes blouse piece' },
  { productId: 'f612-lehenga-obsidian', costPrice: 1680, sourcingMethod: 'own', internalNotes: 'Semi-stitched set' },
  { productId: 'f612-coord-champagne', costPrice: 680, sourcingMethod: 'own', internalNotes: 'Fast-moving casual set' },
  { productId: 'f612-kurta-charcoal-men', costPrice: 1380, sourcingMethod: 'own', internalNotes: '3-piece mens festive' },
];
