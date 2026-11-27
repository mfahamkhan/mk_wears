import React from 'react';
import { Home, ShoppingBag, Store, User, X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider, useStore } from './context/StoreContext';
import { StoreHeader } from './components/layout/StoreHeader';
import { StoreFooter } from './components/layout/StoreFooter';
import { CartDrawer } from './components/cart/CartDrawer';
import { FloatingSupportWidget } from './components/chat/FloatingSupportWidget';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import {
  AboutPage,
  ContactPage,
  CustomerReviewsPage,
  FaqPage,
  PolicyPage,
} from './pages/InfoPages';
import { CheckoutPage, OrderConfirmationPage } from './pages/CheckoutPage';
import { AuthPages } from './pages/AuthPages';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';

const ToastBanner: React.FC = () => {
  const { toast, dismissToast } = useStore();
  if (!toast) return null;

  const toneClasses =
    toast.tone === 'success'
      ? 'bg-[#065F46] text-white border-emerald-700'
      : toast.tone === 'error'
      ? 'bg-red-900 text-white border-red-700'
      : 'bg-[#111111] text-white border-zinc-800';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-16 md:bottom-6 left-4 right-4 sm:right-auto sm:max-w-sm z-50 border rounded-xl px-4 py-3 shadow-xl flex items-center justify-between gap-3 text-xs font-medium ${toneClasses}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {toast.tone === 'success' ? (
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : toast.tone === 'error' ? (
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span className="leading-snug">{toast.text}</span>
      </div>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="p-1 rounded hover:bg-white/15 shrink-0"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};

const MobileBottomBar: React.FC<{ pathname: string }> = ({ pathname }) => {
  const { navigate, openCartDrawer, cartCount, authUser } = useStore();

  return (
    <nav
      aria-label="Mobile quick actions"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 h-12 bg-white/95 backdrop-blur-md border-t border-zinc-200 px-2 flex items-center justify-around"
    >
      <button
        type="button"
        onClick={() => navigate('/')}
        aria-label="Home"
        className={`min-w-[44px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
          pathname === '/' ? 'text-[#111111]' : 'text-zinc-500'
        }`}
      >
        <Home className="w-4 h-4" aria-hidden="true" />
        <span>Home</span>
      </button>

      <button
        type="button"
        onClick={() => navigate('/shop')}
        aria-label="Shop catalog"
        className={`min-w-[44px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
          pathname === '/shop' ? 'text-[#111111]' : 'text-zinc-500'
        }`}
      >
        <Store className="w-4 h-4" aria-hidden="true" />
        <span>Shop</span>
      </button>

      <button
        type="button"
        onClick={openCartDrawer}
        aria-label={`Shopping bag with ${cartCount} items`}
        className="min-w-[44px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-zinc-700"
      >
        <ShoppingBag className="w-4 h-4" aria-hidden="true" />
        <span className="tabular-nums">Bag ({cartCount})</span>
      </button>

      <button
        type="button"
        onClick={() => navigate(authUser ? '/account' : '/login')}
        aria-label="Customer account"
        className={`min-w-[44px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
          pathname.startsWith('/account') ? 'text-[#111111]' : 'text-zinc-500'
        }`}
      >
        <User className="w-4 h-4" aria-hidden="true" />
        <span>{authUser ? 'Account' : 'Sign In'}</span>
      </button>
    </nav>
  );
};

const AppRoutes: React.FC = () => {
  const { currentPath } = useStore();
  const rawPath = currentPath.split('?')[0] || '/';
  const pathname = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <>
        <AdminDashboard />
        <ToastBanner />
      </>
    );
  }

  const renderStorefrontPage = () => {
    if (pathname === '/') return <HomePage />;
    if (pathname === '/shop') return <CatalogPage mode="all" />;
    if (pathname === '/new-arrivals') return <CatalogPage mode="new" />;
    if (pathname === '/best-sellers') return <CatalogPage mode="best" />;
    if (pathname === '/offers') return <CatalogPage mode="offers" />;
    if (pathname === '/categories') return <CatalogPage mode="categories" />;
    if (pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(pathname.slice('/product/'.length));
      return <ProductDetailPage slug={slug} />;
    }
    if (pathname === '/about') return <AboutPage />;
    if (pathname === '/contact') return <ContactPage />;
    if (pathname === '/reviews') return <CustomerReviewsPage />;
    if (pathname === '/faq') return <FaqPage />;
    if (pathname === '/shipping-policy') return <PolicyPage type="shipping" />;
    if (pathname === '/return-policy') return <PolicyPage type="return" />;
    if (pathname === '/checkout') return <CheckoutPage />;
    if (pathname.startsWith('/order-confirmation/')) {
      const orderId = decodeURIComponent(pathname.slice('/order-confirmation/'.length));
      return <OrderConfirmationPage orderId={orderId} />;
    }
    if (pathname === '/login') return <AuthPages mode="login" />;
    if (pathname === '/register') return <AuthPages mode="register" />;
    if (pathname === '/forgot-password') return <AuthPages mode="forgot" />;
    if (pathname === '/account' || pathname.startsWith('/account/')) {
      return <CustomerDashboard />;
    }
    return <HomePage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#111111] pb-12 md:pb-0 overflow-x-clip">
      <StoreHeader />
      <main className="flex-1 w-full">{renderStorefrontPage()}</main>
      <StoreFooter />
      <CartDrawer />
      <FloatingSupportWidget />
      <MobileBottomBar pathname={pathname} />
      <ToastBanner />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppRoutes />
      </StoreProvider>
    </ErrorBoundary>
  );
}
