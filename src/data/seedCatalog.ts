import { doc, collection, getDocs, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { BusinessSettings, Category, Coupon, Product, Promotion, Review } from '../types/ecommerce';

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  id: 'default',
  brandName: 'MK wears',
  tagline: 'Contemporary Pakistani Wearables & Everyday Essentials',
  logoUrl: '',
  contactEmail: 'maazkamilsangal@gmail.com',
  phoneNumber: '+92 300 4128901',
  whatsappNumber: '+923004128901',
  address: '24-B MM Alam Road, Gulberg III, Lahore, Pakistan',
  instagramUrl: 'https://instagram.com/mkwears.pk',
  facebookUrl: 'https://facebook.com/mkwears.pk',
  currency: 'PKR',
  defaultShippingFeePkr: 250,
  freeShippingThresholdPkr: 5000,
  abandonedCartMinutes: 45,
  allowCancelStatuses: ['Pending', 'Confirmed'],
  heroBannerTitle: 'Tailored for Everyday Movement Across Pakistan',
  heroBannerSubtitle:
    'Breathable cotton-linen overshirts, 420gsm French-terry fleece, and utility trousers crafted for Lahore afternoons and Islamabad evenings.',
  heroBannerImage: '/src/assets/images/hero_mkwears_lookbook_1795793267493.jpg',
  heroCtaText: 'Shop New Arrivals',
  promoBannerEnabled: true,
  promoBannerText: 'Winter Drop Live — Free nationwide COD delivery on orders over PKR 5,000 · Use code MKW10',
  promoBannerEndsAt: new Date(Date.now() + 5 * 86400000).toISOString(),
  shippingPolicyText:
    'Orders across Pakistan are dispatched within 24 working hours via tracked courier with Cash on Delivery (COD). Standard delivery takes 2–4 working days in Lahore, Karachi, Islamabad, Rawalpindi, Multan, and Faisalabad, and 4–6 working days in other cities and towns. Orders above PKR 5,000 qualify for complimentary nationwide shipping.',
  returnPolicyText:
    'Unused, unwashed garments with original MK wears tags intact are eligible for return or size exchange within 7 days of delivery. Initiate a request from your Customer Dashboard with order details and clear item photos. Approved refunds are processed within 3–5 business days via bank transfer or Easypaisa/JazzCash.',
  aboutStoryText:
    'Founded in Lahore, MK wears builds refined, climate-conscious daily wearables for men and women across Pakistan. We partner directly with local Faisalabad and Sialkot textile mills to source high-density combed cotton, breathable linen blends, and durable hardware—delivering honest everyday pricing directly to your doorstep.',
};

export const STARTER_CATEGORIES: Category[] = [
  {
    id: 'cat_hoodies_knitwear',
    name: 'Hoodies & Knitwear',
    slug: 'hoodies-knitwear',
    description: '420gsm French-terry fleece and textured ribbed cardigans built for cooler evenings.',
    imageUrl: '/src/assets/images/product_oversized_hoodie_1795793268976.jpg',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat_shirts_kurtas',
    name: 'Linen & Casual Shirts',
    slug: 'linen-casual-shirts',
    description: 'Breathable cotton-linen mandarin collar shirts and tailored overshirts.',
    imageUrl: '/src/assets/images/product_linen_kurta_shirt_1795793269790.jpg',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'cat_trousers_cargos',
    name: 'Trousers & Cargos',
    slug: 'trousers-cargos',
    description: 'Relaxed cotton twill cargos and clean tailored everyday trousers.',
    imageUrl: '/src/assets/images/product_cargo_trousers_1795793269447.jpg',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'cat_activewear',
    name: 'Activewear & Sets',
    slug: 'activewear-sets',
    description: 'Structured technical fleece tracksets engineered for travel and training.',
    imageUrl: '/src/assets/images/product_athletic_trackset_1795793272016.jpg',
    sortOrder: 4,
    active: true,
  },
  {
    id: 'cat_accessories',
    name: 'Caps & Carry',
    slug: 'caps-carry',
    description: 'Heavy canvas structured totes and brushed cotton twill headwear.',
    imageUrl: '/src/assets/images/product_canvas_tote_cap_1795793272045.jpg',
    sortOrder: 5,
    active: true,
  },
];

