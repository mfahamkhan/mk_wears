import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, ShieldCheck, Truck, RotateCcw } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useStore } from '../context/StoreContext';
import { STARTER_TESTIMONIALS } from '../data/seedCatalog';
import { computeEffectivePrice, toJsDate, type Review } from '../types/ecommerce';
import { ProductCard } from '../components/ui/ProductCard';
import { ResilientImage } from '../components/ui/ResilientImage';

export const HomePage: React.FC = () => {
  const {
    navigate,
    settings,
    categories,
    products,
    promotions,
    recentlyViewedIds,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'new' | 'best' | 'offers'>('new');
  const [liveReviews, setLiveReviews] = useState<Review[]>([]);
  const [flashCountdown, setFlashCountdown] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'reviews'), where('status', '==', 'approved')),
      (snap) => {
        if (!snap.empty) {
          setLiveReviews(snap.docs.map((d) => d.data() as Review));
        }
      },
      () => {
        // Fallback to starter testimonials quietly
      }
    );
    return () => unsub();
  }, []);

  const activeFlashPromo = useMemo(() => {
    const now = Date.now();
    return promotions.find((p) => {
      if (!p.active || !p.isFlashSale) return false;
      const start = toJsDate(p.startsAt)?.getTime() ?? 0;
      const end = toJsDate(p.endsAt)?.getTime() ?? 0;
      return now >= start && now <= end;
    });
  }, [promotions]);

  useEffect(() => {
    if (!activeFlashPromo?.endsAt) {
      setFlashCountdown('');
      return;
    }
    const tick = () => {
      const endMs = toJsDate(activeFlashPromo.endsAt)?.getTime() ?? 0;
      const diff = endMs - Date.now();
      if (diff <= 0) {
        setFlashCountdown('');
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      setFlashCountdown(`${d}d ${h}h ${m}m left`);
    };
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, [activeFlashPromo]);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const displayedGridProducts = useMemo(() => {
    if (activeTab === 'new') {
      return activeProducts.filter((p) => p.isNewArrival || p.featured).slice(0, 6);
    }
    if (activeTab === 'best') {
      return [...activeProducts]
        .sort((a, b) => Number(b.soldCount || 0) - Number(a.soldCount || 0))
        .slice(0, 6);
    }
    return activeProducts
      .filter((p) => computeEffectivePrice(p, promotions).discountPercent > 0)
      .slice(0, 6);
  }, [activeProducts, activeTab, promotions]);

  const testimonials = liveReviews.length > 0 ? liveReviews.slice(0, 3) : STARTER_TESTIMONIALS;

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => activeProducts.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, activeProducts]
  );

  return (
    <div className="space-y-16 pb-8">
      {/* 1. Storefront Editorial Hero */}
      <section className="relative bg-[#111111] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[520px]">
          <div className="lg:col-span-5 px-6 sm:px-10 py-14 lg:py-20 flex flex-col justify-center gap-6 z-10">
            <p className="text-xs font-medium tracking-wider uppercase text-zinc-300">
              Lahore Studio · Nationwide COD
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-balance">
              {settings.heroBannerTitle || 'Tailored for Everyday Movement Across Pakistan'}
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-md">
              {settings.heroBannerSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold bg-white text-[#111111] rounded-lg hover:bg-zinc-200 transition-colors"
              >
                <span>{settings.heroCtaText || 'Shop Collection'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/offers')}
                className="px-5 py-3.5 text-sm font-medium border border-zinc-600 text-zinc-200 rounded-lg hover:border-white hover:text-white transition-colors"
              >
                View Seasonal Offers
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[340px] lg:min-h-full bg-zinc-900">
            <ResilientImage
              src={settings.heroBannerImage || '/src/assets/images/hero_mkwears_lookbook_1795793267493.jpg'}
              alt={`${settings.brandName} seasonal wearable fashion lookbook`}
              loading="eager"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#111111]/60 lg:via-transparent" />
          </div>
        </div>

        {/* Service Trust Strip */}
        <div className="border-t border-zinc-800 bg-zinc-950/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-zinc-300">
            <div className="flex items-center gap-2.5">
              <Truck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Free COD Delivery on orders over PKR {settings.freeShippingThresholdPkr.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <RotateCcw className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>7-Day Hassle-Free Returns & Size Exchanges</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>100% Combed Pakistani Cotton & Verified Quality</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Collections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Curated Categories</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#111111]">
              Featured Collections
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="text-sm font-medium text-[#111111] hover:underline whitespace-nowrap"
          >
            All Categories →
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.filter((c) => c.active).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.slug)}`)}
              className="group relative aspect-[4/3] rounded-lg overflow-hidden bg-[#F2F0EC] border border-zinc-200 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
            >
              <ResilientImage
                src={cat.imageUrl}
                alt={cat.name}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 text-white">
                <p className="text-sm font-semibold leading-tight">{cat.name}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Catalog Showcase (New Arrivals / Best Sellers / Discounted Offers) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              {activeFlashPromo ? `${activeFlashPromo.title}${flashCountdown ? ` · ${flashCountdown}` : ''}` : 'Seasonal Edit'}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#111111]">
              {activeTab === 'new'
                ? 'New Arrivals'
                : activeTab === 'best'
                ? 'Best Sellers'
                : 'Special Discounted Offers'}
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Collection view"
            className="inline-flex items-center p-1 bg-zinc-100 rounded-lg self-start sm:self-auto"
          >
            {[
              { id: 'new' as const, label: 'New Arrivals' },
              { id: 'best' as const, label: 'Best Sellers' },
              { id: 'offers' as const, label: 'Special Offers' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-[#111111] shadow-sm'
                    : 'text-zinc-600 hover:text-[#111111]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedGridProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        <div className="text-center pt-2">
          <button
            type="button"
            onClick={() =>
              navigate(
                activeTab === 'new'
                  ? '/new-arrivals'
                  : activeTab === 'best'
                  ? '/best-sellers'
                  : '/offers'
              )
            }
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold border border-[#111111] text-[#111111] rounded-lg hover:bg-[#111111] hover:text-white transition-colors"
          >
            <span>Explore Full Catalog</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 4. Social Showcase (Facebook & Instagram) + Verified Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="lg:col-span-6 relative min-h-[280px] bg-[#F2F0EC]">
            <ResilientImage
              src="/src/assets/images/promo_seasonal_drop_1795793268468.jpg"
              alt="MK wears seasonal wardrobe lookbook shared on Instagram and Facebook"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center gap-4">
            <p className="text-xs font-medium uppercase tracking-wider text-[#065F46]">
              Seen on Instagram & Facebook
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111]">
              Styled by Our Community Across Lahore, Karachi & Islamabad
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Follow @mkwears.pk for fit checks, fabric close-ups, and early access to limited seasonal drops. Every garment ships directly from our Lahore studio with Cash on Delivery.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
                >
                  <span>Follow on Instagram</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
              {settings.facebookUrl && (
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border border-zinc-300 text-[#111111] rounded-lg hover:bg-zinc-100"
                >
                  <span>Visit Facebook Page</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Verified Testimonials */}
        <div className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Verified Purchases</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#111111]">
                What Customers Say
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/reviews')}
              className="text-sm font-medium text-[#111111] hover:underline"
            >
              Read All Reviews →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.map((rev) => (
              <article
                key={rev.id}
                className="bg-white border border-zinc-200 rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span className="text-amber-600 font-semibold">
                      {'★'.repeat(Math.round(rev.rating))}
                    </span>
                    <span className="text-[#065F46] font-medium">Verified Buyer</span>
                  </div>
                  {rev.title && <h3 className="text-sm font-semibold text-[#111111]">{rev.title}</h3>}
                  <p className="text-sm text-zinc-600 leading-relaxed">“{rev.comment}”</p>
                </div>
                <div className="pt-3 border-t border-zinc-100 text-xs text-zinc-500 flex items-center justify-between">
                  <span className="font-medium text-zinc-800">{rev.userName}</span>
                  <span className="truncate max-w-[140px]">{rev.productName}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Recently Viewed Strip */}
      {recentlyViewedProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <h2 className="font-display text-xl font-bold text-[#111111]">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentlyViewedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
