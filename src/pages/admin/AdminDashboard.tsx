import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  FolderTree,
  Inbox,
  LayoutDashboard,
  MailQuestion,
  Menu,
  MessageSquare,
  Package,
  Percent,
  RotateCcw,
  Settings,
  ShoppingCart,
  Star,
  Users,
  X,
  ArrowLeft,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AdminDataProvider, useAdminData } from './AdminDataContext';
import { CategoriesModule, InventoryModule, ProductsModule } from './AdminCatalogModules';
import { CustomersModule, OrdersModule, RefundsModule, ReviewsModule } from './AdminOperationsModules';
import {
  AbandonedCartsModule,
  ConversationsModule,
  InquiriesModule,
  PromotionsCouponsModule,
} from './AdminEngagementModules';
import {
  AdminNotificationsModule,
  AnalyticsModule,
  BusinessSettingsModule,
  OverviewModule,
} from './AdminAnalyticsSettingsModules';

type AdminTabId =
  | 'overview'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'reviews'
  | 'refunds'
  | 'conversations'
  | 'inquiries'
  | 'promotions'
  | 'abandoned'
  | 'analytics'
  | 'notifications'
  | 'settings';

const AdminShellInner: React.FC = () => {
  const { settings, navigate } = useStore();
  const { allConversations, adminNotifications } = useAdminData();
  const [activeTab, setActiveTab] = useState<AdminTabId>(() => {
    const seg = window.location.pathname.replace('/admin', '').replace(/^\//, '');
    return (seg as AdminTabId) || 'overview';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const unreadConvs = allConversations.filter((c) => (c.unreadByAdmin || 0) > 0).length;
  const unreadNotifs = adminNotifications.filter((n) => !n.read).length;

  const navItems: Array<{ id: AdminTabId; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventory', icon: <Boxes className="w-4 h-4" /> },
    { id: 'orders', label: 'Orders', icon: <Inbox className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'reviews', label: 'Reviews', icon: <Star className="w-4 h-4" /> },
    { id: 'refunds', label: 'Refund Requests', icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'conversations', label: 'Conversations', icon: <MessageSquare className="w-4 h-4" />, badge: unreadConvs },
    { id: 'inquiries', label: 'General Inquiries', icon: <MailQuestion className="w-4 h-4" /> },
    { id: 'promotions', label: 'Promotions & Coupons', icon: <Percent className="w-4 h-4" /> },
    { id: 'abandoned', label: 'Abandoned Carts', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, badge: unreadNotifs },
    { id: 'settings', label: 'Business Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const selectTab = (tab: string) => {
    const valid = navItems.some((n) => n.id === tab);
    const next = (valid ? tab : 'overview') as AdminTabId;
    setActiveTab(next);
    setMobileNavOpen(false);
    window.history.replaceState({}, '', next === 'overview' ? '/admin' : `/admin/${next}`);
  };

  const renderSidebarList = () => (
    <nav aria-label="Admin Navigation" className="space-y-1">
      {navItems.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => selectTab(item.id)}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === item.id
              ? 'bg-[#111111] text-white'
              : 'text-zinc-700 hover:bg-zinc-100'
          }`}
        >
          <span className="flex items-center gap-2.5 truncate">
            {item.icon}
            <span className="truncate">{item.label}</span>
          </span>
          {typeof item.badge === 'number' && item.badge > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#065F46] text-white tabular-nums">
              {item.badge}
            </span>
          )}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#111111] flex flex-col">
      <header className="h-14 bg-white border-b border-zinc-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open admin navigation"
            className="lg:hidden p-2 rounded-lg hover:bg-zinc-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display font-bold text-base">{settings.brandName} Admin</span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-zinc-300 rounded-lg hover:bg-zinc-100"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>View Storefront</span>
        </button>
      </header>

      <div className="flex-1 flex">
        <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-zinc-200 p-4 overflow-y-auto">
          {renderSidebarList()}
        </aside>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
            <div className="relative w-72 bg-white h-full p-4 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <span className="font-display font-bold">Admin Menu</span>
                <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1.5">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarList()}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-7xl mx-auto w-full min-w-0">
          {activeTab === 'overview' && <OverviewModule onNavigateTab={selectTab} />}
          {activeTab === 'products' && <ProductsModule />}
          {activeTab === 'categories' && <CategoriesModule />}
          {activeTab === 'inventory' && <InventoryModule />}
          {activeTab === 'orders' && <OrdersModule />}
          {activeTab === 'customers' && <CustomersModule />}
          {activeTab === 'reviews' && <ReviewsModule />}
          {activeTab === 'refunds' && <RefundsModule />}
          {activeTab === 'conversations' && <ConversationsModule />}
          {activeTab === 'inquiries' && <InquiriesModule />}
          {activeTab === 'promotions' && <PromotionsCouponsModule />}
          {activeTab === 'abandoned' && <AbandonedCartsModule />}
          {activeTab === 'analytics' && <AnalyticsModule />}
          {activeTab === 'notifications' && <AdminNotificationsModule onNavigateTab={selectTab} />}
          {activeTab === 'settings' && <BusinessSettingsModule />}
        </main>
      </div>
    </div>
  );
};

export const AdminDashboard: React.FC = () => {
  const { authUser, isAdmin, authLoading, navigate } = useStore();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F7] text-sm text-zinc-600">
        Verifying administrator session...
      </div>
    );
  }

  if (!authUser || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#111111]">Administrator Access Required</h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            This console is restricted to verified MK wears administrators. Sign in with an authorized admin account to continue.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/login?redirect=/admin')}
              className="px-5 py-2.5 text-xs font-semibold bg-[#111111] text-white rounded-lg"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 text-xs font-semibold border border-zinc-300 rounded-lg"
            >
              Back to Store
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminDataProvider>
      <AdminShellInner />
    </AdminDataProvider>
  );
};