export const STARTER_PRODUCTS: Product[] = [
  {
    id: 'prod_obsidian_hoodie',
    name: 'Obsidian 420gsm Oversized Hoodie',
    slug: 'obsidian-420gsm-oversized-hoodie',
    sku: 'MKW-HD-101',
    description:
      'Cut from heavyweight 420gsm 100% combed Pakistani French-terry cotton with a structured double-lined hood, dropped shoulders, and reinforced ribbed cuffs. Pre-shrunk for consistent fit after wash.',
    categoryId: 'cat_hoodies_knitwear',
    categoryName: 'Hoodies & Knitwear',
    originalPricePkr: 6200,
    salePricePkr: 4850,
    discountPercent: 22,
    images: [
      '/src/assets/images/product_oversized_hoodie_1795793268976.jpg',
      '/src/assets/images/promo_seasonal_drop_1795793268468.jpg',
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Obsidian Charcoal', 'Forest Olive'],
    variations: [
      { size: 'S', color: 'Obsidian Charcoal', stock: 12 },
      { size: 'M', color: 'Obsidian Charcoal', stock: 18 },
      { size: 'L', color: 'Obsidian Charcoal', stock: 14 },
      { size: 'XL', color: 'Obsidian Charcoal', stock: 8 },
      { size: 'M', color: 'Forest Olive', stock: 6 },
      { size: 'L', color: 'Forest Olive', stock: 3 },
    ],
    totalStock: 61,
    lowStockThreshold: 5,
    availabilityStatus: 'In Stock',
    averageRating: 4.9,
    reviewCount: 24,
    soldCount: 86,
    featured: true,
    isNewArrival: true,
    isBestSeller: true,
    active: true,
  },
  {
    id: 'prod_sage_linen_overshirt',
    name: 'Sage Cotton-Linen Mandarin Shirt',
    slug: 'sage-cotton-linen-mandarin-shirt',
    sku: 'MKW-SH-204',
    description:
      'Airy 55% linen / 45% long-staple cotton overshirt with a clean mandarin collar, twin chest utility pockets, and natural corozo-style wooden buttons. Designed for warm city days.',
    categoryId: 'cat_shirts_kurtas',
    categoryName: 'Linen & Casual Shirts',
    originalPricePkr: 4500,
    salePricePkr: 3750,
    discountPercent: 17,
    images: [
      '/src/assets/images/product_linen_kurta_shirt_1795793269790.jpg',
      '/src/assets/images/hero_mkwears_lookbook_1795793267493.jpg',
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Sage Olive', 'Charcoal Slate'],
    variations: [
      { size: 'S', color: 'Sage Olive', stock: 9 },
      { size: 'M', color: 'Sage Olive', stock: 15 },
      { size: 'L', color: 'Sage Olive', stock: 11 },
      { size: 'XL', color: 'Sage Olive', stock: 5 },
      { size: 'M', color: 'Charcoal Slate', stock: 7 },
      { size: 'L', color: 'Charcoal Slate', stock: 4 },
    ],
    totalStock: 51,
    lowStockThreshold: 5,
    availabilityStatus: 'In Stock',
    averageRating: 4.8,
    reviewCount: 19,
    soldCount: 64,
    featured: true,
    isNewArrival: true,
    isBestSeller: false,
    active: true,
  },
  {
    id: 'prod_sand_twill_cargo',
    name: 'Sand Twill Utility Cargo Trousers',
    slug: 'sand-twill-utility-cargo-trousers',
    sku: 'MKW-TR-309',
    description:
      'Relaxed tapered silhouette in enzyme-washed 280gsm cotton twill. Features articulated knee pleats, gusseted cargo pockets with concealed button flaps, and a comfortable mid-rise waist.',
    categoryId: 'cat_trousers_cargos',
    categoryName: 'Trousers & Cargos',
    originalPricePkr: 5200,
    salePricePkr: 4300,
    discountPercent: 17,
    images: [
      '/src/assets/images/product_cargo_trousers_1795793269447.jpg',
      '/src/assets/images/hero_mkwears_lookbook_1795793267493.jpg',
    ],
    sizes: ['30', '32', '34', '36'],
    colors: ['Sand Beige', 'Graphite'],
    variations: [
      { size: '30', color: 'Sand Beige', stock: 8 },
      { size: '32', color: 'Sand Beige', stock: 14 },
      { size: '34', color: 'Sand Beige', stock: 10 },
      { size: '36', color: 'Sand Beige', stock: 5 },
      { size: '32', color: 'Graphite', stock: 4 },
      { size: '34', color: 'Graphite', stock: 2 },
    ],
    totalStock: 43,
    lowStockThreshold: 5,
    availabilityStatus: 'In Stock',
    averageRating: 4.7,
    reviewCount: 16,
    soldCount: 53,
    featured: true,
    isNewArrival: false,
    isBestSeller: true,
    active: true,
  },
  {
    id: 'prod_espresso_knit_cardigan',
    name: 'Espresso Ribbed Zip Cardigan',
    slug: 'espresso-ribbed-zip-cardigan',
    sku: 'MKW-KN-402',
    description:
      'Full-zip mock-neck cardigan knitted from soft combed cotton-merino blend yarn in an architectural fisherman rib. Finished with a brushed metal two-way zipper.',
    categoryId: 'cat_hoodies_knitwear',
    categoryName: 'Hoodies & Knitwear',
    originalPricePkr: 7400,
    salePricePkr: 5900,
    discountPercent: 20,
    images: [
      '/src/assets/images/product_merino_cardigan_1795793270879.jpg',
      '/src/assets/images/promo_seasonal_drop_1795793268468.jpg',
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Espresso Brown'],
    variations: [
      { size: 'S', color: 'Espresso Brown', stock: 3 },
      { size: 'M', color: 'Espresso Brown', stock: 7 },
      { size: 'L', color: 'Espresso Brown', stock: 6 },
      { size: 'XL', color: 'Espresso Brown', stock: 2 },
    ],
    totalStock: 18,
    lowStockThreshold: 5,
    availabilityStatus: 'In Stock',
    averageRating: 4.9,
    reviewCount: 14,
    soldCount: 41,
    featured: true,
    isNewArrival: true,
    isBestSeller: true,
    active: true,
  },
  {
    id: 'prod_navy_tech_trackset',
    name: 'Midnight Technical Fleece Trackset',
    slug: 'midnight-technical-fleece-trackset',
    sku: 'MKW-AC-505',
    description:
      'Two-piece coordinated full-zip hooded track jacket and tapered zip-pocket joggers crafted from interlock double-knit fleece with smooth matte drape.',
    categoryId: 'cat_activewear',
    categoryName: 'Activewear & Sets',
    originalPricePkr: 8500,
    salePricePkr: 6950,
    discountPercent: 18,
    images: [
      '/src/assets/images/product_athletic_trackset_1795793272016.jpg',
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Midnight Navy'],
    variations: [
      { size: 'S', color: 'Midnight Navy', stock: 5 },
      { size: 'M', color: 'Midnight Navy', stock: 9 },
      { size: 'L', color: 'Midnight Navy', stock: 8 },
      { size: 'XL', color: 'Midnight Navy', stock: 4 },
    ],
    totalStock: 26,
    lowStockThreshold: 5,
    availabilityStatus: 'In Stock',
    averageRating: 4.8,
    reviewCount: 11,
    soldCount: 38,
    featured: false,
    isNewArrival: true,
    isBestSeller: true,
    active: true,
  },
  {
    id: 'prod_forest_canvas_set',
    name: 'Forest 16oz Canvas Tote & Twill Cap',
    slug: 'forest-16oz-canvas-tote-twill-cap',
    sku: 'MKW-AC-601',
    description:
      'Structured 16oz heavy cotton canvas daily carry tote paired with an adjustable brushed twill 6-panel cap featuring antique brass hardware.',
    categoryId: 'cat_accessories',
    categoryName: 'Caps & Carry',
    originalPricePkr: 3600,
    salePricePkr: 2950,
    discountPercent: 18,
    images: [
      '/src/assets/images/product_canvas_tote_cap_1795793272045.jpg',
    ],
    sizes: ['One Size'],
    colors: ['Forest Green'],
    variations: [
      { size: 'One Size', color: 'Forest Green', stock: 22 },
    ],
    totalStock: 22,
    lowStockThreshold: 5,
    availabilityStatus: 'In Stock',
    averageRating: 4.7,
    reviewCount: 9,
    soldCount: 29,
    featured: true,
    isNewArrival: false,
    isBestSeller: false,
    active: true,
  },
];

export const STARTER_PROMOTIONS: Promotion[] = [
  {
    id: 'promo_winter_launch',
    title: 'Seasonal Lookbook Offer',
    description: 'Extra 10% off Knitwear & Activewear sets for a limited window.',
    targetType: 'category',
    targetIds: ['cat_activewear'],
    discountType: 'percent',
    discountValue: 10,
    startsAt: new Date(Date.now() - 86400000).toISOString(),
    endsAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    isFlashSale: true,
    active: true,
  },
];

export const STARTER_COUPONS: Coupon[] = [
  {
    id: 'coupon_mkw10',
    code: 'MKW10',
    description: '10% off orders above PKR 3,000 (up to PKR 1,200 discount)',
    discountType: 'percent',
    discountValue: 10,
    minOrderPkr: 3000,
    maxDiscountPkr: 1200,
    usageLimit: 500,
    usedCount: 0,
    active: true,
  },
];

export const STARTER_TESTIMONIALS: Review[] = [
  {
    id: 'seed_rev_1',
    productId: 'prod_obsidian_hoodie',
    productName: 'Obsidian 420gsm Oversized Hoodie',
    userId: 'verified_buyer_1',
    userName: 'Hamza Tariq · Lahore',
    orderId: 'MKW-2026-10412',
    rating: 5,
    title: 'Heavyweight fleece that actually holds its shape',
    comment:
      'Ordered size L in Lahore and received it in 2 days via COD. The 420gsm fabric feels substantial without being stiff, and the hood sits cleanly.',
    verifiedPurchase: true,
    status: 'approved',
    createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
  },
  {
    id: 'seed_rev_2',
    productId: 'prod_sage_linen_overshirt',
    productName: 'Sage Cotton-Linen Mandarin Shirt',
    userId: 'verified_buyer_2',
    userName: 'Ayesha Siddiqui · Karachi',
    orderId: 'MKW-2026-10489',
    rating: 5,
    title: 'Breathable in humid weather',
    comment:
      'Saw MK wears on Instagram and picked up the Sage shirt for weekend wear. Zero shrinkage after cold wash and the collar stitching is crisp.',
    verifiedPurchase: true,
    status: 'approved',
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: 'seed_rev_3',
    productId: 'prod_sand_twill_cargo',
    productName: 'Sand Twill Utility Cargo Trousers',
    userId: 'verified_buyer_3',
    userName: 'Bilal Ahmed · Islamabad',
    orderId: 'MKW-2026-10521',
    rating: 5,
    title: 'Clean fit, accurate waist sizing',
    comment:
      'Used the support chat to confirm waist 32 measurements before ordering. Delivery rider called ahead and COD was seamless.',
    verifiedPurchase: true,
    status: 'approved',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
];

export async function seedInitialCatalogToFirestore(adminEmail: string): Promise<boolean> {
  const existingProducts = await getDocs(collection(db, 'products'));
  if (!existingProducts.empty) {
    return false;
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'businessSettings', 'default'), {
    ...DEFAULT_BUSINESS_SETTINGS,
    contactEmail: adminEmail || DEFAULT_BUSINESS_SETTINGS.contactEmail,
    updatedAt: now,
  });

  for (const cat of STARTER_CATEGORIES) {
    batch.set(doc(db, 'categories', cat.id), {
      ...cat,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const prod of STARTER_PRODUCTS) {
    batch.set(doc(db, 'products', prod.id), {
      ...prod,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const promo of STARTER_PROMOTIONS) {
    batch.set(doc(db, 'promotions', promo.id), {
      ...promo,
      startsAt: Timestamp.fromDate(new Date(Date.now() - 86400000)),
      endsAt: Timestamp.fromDate(new Date(Date.now() + 7 * 86400000)),
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const coupon of STARTER_COUPONS) {
    batch.set(doc(db, 'coupons', coupon.id), {
      ...coupon,
      createdAt: now,
      updatedAt: now,
    });
  }

  await batch.commit();
  return true;
}
