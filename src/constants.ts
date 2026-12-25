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
  whatsappNumber: '919876543210',
  partnerOneName: 'Partner 1',
  partnerOnePhone: '919876543210',
  partnerTwoName: 'Partner 2',
  partnerTwoPhone: '',
  instagramHandle: '',
  facebookUrl: '',
  youtubeUrl: '',
  otherSocialLabel: '',
  otherSocialUrl: '',
  upiId: 'fashion612@upi',
  announcement: 'Free shipping above ₹999 · Cash on Delivery available',
  shippingFee: 79,
  freeShippingThreshold: 999,
  codEnabled: true,
  onlinePaymentsEnabled: false,
};

export const DEFAULT_SITE_TEXTS: StoreSiteTexts = {
  greetingPrefix: 'Hello',
  searchPlaceholder: 'Search by keyword, fabric, or product ID',
  deliveryEmptyLabel: 'Set delivery PIN code',
  allCategoryLabel: 'For You',
  collectionEyebrow: 'Curated Selection',
  collectionHeading: 'Explore Collection',
  offerBadgeText: 'Save 10% with WELCOME10',
  storyEyebrow: 'The Fashion 612 Promise',
  storyHeading: 'Handpicked styles crafted for real Indian celebrations.',
  storyBody:
    'Founded in 2026, Fashion 612 brings together graceful ethnic silhouettes and effortless modern wear under one roof. Every order is quality-checked before dispatch and backed by responsive support directly from our team.',
  trustOneTitle: 'Pan-India Shipping',
  trustOneBody: 'Free delivery above ₹999. Dispatched within 24–48 hours.',
  trustTwoTitle: 'Cash on Delivery (COD)',
  trustTwoBody: 'Pay safely at your doorstep. Online prepaid checkout (Razorpay) coming soon.',
  trustThreeTitle: 'Easy Size Exchange',
  trustThreeBody: 'Simple 7-day size exchange assistance via WhatsApp support.',
  loginSideTagline:
    'Curated Indian ethnic & contemporary apparel. Sign up to save your delivery details, track orders, and enjoy seamless checkout.',
  loginHeading: 'Welcome to Fashion 612',
  loginSubtitle:
    'Sign in or create your account with Google. All buyers complete delivery details before placing an order.',
  loginFooterNote:
    'Your personal details (name, mobile number, email, and delivery address) are strictly private and visible only to authorized Fashion 612 admins for fulfilling your orders.',
  checkoutGateTitle: 'Sign up & verify details to purchase',
  checkoutGateSubtitle:
    'For secure delivery and order tracking, every buyer must sign in, complete their name, mobile number, and full delivery address, and accept our privacy terms before placing an order.',
  termsTitle: 'Order Privacy & Terms and Conditions',
  termsCheckboxLabel:
    'I confirm these details are accurate and agree that my name, mobile number, email, and delivery address are shared strictly with Fashion 612 admins only for fulfilling, shipping, and supporting my orders, and will not be misused or sold to third parties.',
  termsBody:
    'By registering and placing an order on Fashion 612, you agree to the following:\n\n1. Purpose of Data Collection: Your full name, mobile number, email address, and complete delivery address (including city, state, and PIN code) are collected strictly to confirm, process, pack, ship, and provide customer support or size-exchange updates for your Fashion 612 orders.\n\n2. Restricted Admin-Only Access: Your personal information is stored privately and is accessible only to authorized Fashion 612 administrators for order fulfillment and courier coordination. Other customers cannot view your details.\n\n3. Strict Non-Misuse Guarantee: Fashion 612 commits that your contact details and address will never be sold, rented, publicly posted, or misused for unauthorized purposes.\n\n4. Order Accuracy & Delivery: Please verify that your mobile number and delivery address are accurate so our delivery partner can reach you smoothly. You may update your saved details anytime from My Account.\n\n5. Cancellations & Exchanges: Orders may be cancelled while in "Order Placed" status from My Account. Size-exchange requests are supported within 7 days of delivery.',
  footerDescription:
    'Curated Indian ethnic and contemporary apparel selected for craft, comfort, and timeless style. Dispatched across India with Cash on Delivery support.',
  footerCopyright: '© 2026 Fashion 612. All rights reserved.',
  footerSubline: 'Since 2026 · Pan-India Boutique',
};

