import React, { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { computeEffectivePrice, formatPkr } from '../types/ecommerce';
import { ProductCard } from '../components/ui/ProductCard';
import { ResilientImage } from '../components/ui/ResilientImage';

interface CatalogPageProps {
  mode: 'all' | 'new' | 'best' | 'offers' | 'categories';
}

const ITEMS_PER_PAGE = 9;

export const CatalogPage: React.FC<CatalogPageProps> = ({ mode }) => {
  const { products, categories, promotions, settings, navigate } = useStore();

  const urlParams = new URLSearchParams(window.location.search);
  const initialQuery = urlParams.get('q') || '';
  const initialCatSlug = urlParams.get('category') || 'all';

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCatSlug);
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'in_stock' | 'low_stock'>('all');
  const [maxPricePkr, setMaxPricePkr] = useState<number>(15000);
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price_asc' | 'price_desc' | 'discount'>('featured');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get('q') || '');
    setSelectedCategory(params.get('category') || 'all');
    setPage(1);
  }, [mode, window.location.search]);

  const pageTitle =
    mode === 'new'
      ? 'New Arrivals'
      : mode === 'best'
      ? 'Best Sellers'
      : mode === 'offers'
      ? 'Special Offers & Flash Sales'
      : mode === 'categories'
      ? 'Product Categories'
      : 'Shop All Wearables';

  const filteredProducts = useMemo(() => {
    let list = products.filter((p) => p.active);

    if (mode === 'new') {
      list = list.filter((p) => p.isNewArrival);
    } else if (mode === 'best') {
      list = list.filter((p) => p.isBestSeller || (p.soldCount || 0) > 20);
    } else if (mode === 'offers') {
      list = list.filter((p) => computeEffectivePrice(p, promotions).discountPercent > 0);
    }

    if (selectedCategory !== 'all') {
      const cat = categories.find(
        (c) => c.slug === selectedCategory || c.id === selectedCategory
      );
      if (cat) {
        list = list.filter((p) => p.categoryId === cat.id);
      }
    }

    if (availabilityFilter === 'in_stock') {
      list = list.filter((p) => p.totalStock > 0);
    } else if (availabilityFilter === 'low_stock') {
      list = list.filter((p) => p.availabilityStatus === 'Low Stock');
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.categoryName || '').toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
      );
    }

    list = list.filter(
      (p) => computeEffectivePrice(p, promotions).finalPricePkr <= maxPricePkr
    );

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort(
        (a, b) =>
          computeEffectivePrice(a, promotions).finalPricePkr -
          computeEffectivePrice(b, promotions).finalPricePkr
      );
    } else if (sortBy === 'price_desc') {
      sorted.sort(
        (a, b) =>
          computeEffectivePrice(b, promotions).finalPricePkr -
          computeEffectivePrice(a, promotions).finalPricePkr
      );
    } else if (sortBy === 'discount') {
      sorted.sort(
        (a, b) =>
          computeEffectivePrice(b, promotions).discountPercent -
          computeEffectivePrice(a, promotions).discountPercent
      );
    } else if (sortBy === 'newest') {
      sorted.sort((a, b) => (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0));
    } else {
      sorted.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    return sorted;
  }, [
    products,
    mode,
    selectedCategory,
    categories,
    availabilityFilter,
    searchQuery,
    maxPricePkr,
    sortBy,
    promotions,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const pagedProducts = filteredProducts.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-xs text-zinc-500 flex items-center gap-2">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#111111]">
          Home
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#111111] font-medium">{pageTitle}</span>
      </nav>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111111]">{pageTitle}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {filteredProducts.length} wearable item{filteredProducts.length === 1 ? '' : 's'} available in {settings.currency}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <label htmlFor="catalog-search" className="sr-only">Search catalog</label>
            <input
              id="catalog-search"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search items or SKU..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
          </div>

          <label htmlFor="catalog-sort" className="sr-only">Sort products</label>
          <select
            id="catalog-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111111]"
          >
            <option value="featured">Sort: Featured</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="discount">Highest Discount</option>
          </select>
        </div>
      </div>

      {/* Category directory grid when viewing /categories */}
      {mode === 'categories' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pb-4">
          {categories.filter((c) => c.active).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.slug);
                navigate(`/shop?category=${encodeURIComponent(cat.slug)}`);
              }}
              className="group bg-white border border-zinc-200 rounded-xl overflow-hidden text-left hover:shadow-md transition-all"
            >
              <div className="aspect-[4/3] bg-[#F2F0EC] overflow-hidden">
                <ResilientImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-5 space-y-1">
                <h2 className="font-display text-lg font-semibold text-[#111111]">{cat.name}</h2>
                {cat.description && <p className="text-xs text-zinc-600 line-clamp-2">{cat.description}</p>}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Main Catalog Filters + Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 space-y-6">
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span>Filters</span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Category</p>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setPage(1);
                  }}
                  className={`text-left px-3 py-2 text-xs rounded-md font-medium transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-[#111111] text-white'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  All Categories
                </button>
                {categories.filter((c) => c.active).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.slug);
                      setPage(1);
                    }}
                    className={`text-left px-3 py-2 text-xs rounded-md font-medium transition-colors ${
                      selectedCategory === cat.slug || selectedCategory === cat.id
                        ? 'bg-[#111111] text-white'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-zinc-100">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="price-range-slider" className="font-semibold uppercase tracking-wider text-zinc-500">
                  Max Price
                </label>
                <span className="font-semibold tabular-nums text-[#111111]">
                  {formatPkr(maxPricePkr, settings.currency)}
                </span>
              </div>
              <input
                id="price-range-slider"
                type="range"
                min={1000}
                max={20000}
                step={500}
                value={maxPricePkr}
                onChange={(e) => {
                  setMaxPricePkr(Number(e.target.value));
                  setPage(1);
                }}
                className="w-full accent-[#111111]"
              />
            </div>

            <div className="space-y-2 pt-3 border-t border-zinc-100">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Availability</p>
              <div className="flex flex-col gap-1.5 text-xs">
                {[
                  { id: 'all' as const, label: 'All Products' },
                  { id: 'in_stock' as const, label: 'In Stock Only' },
                  { id: 'low_stock' as const, label: 'Low Stock' },
                ].map((opt) => (
                  <label key={opt.id} className="flex items-center gap-2 cursor-pointer text-zinc-700">
                    <input
                      type="radio"
                      name="availability"
                      checked={availabilityFilter === opt.id}
                      onChange={() => {
                        setAvailabilityFilter(opt.id);
                        setPage(1);
                      }}
                      className="accent-[#111111]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setAvailabilityFilter('all');
                setMaxPricePkr(15000);
                setSortBy('featured');
                setPage(1);
              }}
              className="w-full py-2 text-xs font-medium border border-zinc-300 rounded-lg text-zinc-700 hover:bg-zinc-100"
            >
              Reset Filters
            </button>
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-8">
          {pagedProducts.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-3">
              <p className="text-base font-semibold text-[#111111]">No matching wearables found</p>
              <p className="text-sm text-zinc-600">
                Try adjusting your price range, clearing search keywords, or browsing all categories.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {pagedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  aria-current={page === num ? 'page' : undefined}
                  className={`w-9 h-9 text-xs font-semibold rounded-lg tabular-nums ${
                    page === num
                      ? 'bg-[#111111] text-white'
                      : 'bg-white border border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
