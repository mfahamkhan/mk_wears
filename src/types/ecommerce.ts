export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Packed'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod = 'COD';
export type PaymentStatus = 'pending' | 'paid' | 'refunded';

export type RefundStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Refund Processed';

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'hidden';
export type ConversationStatus = 'open' | 'resolved' | 'archived';
export type InquiryStatus = 'new' | 'replied' | 'resolved' | 'archived';

export const PAKISTANI_PROVINCES = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu & Kashmir',
] as const;

export type PakistaniProvince = (typeof PAKISTANI_PROVINCES)[number];

export interface SavedAddress {
  fullName: string;
  phone: string;
  street: string;
  city: string;
  province: PakistaniProvince | string;
  postalCode?: string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  role: 'customer' | 'admin';
  status: 'active' | 'suspended';
  marketingOptIn: boolean;
  savedAddress?: SavedAddress;
  wishlist?: string[];
  recentlyViewed?: string[];
  orderCount: number;
  lifetimeSpendPkr: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductVariation {
  size: string;
  color: string;
  stock: number;
  priceOverridePkr?: number;
  skuSuffix?: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description?: string;
  categoryId: string;
  categoryName?: string;
  originalPricePkr: number;
  salePricePkr: number;
  discountPercent?: number;
  images: string[];
  sizes: string[];
  colors: string[];
  variations: ProductVariation[];
  totalStock: number;
  lowStockThreshold?: number;
  availabilityStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  averageRating?: number;
  reviewCount?: number;
  soldCount?: number;
  featured?: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  lastOrderId?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  slug: string;
  sku: string;
  image: string;
  size: string;
  color: string;
  quantity: number;
  unitPricePkr: number;
  originalPricePkr: number;
  maxStock: number;
}

export interface CartRecord {
  userId: string;
  customerEmail?: string;
  customerName?: string;
  marketingOptIn?: boolean;
  items: CartItem[];
  subtotalPkr: number;
  couponCode?: string;
  status: 'active' | 'abandoned' | 'converted';
  lastActivityAt?: unknown;
  recoveryEmailSentAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  image: string;
  size: string;
  color: string;
  quantity: number;
  unitPricePkr: number;
  lineTotalPkr: number;
}

export interface OrderStatusEntry {
  status: OrderStatus;
  note: string;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: SavedAddress;
  items: OrderItem[];
  subtotalPkr: number;
  discountPkr: number;
  couponCode?: string;
  shippingFeePkr: number;
  totalPkr: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  statusHistory?: OrderStatusEntry[];
  deliveryInstructions?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  productName?: string;
  userId: string;
  userName: string;
  orderId: string;
  rating: number;
  title?: string;
  comment: string;
  photoUrls?: string[];
  verifiedPurchase: boolean;
  status: ReviewStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RefundRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  productId: string;
  productName?: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  reason: string;
  description: string;
  evidenceUrls?: string[];
  status: RefundStatus;
  refundAmountPkr?: number;
  refundReference?: string;
  adminResponse?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InternalNote {
  id: string;
  authorId: string;
  authorName: string;
  note: string;
  createdAt?: unknown;
}

export interface Conversation {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  category: string;
  subject: string;
  productId?: string;
  productTitle?: string;
  productImage?: string;
  orderId?: string;
  orderNumber?: string;
  status: ConversationStatus;
  lastMessageText?: string;
  lastMessageAt?: unknown;
  lastSenderRole?: 'customer' | 'admin';
  unreadByCustomer: number;
  unreadByAdmin: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'admin';
  text: string;
  attachmentUrl?: string;
  readAt?: unknown;
  createdAt?: unknown;
}

export interface Inquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: InquiryStatus;
  adminReply?: string;
  repliedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Promotion {
  id: string;
  title: string;
  description?: string;
  targetType: 'all' | 'category' | 'product';
  targetIds?: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  startsAt?: unknown;
  endsAt?: unknown;
  isFlashSale?: boolean;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderPkr: number;
  maxDiscountPkr?: number;
  usageLimit: number;
  usedCount: number;
  startsAt?: unknown;
  endsAt?: unknown;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientType: 'customer' | 'admin';
  recipientId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface BusinessSettings {
  id: string;
  brandName: string;
  tagline?: string;
  logoUrl?: string;
  contactEmail: string;
  phoneNumber?: string;
  whatsappNumber?: string;
  address?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  currency: string;
  defaultShippingFeePkr: number;
  freeShippingThresholdPkr: number;
  abandonedCartMinutes?: number;
  allowCancelStatuses?: OrderStatus[];
  heroBannerTitle?: string;
  heroBannerSubtitle?: string;
  heroBannerImage?: string;
  heroCtaText?: string;
  promoBannerEnabled?: boolean;
  promoBannerText?: string;
  promoBannerEndsAt?: string;
  shippingPolicyText?: string;
  returnPolicyText?: string;
  aboutStoryText?: string;
  updatedAt?: unknown;
}

export function formatPkr(amount: number, currency = 'PKR'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${currency} ${safe.toLocaleString('en-PK')}`;
}

export function isValidPakistaniPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(\+92|0)?3\d{9}$/.test(cleaned);
}

export function toJsDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'object' && 'seconds' in value) {
    return new Date(Number((value as { seconds: number }).seconds) * 1000);
  }
  return null;
}

export function formatDateTime(value: unknown): string {
  const d = toJsDate(value);
  if (!d) return 'Just now';
  return d.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeEffectivePrice(
  product: Product,
  promotions: Promotion[],
  variationPriceOverride?: number
): {
  originalPricePkr: number;
  finalPricePkr: number;
  discountPercent: number;
  activePromotionTitle?: string;
} {
  const baseOriginal = product.originalPricePkr;
  const baseSale = variationPriceOverride && variationPriceOverride > 0 ? variationPriceOverride : product.salePricePkr;
  let bestPrice = baseSale;
  let activePromotionTitle: string | undefined;

  const now = Date.now();
  for (const promo of promotions) {
    if (!promo.active) continue;
    const starts = toJsDate(promo.startsAt)?.getTime() ?? 0;
    const ends = toJsDate(promo.endsAt)?.getTime() ?? Infinity;
    if (now < starts || now > ends) continue;

    const matches =
      promo.targetType === 'all' ||
      (promo.targetType === 'category' && promo.targetIds?.includes(product.categoryId)) ||
      (promo.targetType === 'product' && promo.targetIds?.includes(product.id));

    if (!matches) continue;

    const candidate =
      promo.discountType === 'percent'
        ? Math.round(baseSale * (1 - promo.discountValue / 100))
        : Math.max(0, baseSale - promo.discountValue);

    if (candidate < bestPrice) {
      bestPrice = candidate;
      activePromotionTitle = promo.title;
    }
  }

  const effectiveOriginal = Math.max(baseOriginal, bestPrice);
  const discountPercent =
    effectiveOriginal > bestPrice
      ? Math.round(((effectiveOriginal - bestPrice) / effectiveOriginal) * 100)
      : 0;

  return {
    originalPricePkr: effectiveOriginal,
    finalPricePkr: bestPrice,
    discountPercent,
    activePromotionTitle,
  };
}
