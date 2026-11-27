import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Heart, MessageSquare, Minus, Plus, ShoppingBag, ZoomIn, ExternalLink, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useStore } from '../context/StoreContext';
import { uploadImageFile } from '../services/storageService';
import {
  computeEffectivePrice,
  formatDateTime,
  formatPkr,
  type Review,
} from '../types/ecommerce';
import { ResilientImage } from '../components/ui/ResilientImage';
import { ProductCard } from '../components/ui/ProductCard';

interface ProductDetailPageProps {
  slug: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug }) => {
  const {
    products,
    promotions,
    settings,
    navigate,
    addToCart,
    wishlistIds,
    toggleWishlist,
    trackRecentlyViewed,
    openSupportChat,
    authUser,
    userProfile,
    needsEmailVerification,
    myOrders,
    showToast,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === slug || p.id === slug),
    [products, slug]
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [qty, setQty] = useState(1);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revPhotos, setRevPhotos] = useState<string[]>([]);
  const [submittingRev, setSubmittingRev] = useState(false);

  useEffect(() => {
    if (!product) return;
    trackRecentlyViewed(product.id);
    setActiveImageIdx(0);
    setZoomed(false);
    const firstInStock = product.variations.find((v) => v.stock > 0) || product.variations[0];
    setSelectedSize(firstInStock?.size || product.sizes[0] || 'M');
    setSelectedColor(firstInStock?.color || product.colors[0] || 'Default');
    setQty(1);
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!product) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'reviews'),
        where('productId', '==', product.id),
        where('status', '==', 'approved'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setReviews(snap.docs.map((d) => d.data() as Review));
      },
      () => {
        // Ignore if index is building or collection empty
      }
    );
    return () => unsub();
  }, [product?.id]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Product Not Found</h1>
        <p className="text-sm text-zinc-600">
          This wearable item may have moved or is no longer listed.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  const activeVariation = product.variations.find(
    (v) => v.size === selectedSize && v.color === selectedColor
  );
  const availableStock = activeVariation ? activeVariation.stock : 0;
  const pricing = computeEffectivePrice(
    product,
    promotions,
    activeVariation?.priceOverridePkr
  );
  const isWishlisted = wishlistIds.includes(product.id);

  // Check if logged-in customer has a Delivered order containing this product
  const eligibleDeliveredOrder = myOrders.find(
    (ord) =>
      ord.status === 'Delivered' &&
      ord.items.some((item) => item.productId === product.id)
  );

  const relatedProducts = products
    .filter((p) => p.active && p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 3);

  const handleReviewPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authUser) return;
    try {
      const url = await uploadImageFile(file, `reviews/${authUser.uid}`);
      setRevPhotos((prev) => [...prev, url].slice(0, 4));
      showToast('Review photo attached.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !eligibleDeliveredOrder || needsEmailVerification) return;
    if (revComment.trim().length < 5) {
      showToast('Please write at least 5 characters for your review.', 'error');
      return;
    }
    setSubmittingRev(true);
    try {
      const revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'reviews', revId), {
        id: revId,
        productId: product.id,
        productName: product.name,
        userId: authUser.uid,
        userName: userProfile?.fullName || authUser.displayName || 'Verified Customer',
        orderId: eligibleDeliveredOrder.id,
        rating: revRating,
        title: revTitle.trim(),
        comment: revComment.trim(),
        photoUrls: revPhotos,
        verifiedPurchase: true,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRevTitle('');
      setRevComment('');
      setRevPhotos([]);
      showToast('Review submitted for verification and moderation.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setSubmittingRev(false);
    }
  };

  const cleanWa = (settings.whatsappNumber || '').replace(/[^0-9]/g, '');
  const whatsappUrl = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(
        `Assalam-o-Alaikum ${settings.brandName}, I would like to ask about ${product.name} (${product.sku}).`
      )}`
    : '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-16">
      <nav aria-label="Breadcrumb" className="text-xs text-zinc-500 flex items-center gap-2">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#111111]">
          Home
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" onClick={() => navigate('/shop')} className="hover:text-[#111111]">
          Shop
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#111111] font-medium truncate">{product.name}</span>
      </nav>

      {/* Main Split Product Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Sticky Gallery with Zoom & Swipe */}
        <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-24">
          <div
            className="relative aspect-[4/3] bg-[#F2F0EC] border border-zinc-200 rounded-xl overflow-hidden cursor-zoom-in select-none"
            onClick={() => setZoomed((z) => !z)}
            onMouseMove={(e) => {
              if (!zoomed) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * 100;
              const y = ((e.clientY - rect.top) / rect.height) * 100;
              setZoomPos({ x, y });
            }}
            onMouseLeave={() => setZoomed(false)}
            onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchStartX === null) return;
              const diff = e.changedTouches[0].clientX - touchStartX;
              if (Math.abs(diff) > 40 && product.images.length > 1) {
                setActiveImageIdx((prev) =>
                  diff < 0
                    ? (prev + 1) % product.images.length
                    : (prev - 1 + product.images.length) % product.images.length
                );
              }
              setTouchStartX(null);
            }}
          >
            <ResilientImage
              src={product.images[activeImageIdx] || product.images[0]}
              alt={`${product.name} view ${activeImageIdx + 1}`}
              loading="eager"
              style={
                zoomed
                  ? { transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`, transform: 'scale(1.85)' }
                  : undefined
              }
              className="w-full h-full object-cover transition-transform duration-200"
            />
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white/90 text-zinc-800 rounded-md border border-zinc-200">
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{zoomed ? 'Click to reset' : 'Click to zoom'}</span>
            </span>
          </div>

          {product.images.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {product.images.map((img, i) => (
                <button
                  key={`${img}_${i}`}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  aria-label={`View photo ${i + 1}`}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 ${
                    activeImageIdx === i ? 'border-[#111111]' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <ResilientImage src={img} alt={`${product.name} thumbnail ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Contiguous Purchase Module */}
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span className="uppercase tracking-wider">{product.categoryName}</span>
              <span className="font-mono">SKU: {product.sku}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] leading-tight">
              {product.name}
            </h1>
            <div className="flex items-center gap-3 text-xs text-zinc-600">
              {typeof product.averageRating === 'number' && product.averageRating > 0 && (
                <span className="font-medium text-[#111111] tabular-nums">
                  ★ {product.averageRating.toFixed(1)} ({product.reviewCount || reviews.length} reviews)
                </span>
              )}
              <span
                className={`font-semibold ${
                  availableStock === 0
                    ? 'text-red-700'
                    : availableStock <= (product.lowStockThreshold ?? 5)
                    ? 'text-amber-700'
                    : 'text-[#065F46]'
                }`}
              >
                {availableStock === 0
                  ? 'Combination Out of Stock'
                  : availableStock <= (product.lowStockThreshold ?? 5)
                  ? `Low Stock (${availableStock} left)`
                  : `In Stock (${availableStock} available)`}
              </span>
            </div>
          </div>

          <div className="flex items-baseline gap-3 tabular-nums">
            <span className="text-2xl font-bold text-[#111111]">
              {formatPkr(pricing.finalPricePkr, settings.currency)}
            </span>
            {pricing.discountPercent > 0 && (
              <>
                <span className="text-base text-zinc-500 line-through">
                  {formatPkr(pricing.originalPricePkr, settings.currency)}
                </span>
                <span className="px-2 py-0.5 text-xs font-semibold bg-[#065F46] text-white rounded">
                  Save {pricing.discountPercent}%
                </span>
              </>
            )}
          </div>

          {product.description && (
            <p className="text-sm text-zinc-600 leading-relaxed">{product.description}</p>
          )}

          {/* Color Selector */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#111111]">
              Color: <span className="font-normal text-zinc-600">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((color) => {
                const hasAnyStock = product.variations.some((v) => v.color === color && v.stock > 0);
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      setSelectedColor(color);
                      setQty(1);
                    }}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      selectedColor === color
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : hasAnyStock
                        ? 'border-zinc-300 text-zinc-800 hover:border-zinc-500'
                        : 'border-zinc-200 text-zinc-400 line-through'
                    }`}
                  >
                    {color}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selector */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#111111]">
              Size: <span className="font-normal text-zinc-600">{selectedSize}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((size) => {
                const combo = product.variations.find(
                  (v) => v.size === size && v.color === selectedColor
                );
                const comboStock = combo ? combo.stock : 0;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => {
                      setSelectedSize(size);
                      setQty(1);
                    }}
                    className={`min-w-[48px] px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      selectedSize === size
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : comboStock > 0
                        ? 'border-zinc-300 text-zinc-800 hover:border-zinc-500'
                        : 'border-zinc-200 text-zinc-400 line-through'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity + Add to Cart + Wishlist */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-zinc-300 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-11 flex items-center justify-center text-zinc-700 hover:bg-zinc-100"
                >
                  <Minus className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), q + 1))}
                  disabled={qty >= availableStock}
                  aria-label="Increase quantity"
                  className="w-11 h-11 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                disabled={availableStock <= 0}
                onClick={() => addToCart(product, selectedSize, selectedColor, qty)}
                className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 transition-colors disabled:bg-zinc-300 disabled:cursor-not-allowed"
              >
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>{availableStock > 0 ? 'Add to Bag' : 'Out of Stock'}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleWishlist(product.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className="w-11 h-11 flex items-center justify-center border border-zinc-300 rounded-lg hover:bg-zinc-100"
              >
                <Heart
                  className={`w-4 h-4 ${isWishlisted ? 'fill-red-600 text-red-600' : 'text-zinc-700'}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Ask About This Product (Direct Built-In Messaging) */}
            <button
              type="button"
              onClick={() =>
                openSupportChat({
                  productId: product.id,
                  productTitle: product.name,
                  productImage: product.images[0],
                  initialCategory: 'Sizing & Fit',
                })
              }
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold border border-zinc-300 text-[#111111] rounded-lg hover:bg-zinc-50 transition-colors"
            >
              <MessageSquare className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
              <span>Ask About This Product</span>
            </button>

            {whatsappUrl && (
              <div className="text-center pt-1">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-[#065F46]"
                >
                  <span>Optional WhatsApp inquiry</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reviews & Verified Purchase Submission */}
      <section className="border-t border-zinc-200 pt-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-5">
          <h2 className="font-display text-2xl font-bold text-[#111111]">
            Customer Reviews ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-zinc-500 bg-white border border-zinc-200 rounded-xl p-6">
              No published reviews for this item yet. Verified buyers can leave a review after delivery.
            </p>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <article key={rev.id} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-600">{'★'.repeat(rev.rating)}</span>
                    <span className="text-[#065F46] font-medium">Verified Purchase</span>
                  </div>
                  {rev.title && <h3 className="text-sm font-semibold text-[#111111]">{rev.title}</h3>}
                  <p className="text-sm text-zinc-600">{rev.comment}</p>
                  {rev.photoUrls && rev.photoUrls.length > 0 && (
                    <div className="flex gap-2 pt-1">
                      {rev.photoUrls.map((url, idx) => (
                        <ResilientImage
                          key={`${url}_${idx}`}
                          src={url}
                          alt="Customer review photo"
                          className="w-16 h-16 rounded object-cover border border-zinc-200"
                        />
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-zinc-400 pt-1">
                    {rev.userName} · {formatDateTime(rev.createdAt)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              Write a Verified Review
            </h3>
            {!authUser ? (
              <p className="text-xs text-zinc-600 leading-relaxed">
                Sign in with the account used to purchase this item to submit a verified review.{' '}
                <button type="button" onClick={() => navigate('/login')} className="underline font-semibold text-[#111111]">
                  Sign in
                </button>
              </p>
            ) : !eligibleDeliveredOrder ? (
              <p className="text-xs text-zinc-600 leading-relaxed">
                Verified reviews are unlocked once an order containing <strong>{product.name}</strong> reaches <strong>Delivered</strong> status.
              </p>
            ) : (
              <form onSubmit={(e) => void handleSubmitReview(e)} className="space-y-3">
                <div>
                  <label htmlFor="review-rating" className="block text-xs font-medium text-zinc-700 mb-1">
                    Rating
                  </label>
                  <select
                    id="review-rating"
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="review-title" className="block text-xs font-medium text-zinc-700 mb-1">
                    Headline
                  </label>
                  <input
                    id="review-title"
                    type="text"
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Summary of fit and fabric quality"
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="review-comment" className="block text-xs font-medium text-zinc-700 mb-1">
                    Review
                  </label>
                  <textarea
                    id="review-comment"
                    rows={3}
                    required
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share sizing experience, comfort, and delivery..."
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer hover:text-[#111111]">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add photo ({revPhotos.length}/4)</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleReviewPhotoUpload(e)} />
                </label>
                <button
                  type="submit"
                  disabled={submittingRev}
                  className="w-full py-2.5 px-4 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
                >
                  {submittingRev ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {relatedProducts.length > 0 && (
        <section className="border-t border-zinc-200 pt-12 space-y-6">
          <h2 className="font-display text-2xl font-bold text-[#111111]">Related Wearables</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
