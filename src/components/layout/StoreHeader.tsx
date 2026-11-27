import React, { useEffect, useMemo, useState } from 'react';
import { Menu, Search, ShoppingBag, User, X, ShieldCheck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { computeEffectivePrice, formatPkr } from '../../types/ecommerce';
import { ResilientImage } from '../ui/ResilientImage';

export const StoreHeader: React.FC = () => {
  const {
    currentPath,
    navigate,
    settings,
    products,
    promotions,
    cartCount,
    openCartDrawer,
    authUser,
    isAdmin,
  } = useStore();

  const [promoDismissed, setPromoDismissed] = useState(false);
  const [countdownText, setCountdownText] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!settings.promoBannerEnabled || !settings.promoBannerEndsAt) {
      setCountdownText('');
      return;
    }
    const updateTimer = () => {
      const diff = new Date(settings.promoBannerEndsAt!).getTime() - Date.now();
      if (diff <= 0) {
        setCountdownText('');
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      setCountdownText(`${d}d ${h}h ${m}m`);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 30000);
    return () => window.clearInterval(id);
  }, [settings.promoBannerEnabled, settings.promoBannerEndsAt]);

  const searchSuggestions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.active &&
          (p.name.toLowerCase().includes(q) ||
            (p.categoryName || '').toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [products, searchTerm]);

  const navItems = [
    { label: 'Shop All', path: '/shop' },
    { label: 'New Arrivals', path: '/new-arrivals' },
    { label: 'Best Sellers', path: '/best-sellers' },
    { label: 'Offers', path: '/offers' },
    { label: 'Categories', path: '/categories' },
  ];

  return (
    <>
      {settings.promoBannerEnabled && !promoDismissed && settings.promoBannerText && (
        <div className="bg-[#111111] text-white text-xs h-9 px-4 flex items-center justify-between gap-3">
          <div className="w-6 shrink-0" aria-hidden="true" />
          <p className="truncate text-center font-medium">
            {settings.promoBannerText}
            {countdownText && (
              <span className="ml-2 font-mono text-emerald-300 tabular-nums">
                Ends in {countdownText}
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={() => setPromoDismissed(true)}
            aria-label="Dismiss announcement"
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden w-11 h-11 -ml-2 flex items-center justify-center text-zinc-800 hover:bg-zinc-100 rounded-lg"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#111111] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] rounded"
            >
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.brandName}
                  className="h-7 w-auto object-contain"
                />
              ) : null}
              <span className="font-display">{settings.brandName}</span>
            </button>
          </div>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 py-1 ${
                    active
                      ? 'text-[#111111] border-[#111111]'
                      : 'text-zinc-600 border-transparent hover:text-[#111111]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Actions & Primary Bag CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search products"
              className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-[#111111] hover:bg-zinc-100 rounded-lg transition-colors"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#065F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate(authUser ? '/account' : '/login')}
              aria-label={authUser ? 'Customer dashboard' : 'Sign in'}
              className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-[#111111] hover:bg-zinc-100 rounded-lg transition-colors"
            >
              <User className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={openCartDrawer}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation"
            className="relative w-80 max-w-[85vw] bg-white h-full p-6 flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-zinc-200">
                <span className="font-display text-lg font-bold">{settings.brandName}</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-zinc-100"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="mt-4 flex flex-col gap-1">
                {[
                  ...navItems,
                  { label: 'About Us', path: '/about' },
                  { label: 'Customer Reviews', path: '/reviews' },
                  { label: 'Contact Us', path: '/contact' },
                  { label: 'FAQs', path: '/faq' },
                  { label: authUser ? 'My Account' : 'Sign In / Register', path: authUser ? '/account' : '/login' },
                  ...(isAdmin ? [{ label: 'Admin Console', path: '/admin' }] : []),
                ].map((link) => (
                  <button
                    key={link.path}
                    type="button"
                    onClick={() => {
                      navigate(link.path);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-3 text-sm font-medium text-zinc-800 hover:bg-zinc-100 rounded-lg"
                  >
                    {link.label}
                  </button>
                ))}
              </nav>
            </div>
            <div className="pt-4 border-t border-zinc-200 text-xs text-zinc-500">
              <p>{settings.contactEmail}</p>
              <p className="mt-1">{settings.phoneNumber}</p>
            </div>
          </div>
        </div>
      )}

      {/* Search Overlay with Live Suggestions */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search store catalog"
          className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-16 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-xl border border-zinc-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
              <label htmlFor="store-live-search" className="sr-only">
                Search products
              </label>
              <input
                id="store-live-search"
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchTerm.trim()) {
                    setSearchOpen(false);
                    navigate(`/shop?q=${encodeURIComponent(searchTerm.trim())}`);
                  }
                }}
                placeholder="Search hoodies, linen shirts, cargos, SKU..."
                className="flex-1 text-sm text-[#111111] placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:text-[#111111]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {searchTerm.trim() && (
              <div className="max-h-96 overflow-y-auto divide-y divide-zinc-100">
                {searchSuggestions.length === 0 ? (
                  <p className="p-6 text-sm text-zinc-500 text-center">
                    No matching products found for “{searchTerm}”.
                  </p>
                ) : (
                  searchSuggestions.map((prod) => {
                    const pricing = computeEffectivePrice(prod, promotions);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/product/${prod.slug}`);
                        }}
                        className="w-full p-3 flex items-center gap-4 hover:bg-zinc-50 text-left transition-colors"
                      >
                        <ResilientImage
                          src={prod.images[0]}
                          alt={prod.name}
                          className="w-14 h-14 rounded object-cover shrink-0 bg-[#F2F0EC]"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#111111] truncate">{prod.name}</p>
                          <p className="text-xs text-zinc-500 truncate">
                            {prod.categoryName} · {prod.sku}
                          </p>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[#111111] shrink-0">
                          {formatPkr(pricing.finalPricePkr, settings.currency)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
