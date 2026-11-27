import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Download, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { useAdminData } from './AdminDataContext';
import { seedInitialCatalogToFirestore } from '../../data/seedCatalog';
import { uploadImageFile } from '../../services/storageService';
import {
  formatDateTime,
  formatPkr,
  toJsDate,
  type BusinessSettings,
  type OrderStatus,
} from '../../types/ecommerce';

const CHART_COLORS = ['#111111', '#065F46', '#D97706', '#2563EB', '#DC2626', '#71717A'];

export const OverviewModule: React.FC<{ onNavigateTab: (tab: string) => void }> = ({
  onNavigateTab,
}) => {
  const { products, settings } = useStore();
  const {
    allOrders,
    allRefunds,
    allConversations,
    allReviews,
    allInquiries,
    emailConfigured,
  } = useAdminData();

  const nonCancelled = allOrders.filter((o) => o.status !== 'Cancelled');
  const grossSales = nonCancelled.reduce((s, o) => s + Number(o.totalPkr || 0), 0);
  const pendingOrders = allOrders.filter((o) => o.status === 'Pending').length;
  const unreadConvs = allConversations.filter((c) => (c.unreadByAdmin || 0) > 0).length;
  const pendingRefunds = allRefunds.filter(
    (r) => r.status === 'Submitted' || r.status === 'Under Review'
  ).length;
  const pendingReviews = allReviews.filter((r) => r.status === 'pending').length;
  const openInquiries = allInquiries.filter((i) => i.status === 'new').length;
  const lowStockProducts = products.filter(
    (p) => p.availabilityStatus === 'Low Stock' || p.availabilityStatus === 'Out of Stock'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Overview</h2>
          <p className="text-xs text-zinc-500">Live store metrics computed directly from Firestore.</p>
        </div>
      </div>

      {!emailConfigured && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Transactional Email Provider Notice</p>
            <p className="mt-0.5">
              <code>EMAIL_API_KEY</code> is not yet configured in environment secrets. Outgoing order, refund, and reply emails are logged cleanly on the server without falsely reporting delivery.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Gross Sales</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">
            {formatPkr(grossSales, settings.currency)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 tabular-nums">{nonCancelled.length} active orders</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="bg-white border border-zinc-200 rounded-xl p-5 text-left hover:border-zinc-400"
        >
          <p className="text-xs text-zinc-500">Pending Orders</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">{pendingOrders}</p>
          <p className="mt-1 text-xs text-[#065F46] font-medium">Review fulfillment →</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('conversations')}
          className="bg-white border border-zinc-200 rounded-xl p-5 text-left hover:border-zinc-400"
        >
          <p className="text-xs text-zinc-500">Unread Conversations</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">{unreadConvs}</p>
          <p className="mt-1 text-xs text-[#065F46] font-medium">Open support inbox →</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('refunds')}
          className="bg-white border border-zinc-200 rounded-xl p-5 text-left hover:border-zinc-400"
        >
          <p className="text-xs text-zinc-500">Action Queue</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">
            {pendingRefunds + pendingReviews + openInquiries}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {pendingRefunds} refunds · {pendingReviews} reviews · {openInquiries} inquiries
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Orders</h3>
            <button type="button" onClick={() => onNavigateTab('orders')} className="text-xs font-medium underline">
              All Orders
            </button>
          </div>
          {allOrders.slice(0, 5).length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">No orders placed yet.</p>
          ) : (
            <div className="divide-y divide-zinc-100 text-xs">
              {allOrders.slice(0, 5).map((o) => (
                <div key={o.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-mono font-semibold">{o.orderNumber}</p>
                    <p className="text-zinc-500">{o.customerName} · {o.status}</p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatPkr(o.totalPkr, settings.currency)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Low-Stock & Out-of-Stock Alerts</h3>
            <button type="button" onClick={() => onNavigateTab('inventory')} className="text-xs font-medium underline">
              Adjust Inventory
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-[#065F46] py-6 text-center">All products are comfortably stocked.</p>
          ) : (
            <div className="divide-y divide-zinc-100 text-xs">
              {lowStockProducts.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-zinc-500 font-mono">{p.sku}</p>
                  </div>
                  <span className="font-semibold text-amber-800 tabular-nums">{p.totalStock} left</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const AnalyticsModule: React.FC = () => {
  const { products, categories, settings } = useStore();
  const { allOrders, allRefunds, allCustomers } = useAdminData();

  const [rangePreset, setRangePreset] = useState<'today' | '7d' | '30d' | '90d' | 'custom'>('30d');
  const [customStart, setCustomStart] = useState(() =>
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const { startMs, endMs } = useMemo(() => {
    const now = new Date();
    const end = now.getTime();
    if (rangePreset === 'today') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      return { startMs: startOfDay, endMs: end };
    }
    if (rangePreset === '7d') return { startMs: end - 7 * 86400000, endMs: end };
    if (rangePreset === '30d') return { startMs: end - 30 * 86400000, endMs: end };
    if (rangePreset === '90d') return { startMs: end - 90 * 86400000, endMs: end };
    return {
      startMs: new Date(customStart).getTime(),
      endMs: new Date(customEnd).getTime() + 86399999,
    };
  }, [rangePreset, customStart, customEnd]);

  const filteredOrders = useMemo(
    () =>
      allOrders.filter((o) => {
        const ms = toJsDate(o.createdAt)?.getTime() ?? Date.now();
        return ms >= startMs && ms <= endMs;
      }),
    [allOrders, startMs, endMs]
  );

  const filteredRefunds = useMemo(
    () =>
      allRefunds.filter((r) => {
        const ms = toJsDate(r.createdAt)?.getTime() ?? Date.now();
        return ms >= startMs && ms <= endMs;
      }),
    [allRefunds, startMs, endMs]
  );

  const grossSalesPkr = useMemo(
    () =>
      filteredOrders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((s, o) => s + Number(o.totalPkr || 0), 0),
    [filteredOrders]
  );

  const refundsTotalPkr = useMemo(
    () =>
      filteredRefunds
        .filter((r) => r.status === 'Approved' || r.status === 'Refund Processed')
        .reduce((s, r) => s + Number(r.refundAmountPkr || 0), 0),
    [filteredRefunds]
  );

  const netRevenuePkr = Math.max(0, grossSalesPkr - refundsTotalPkr);

  const pendingOrdersValuePkr = useMemo(
    () =>
      filteredOrders
        .filter((o) => o.status === 'Pending' || o.status === 'Confirmed' || o.status === 'Packed' || o.status === 'Shipped')
        .reduce((s, o) => s + Number(o.totalPkr || 0), 0),
    [filteredOrders]
  );

  // Daily Revenue & Order Trends
  const dailyTrendData = useMemo(() => {
    const map = new Map<string, { date: string; revenue: number; orders: number }>();
    for (const o of filteredOrders) {
      if (o.status === 'Cancelled') continue;
      const d = toJsDate(o.createdAt) || new Date();
      const key = d.toISOString().slice(0, 10);
      const entry = map.get(key) || { date: key, revenue: 0, orders: 0 };
      entry.revenue += Number(o.totalPkr || 0);
      entry.orders += 1;
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredOrders]);

  // Top Product Sales
  const topProductData = useMemo(() => {
    const map = new Map<string, { name: string; sales: number; units: number }>();
    for (const o of filteredOrders) {
      if (o.status === 'Cancelled') continue;
      for (const item of o.items) {
        const entry = map.get(item.productId) || {
          name: item.productName.slice(0, 22),
          sales: 0,
          units: 0,
        };
        entry.sales += Number(item.lineTotalPkr || 0);
        entry.units += Number(item.quantity || 0);
        map.set(item.productId, entry);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 6);
  }, [filteredOrders]);

  // Category Performance
  const categoryData = useMemo(() => {
    const prodCatMap = new Map(products.map((p) => [p.id, p.categoryName || 'Other']));
    const map = new Map<string, { category: string; revenue: number }>();
    for (const cat of categories) {
      map.set(cat.name, { category: cat.name, revenue: 0 });
    }
    for (const o of filteredOrders) {
      if (o.status === 'Cancelled') continue;
      for (const item of o.items) {
        const catName = prodCatMap.get(item.productId) || 'Other';
        const entry = map.get(catName) || { category: catName, revenue: 0 };
        entry.revenue += Number(item.lineTotalPkr || 0);
        map.set(catName, entry);
      }
    }
    return Array.from(map.values());
  }, [filteredOrders, products, categories]);

  // Order Status Distribution
  const statusDistribution = useMemo(() => {
    const counts = new Map<OrderStatus, number>();
    for (const o of filteredOrders) {
      counts.set(o.status, (counts.get(o.status) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredOrders]);

  // Customer Acquisition Trend
  const customerAcquisitionData = useMemo(() => {
    const map = new Map<string, { date: string; customers: number }>();
    for (const u of allCustomers) {
      const d = toJsDate(u.createdAt);
      if (!d) continue;
      const ms = d.getTime();
      if (ms < startMs || ms > endMs) continue;
      const key = d.toISOString().slice(0, 10);
      const entry = map.get(key) || { date: key, customers: 0 };
      entry.customers += 1;
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [allCustomers, startMs, endMs]);

  const handleExportCsv = () => {
    const headers = ['Order Number', 'Date', 'Customer', 'City', 'Status', 'Payment Status', 'Total PKR'];
    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      toJsDate(o.createdAt)?.toISOString() || '',
      `"${(o.customerName || '').replace(/"/g, '""')}"`,
      `"${(o.shippingAddress?.city || '').replace(/"/g, '""')}"`,
      o.status,
      o.paymentStatus,
      String(o.totalPkr),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mk-wears-analytics-${rangePreset}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Real-Data Analytics</h2>
          <p className="text-xs text-zinc-500">
            Computed exclusively from actual Firestore order, refund, product, and customer documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'today', label: 'Today' },
            { id: '7d', label: 'Last 7 days' },
            { id: '30d', label: 'Last 30 days' },
            { id: '90d', label: 'Last 90 days' },
            { id: 'custom', label: 'Custom' },
          ] as const).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setRangePreset(p.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                rangePreset === p.id ? 'bg-[#111111] text-white' : 'bg-white border border-zinc-200 text-zinc-700'
              }`}
            >
              {p.label}
            </button>
          ))}

          {rangePreset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="px-2 py-1.5 bg-white border border-zinc-300 rounded-lg" />
              <span>to</span>
              <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="px-2 py-1.5 bg-white border border-zinc-300 rounded-lg" />
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#065F46] text-white rounded-lg hover:bg-emerald-900"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Separated Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Gross Sales</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatPkr(grossSalesPkr, settings.currency)}</p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Net Revenue (After Refunds)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#065F46]">{formatPkr(netRevenuePkr, settings.currency)}</p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Refunds</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-red-700">{formatPkr(refundsTotalPkr, settings.currency)}</p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Pending Fulfillment Value</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{formatPkr(pendingOrdersValuePkr, settings.currency)}</p>
        </div>
      </div>

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Revenue Trends ({settings.currency})</h3>
          <div className="h-64">
            {dailyTrendData.length === 0 ? (
              <p className="h-full flex items-center justify-center text-xs text-zinc-400">No order revenue in selected range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="revenue" stroke="#065F46" fill="#065F46" fillOpacity={0.15} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Order Trends</h3>
          <div className="h-64">
            {dailyTrendData.length === 0 ? (
              <p className="h-full flex items-center justify-center text-xs text-zinc-400">No orders in selected range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="orders" fill="#111111" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Top Product Sales ({settings.currency})</h3>
          <div className="h-64">
            {topProductData.length === 0 ? (
              <p className="h-full flex items-center justify-center text-xs text-zinc-400">No product sales recorded in range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProductData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="sales" fill="#065F46" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Category Performance ({settings.currency})</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Order Status Distribution</h3>
          <div className="h-64">
            {statusDistribution.length === 0 ? (
              <p className="h-full flex items-center justify-center text-xs text-zinc-400">No orders in selected range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusDistribution} dataKey="value" nameKey="name" outerRadius={80} label>
                    {statusDistribution.map((_, index) => (
                      <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Customer Acquisition</h3>
          <div className="h-64">
            {customerAcquisitionData.length === 0 ? (
              <p className="h-full flex items-center justify-center text-xs text-zinc-400">No customer signups in selected range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={customerAcquisitionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="customers" stroke="#D97706" fill="#D97706" fillOpacity={0.15} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AdminNotificationsModule: React.FC<{ onNavigateTab: (tab: string) => void }> = ({
  onNavigateTab,
}) => {
  const { adminNotifications } = useAdminData();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Notifications</h2>
        <p className="text-xs text-zinc-500">Alerts for new orders, support messages, refunds, reviews, and inquiries.</p>
      </div>
      <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100">
        {adminNotifications.length === 0 ? (
          <p className="p-8 text-center text-sm text-zinc-500">No admin notifications yet.</p>
        ) : (
          adminNotifications.map((n) => (
            <div key={n.id} className={`p-4 flex items-center justify-between gap-4 text-xs ${n.read ? '' : 'bg-emerald-50/40'}`}>
              <div>
                <p className="font-semibold text-[#111111]">{n.title}</p>
                <p className="text-zinc-600 mt-0.5">{n.message}</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">{formatDateTime(n.createdAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                {n.link && (
                  <button
                    type="button"
                    onClick={() => {
                      const segment = n.link?.split('/').pop() || 'overview';
                      onNavigateTab(segment);
                    }}
                    className="font-semibold underline text-[#111111]"
                  >
                    Open
                  </button>
                )}
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => updateDoc(doc(db, 'notifications', n.id), { read: true })}
                    className="text-[#065F46] font-semibold"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const BusinessSettingsModule: React.FC = () => {
  const { settings, authUser, showToast } = useStore();
  const [form, setForm] = useState<BusinessSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, 'brand');
      setForm((prev) => ({ ...prev, logoUrl: url }));
      showToast('Brand logo uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'businessSettings', 'default'),
        {
          ...form,
          id: 'default',
          defaultShippingFeePkr: Number(form.defaultShippingFeePkr),
          freeShippingThresholdPkr: Number(form.freeShippingThresholdPkr),
          abandonedCartMinutes: Number(form.abandonedCartMinutes || 45),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      showToast('Business settings saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'businessSettings/default');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Business Settings</h2>
          <p className="text-xs text-zinc-500">
            Configure brand identity, shipping thresholds, banners, WhatsApp, and store policies dynamically.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const seeded = await seedInitialCatalogToFirestore(authUser?.email || '');
            showToast(
              seeded ? 'Starter catalog seeded into Firestore.' : 'Catalog already exists in Firestore.',
              'info'
            );
          }}
          className="px-4 py-2 text-xs font-semibold border border-zinc-300 rounded-lg hover:bg-zinc-100"
        >
          Seed Starter Catalog
        </button>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-6 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block font-medium mb-1">Business Name</label>
            <input type="text" required value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Contact Email</label>
            <input type="email" required value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Currency Code</label>
            <input type="text" required value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-medium mb-1">Phone Number</label>
            <input type="text" value={form.phoneNumber || ''} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">WhatsApp Number</label>
            <input type="text" value={form.whatsappNumber || ''} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Store Address</label>
            <input type="text" value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-medium mb-1">Default Shipping Fee ({form.currency})</label>
            <input type="number" min={0} value={form.defaultShippingFeePkr} onChange={(e) => setForm({ ...form, defaultShippingFeePkr: Number(e.target.value) })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Free Shipping Threshold ({form.currency})</label>
            <input type="number" min={0} value={form.freeShippingThresholdPkr} onChange={(e) => setForm({ ...form, freeShippingThresholdPkr: Number(e.target.value) })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
          </div>
          <div>
            <label className="block font-medium mb-1">Brand Logo Upload</label>
            <label className="inline-flex items-center gap-2 px-3 py-2 border border-zinc-300 rounded-lg cursor-pointer hover:bg-zinc-50 w-full">
              <Upload className="w-4 h-4" />
              <span className="truncate">{form.logoUrl ? 'Logo uploaded (replace)' : 'Upload PNG/JPG Logo'}</span>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleLogoUpload(e)} />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium mb-1">Instagram URL</label>
            <input type="url" value={form.instagramUrl || ''} onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Facebook URL</label>
            <input type="url" value={form.facebookUrl || ''} onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-zinc-100">
          <div className="flex items-center justify-between">
            <label className="font-semibold text-sm">Promotional Announcement Bar</label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(form.promoBannerEnabled)} onChange={(e) => setForm({ ...form, promoBannerEnabled: e.target.checked })} />
              <span>Enabled</span>
            </label>
          </div>
          <input type="text" value={form.promoBannerText || ''} onChange={(e) => setForm({ ...form, promoBannerText: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium mb-1">Hero Headline</label>
              <input type="text" value={form.heroBannerTitle || ''} onChange={(e) => setForm({ ...form, heroBannerTitle: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium mb-1">Hero CTA Text</label>
              <input type="text" value={form.heroCtaText || ''} onChange={(e) => setForm({ ...form, heroCtaText: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-zinc-100">
          <div>
            <label className="block font-medium mb-1">Shipping Policy</label>
            <textarea rows={3} value={form.shippingPolicyText || ''} onChange={(e) => setForm({ ...form, shippingPolicyText: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Return & Refund Policy</label>
            <textarea rows={3} value={form.returnPolicyText || ''} onChange={(e) => setForm({ ...form, returnPolicyText: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="px-6 py-2.5 bg-[#111111] text-white font-semibold rounded-lg hover:bg-zinc-800 disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Business Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