export const DEFAULT_PARTNER_SETTINGS: PartnerSettings = {
  partnerOneName: 'Partner 1',
  partnerOneEmail: PRIMARY_ADMIN_EMAIL,
  partnerOnePhone: '919876543210',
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

export const STARTER_PRODUCTS: Product[] = [
  {
    id: 'f612-anarkali-emerald',
    productCode: 'F612-000001',
    sku: 'F612-KR-01',
    name: 'Emerald Banarasi Silk Anarkali Set',
    category: 'Kurtis',
    description:
      'Floor-grazing emerald Banarasi silk blend Anarkali finished with antique gold zari borders, matched with churidar bottoms and a woven silk dupatta. Tailored for festive evenings and intimate weddings.',
    fabric: 'Banarasi Silk Blend',
    care: 'Dry clean recommended',
    color: 'Emerald Green / Antique Gold',
    colors: ['Emerald Green / Antique Gold'],
    price: 1699,
    mrp: 2999,
    stock: 14,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageUrl: '/src/assets/images/prod_emerald_anarkali_1798141964922.jpg',
    badge: 'Bestseller',
    featured: true,
    active: true,
    ratingAvg: 4.8,
    ratingCount: 18,
  },
  {
    id: 'f612-saree-blush',
    productCode: 'F612-000002',
    sku: 'F612-SR-02',
    name: 'Blush Rose Embroidered Organza Saree',
    category: 'Sarees',
    description:
      'Feather-light blush rose organza drape accented with fine gold floral resham embroidery along the scalloped pallu and borders. Includes an unstitched matching silk blouse piece.',
    fabric: 'Pure Sheer Organza',
    care: 'Dry clean only',
    color: 'Blush Rose / Gold',
    colors: ['Blush Rose / Gold'],
    price: 1899,
    mrp: 3499,
    stock: 9,
    sizes: ['Free Size'],
    imageUrl: '/src/assets/images/prod_blush_saree_1798141964042.jpg',
    badge: 'New Arrival',
    featured: true,
    active: true,
    ratingAvg: 4.9,
    ratingCount: 24,
  },
  {
    id: 'f612-lehenga-obsidian',
    productCode: 'F612-000003',
    sku: 'F612-LH-03',
    name: 'Obsidian & Gold Heritage Lehenga Set',
    category: 'Lehengas',
    description:
      'Statement jet-black festive lehenga richly adorned with paisley antique gold thread embroidery, coordinated blouse, and a sheer gold-bordered net dupatta with fine hand-finished edges.',
    fabric: 'Raw Silk Blend with Net Dupatta',
    care: 'Dry clean only',
    color: 'Obsidian Black / Antique Gold',
    colors: ['Obsidian Black / Antique Gold'],
    price: 2799,
    mrp: 4999,
    stock: 6,
    sizes: ['S', 'M', 'L', 'XL'],
    imageUrl: '/src/assets/images/prod_obsidian_lehenga_1798141965655.jpg',
    badge: 'Limited Edit',
    featured: true,
    active: true,
    ratingAvg: 4.9,
    ratingCount: 11,
  },
  {
    id: 'f612-coord-champagne',
    productCode: 'F612-000004',
    sku: 'F612-CS-04',
    name: 'Champagne Tonal Embroidered Co-ord Set',
    category: 'Co-ord Sets',
    description:
      'Effortless two-piece Indo-western set crafted in breathable champagne cotton-linen with refined tonal yoke embroidery, mandarin notch collar, and tailored ankle-length trousers.',
    fabric: 'Cotton Linen Blend',
    care: 'Gentle cold hand wash',
    color: 'Champagne Beige',
    colors: ['Champagne Beige'],
    price: 1199,
    mrp: 1999,
    stock: 22,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    imageUrl: '/src/assets/images/prod_ivory_coord_1798141965324.jpg',
    badge: 'Everyday Edit',
    featured: true,
    active: true,
    ratingAvg: 4.7,
    ratingCount: 15,
  },
  {
    id: 'f612-kurta-charcoal-men',
    productCode: 'F612-000005',
    sku: 'F612-MN-05',
    name: 'Charcoal Silk Kurta & Gold Nehru Jacket',
    category: 'Menswear',
    description:
      'Sharp three-piece festive ensemble combining a tailored charcoal silk-cotton kurta and straight trousers with a textured antique gold jacquard Nehru jacket finished with brass buttons.',
    fabric: 'Silk Cotton & Jacquard Brocade',
    care: 'Dry clean recommended',
    color: 'Charcoal Black / Antique Gold',
    colors: ['Charcoal Black / Antique Gold'],
    price: 2299,
    mrp: 3899,
    stock: 11,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageUrl: '/src/assets/images/prod_mens_sherwani_kurta_1798141965193.jpg',
    badge: 'Festive Edit',
    featured: true,
    active: true,
    ratingAvg: 4.8,
    ratingCount: 9,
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
