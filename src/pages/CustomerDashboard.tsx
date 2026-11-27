import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Bell, Heart, LogOut, MessageSquare, Package, RotateCcw, Star, User, Clock, Upload } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useStore } from '../context/StoreContext';
import { cancelCustomerOrder } from '../services/orderService';
import { uploadImageFile } from '../services/storageService';
import {
  formatDateTime,
  formatPkr,
  PAKISTANI_PROVINCES,
  type RefundRequest,
  type Review,
} from '../types/ecommerce';
import { ProductCard } from '../components/ui/ProductCard';
import { ResilientImage } from '../components/ui/ResilientImage';

type AccountTab =
  | 'orders'
  | 'profile'
  | 'wishlist'
  | 'recent'
  | 'reviews'
  | 'refunds'
  | 'messages'
  | 'notifications';

export const CustomerDashboard: React.FC = () => {
  const {
    authUser,
    userProfile,
    needsEmailVerification,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    isAdmin,
    myOrders,
    myNotifications,
    myConversations,
    wishlistIds,
    recentlyViewedIds,
    products,
    settings,
    openSupportChat,
    navigate,
    showToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AccountTab>('orders');
  const [myReviews, setMyReviews] = useState<Review[]>([]);
  const [myRefunds, setMyRefunds] = useState<RefundRequest[]>([]);

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState<string>(PAKISTANI_PROVINCES[0]);
  const [postalCode, setPostalCode] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Refund form state
  const [refundOrderId, setRefundOrderId] = useState('');
  const [refundProductId, setRefundProductId] = useState('');
  const [refundReason, setRefundReason] = useState('Wrong size / Fit issue');
  const [refundDesc, setRefundDesc] = useState('');
  const [refundEvidence, setRefundEvidence] = useState<string[]>([]);
  const [submittingRefund, setSubmittingRefund] = useState(false);

  useEffect(() => {
    if (!userProfile) return;
    setFullName(userProfile.fullName || '');
    setPhone(userProfile.phone || userProfile.savedAddress?.phone || '');
    setStreet(userProfile.savedAddress?.street || '');
    setCity(userProfile.savedAddress?.city || '');
    setProvince(userProfile.savedAddress?.province || PAKISTANI_PROVINCES[0]);
    setPostalCode(userProfile.savedAddress?.postalCode || '');
    setMarketingOptIn(Boolean(userProfile.marketingOptIn));
  }, [userProfile]);

  useEffect(() => {
    if (!authUser) return;
    const unsubRev = onSnapshot(
      query(
        collection(db, 'reviews'),
        where('userId', '==', authUser.uid),
        orderBy('createdAt', 'desc')
      ),
      (snap) => setMyReviews(snap.docs.map((d) => d.data() as Review)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    const unsubRef = onSnapshot(
      query(
        collection(db, 'refundRequests'),
        where('userId', '==', authUser.uid),
        orderBy('createdAt', 'desc')
      ),
      (snap) => setMyRefunds(snap.docs.map((d) => d.data() as RefundRequest)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'refundRequests')
    );

    return () => {
      unsubRev();
      unsubRef();
    };
  }, [authUser]);

  if (!authUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Sign In Required</h1>
        <p className="text-sm text-zinc-600">Access your orders, wishlist, refunds, and support threads.</p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="px-6 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg"
        >
          Sign In
        </button>
      </div>
    );
  }

  const deliveredOrders = myOrders.filter((o) => o.status === 'Delivered');
  const selectedRefundOrder = deliveredOrders.find((o) => o.id === refundOrderId);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateDoc(doc(db, 'users', authUser.uid), {
        fullName: fullName.trim(),
        phone: phone.trim(),
        marketingOptIn,
        savedAddress: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          street: street.trim(),
          city: city.trim(),
          province,
          postalCode: postalCode.trim(),
        },
        updatedAt: serverTimestamp(),
      });
      showToast('Profile and saved delivery address updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRefundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, `refunds/${authUser.uid}`);
      setRefundEvidence((prev) => [...prev, url].slice(0, 4));
      showToast('Evidence photo uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRefundOrder || !refundProductId || refundDesc.trim().length < 5) {
      showToast('Please select a delivered order, product, and explain the issue.', 'error');
      return;
    }
    const item = selectedRefundOrder.items.find((i) => i.productId === refundProductId);
    setSubmittingRefund(true);
    try {
      const refId = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const notifId = `notif_ref_${Date.now()}`;
      await setDoc(doc(db, 'refundRequests', refId), {
        id: refId,
        orderId: selectedRefundOrder.id,
        orderNumber: selectedRefundOrder.orderNumber,
        productId: refundProductId,
        productName: item?.productName || '',
        userId: authUser.uid,
        customerName: userProfile?.fullName || authUser.displayName || '',
        customerEmail: authUser.email || '',
        reason: refundReason,
        description: refundDesc.trim(),
        evidenceUrls: refundEvidence,
        status: 'Submitted',
        refundAmountPkr: item?.lineTotalPkr || selectedRefundOrder.totalPkr,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientType: 'admin',
        recipientId: 'admin',
        type: 'refund_submitted',
        title: `New Return Request (${selectedRefundOrder.orderNumber})`,
        message: `${userProfile?.fullName || authUser.email} requested a return for ${item?.productName || 'item'}.`,
        link: '/admin/refunds',
        read: false,
        createdAt: serverTimestamp(),
      });

      setRefundDesc('');
      setRefundEvidence([]);
      setRefundOrderId('');
      setRefundProductId('');
      showToast('Return / refund request submitted.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'refundRequests');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));
  const recentProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const unreadNotifs = myNotifications.filter((n) => !n.read).length;

  const tabs: Array<{ id: AccountTab; label: string; icon: React.ReactNode }> = [
    { id: 'orders', label: `Orders (${myOrders.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile & Address', icon: <User className="w-4 h-4" /> },
    { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: <Heart className="w-4 h-4" /> },
    { id: 'recent', label: 'Recently Viewed', icon: <Clock className="w-4 h-4" /> },
    { id: 'reviews', label: `My Reviews (${myReviews.length})`, icon: <Star className="w-4 h-4" /> },
    { id: 'refunds', label: `Refunds (${myRefunds.length})`, icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'messages', label: `Messages (${myConversations.length})`, icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'notifications', label: `Alerts${unreadNotifs ? ` (${unreadNotifs})` : ''}`, icon: <Bell className="w-4 h-4" /> },
  ];

  const allowedCancelStatuses = settings.allowCancelStatuses || ['Pending', 'Confirmed'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111111]">
            {userProfile?.fullName || authUser.displayName || 'Customer Account'}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">{authUser.email}</p>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 text-xs font-semibold bg-[#065F46] text-white rounded-lg hover:bg-emerald-900"
            >
              Open Admin Console
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-zinc-300 rounded-lg text-zinc-700 hover:bg-zinc-100"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {needsEmailVerification && (
        <div role="alert" className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
          <div>
            <p className="font-semibold">Email Verification Pending</p>
            <p className="mt-0.5">Verify your email address to place orders, submit reviews, or open support chats.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void resendVerificationEmail()}
              className="px-3 py-1.5 border border-amber-700 rounded-md font-semibold"
            >
              Resend Link
            </button>
            <button
              type="button"
              onClick={() => void refreshAuthUser()}
              className="px-3 py-1.5 bg-amber-900 text-white rounded-md font-semibold"
            >
              Refresh Status
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3">
          <nav aria-label="Customer Dashboard" className="bg-white border border-zinc-200 rounded-xl p-2 flex flex-row lg:flex-col gap-1 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#111111] text-white'
                    : 'text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <main className="lg:col-span-9 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
          {activeTab === 'orders' && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold">Order History & Tracking</h2>
              {myOrders.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">You have not placed any orders yet.</p>
              ) : (
                <div className="space-y-4">
                  {myOrders.map((ord) => {
                    const canCancel = allowedCancelStatuses.includes(ord.status);
                    return (
                      <article key={ord.id} className="border border-zinc-200 rounded-xl p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                          <div>
                            <p className="font-mono text-sm font-bold text-[#111111]">{ord.orderNumber}</p>
                            <p className="text-xs text-zinc-500">{formatDateTime(ord.createdAt)}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="px-2.5 py-1 text-xs font-semibold bg-zinc-100 text-zinc-800 rounded">
                              {ord.status}
                            </span>
                            <span className="text-sm font-bold tabular-nums">
                              {formatPkr(ord.totalPkr, settings.currency)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {ord.items.map((item, idx) => (
                            <div key={`${item.productId}_${idx}`} className="flex items-center justify-between text-xs">
                              <span>
                                {item.productName} ({item.size} · {item.color}) × {item.quantity}
                              </span>
                              <span className="tabular-nums font-medium">
                                {formatPkr(item.lineTotalPkr, settings.currency)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                          <div className="flex items-center gap-3 text-xs">
                            <button
                              type="button"
                              onClick={() => navigate(`/order-confirmation/${ord.id}`)}
                              className="font-semibold text-[#111111] underline"
                            >
                              Receipt
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openSupportChat({
                                  orderId: ord.id,
                                  orderNumber: ord.orderNumber,
                                  initialCategory: 'Order Status',
                                })
                              }
                              className="font-medium text-[#065F46] hover:underline"
                            >
                              Message Support
                            </button>
                          </div>
                          {canCancel && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Cancel order ${ord.orderNumber}?`)) return;
                                await cancelCustomerOrder(ord);
                                showToast(`Order ${ord.orderNumber} cancelled.`, 'info');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50"
                            >
                              Cancel Order
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-6">
              <h2 className="font-display text-xl font-semibold">Profile & Saved Delivery Address</h2>
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prof-name" className="block text-xs font-medium text-zinc-700 mb-1">Full Name</label>
                    <input id="prof-name" type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label htmlFor="prof-phone" className="block text-xs font-medium text-zinc-700 mb-1">Phone</label>
                    <input id="prof-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label htmlFor="prof-street" className="block text-xs font-medium text-zinc-700 mb-1">Street Address</label>
                  <input id="prof-street" type="text" value={street} onChange={(e) => setStreet(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="prof-city" className="block text-xs font-medium text-zinc-700 mb-1">City</label>
                    <input id="prof-city" type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label htmlFor="prof-prov" className="block text-xs font-medium text-zinc-700 mb-1">Province</label>
                    <select id="prof-prov" value={province} onChange={(e) => setProvince(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white">
                      {PAKISTANI_PROVINCES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="prof-postal" className="block text-xs font-medium text-zinc-700 mb-1">Postal Code</label>
                    <input id="prof-postal" type="text" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                  <input type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} className="accent-[#111111]" />
                  <span>Receive seasonal drop notifications & cart reminders</span>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!authUser.email) return;
                      await sendPasswordResetEmail(auth, authUser.email);
                      showToast(`Password reset email sent to ${authUser.email}.`, 'success');
                    }}
                    className="text-xs font-semibold text-zinc-700 underline hover:text-[#111111]"
                  >
                    Send Password Reset Email
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold">Saved Wishlist</h2>
              {wishlistProducts.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">No items saved in your wishlist yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {wishlistProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'recent' && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold">Recently Viewed Products</h2>
              {recentProducts.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">Browse products to build your viewing history.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {recentProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold">My Product Reviews</h2>
              {myReviews.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">You have not submitted any product reviews yet.</p>
              ) : (
                <div className="space-y-3">
                  {myReviews.map((rev) => (
                    <div key={rev.id} className="p-4 border border-zinc-200 rounded-xl space-y-1.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{rev.productName || rev.productId}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-zinc-100 capitalize">{rev.status}</span>
                      </div>
                      <p className="text-amber-600 text-xs">{'★'.repeat(rev.rating)}</p>
                      <p className="text-zinc-700 text-xs">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'refunds' && (
            <div className="space-y-8">
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Request a Return or Refund</h2>
                {deliveredOrders.length === 0 ? (
                  <p className="text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg p-4">
                    Return requests are available once an order reaches <strong>Delivered</strong> status.
                  </p>
                ) : (
                  <form onSubmit={(e) => void handleSubmitRefund(e)} className="space-y-4 border border-zinc-200 rounded-xl p-5 bg-[#FAF9F7]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="ref-order" className="block text-xs font-medium text-zinc-700 mb-1">Delivered Order *</label>
                        <select
                          id="ref-order"
                          value={refundOrderId}
                          onChange={(e) => {
                            setRefundOrderId(e.target.value);
                            setRefundProductId('');
                          }}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option value="">Select order...</option>
                          {deliveredOrders.map((o) => (
                            <option key={o.id} value={o.id}>{o.orderNumber} ({formatPkr(o.totalPkr)})</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ref-product" className="block text-xs font-medium text-zinc-700 mb-1">Product *</label>
                        <select
                          id="ref-product"
                          value={refundProductId}
                          onChange={(e) => setRefundProductId(e.target.value)}
                          disabled={!selectedRefundOrder}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option value="">Select item...</option>
                          {selectedRefundOrder?.items.map((item) => (
                            <option key={item.productId} value={item.productId}>
                              {item.productName} ({item.size} · {item.color})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="ref-reason" className="block text-xs font-medium text-zinc-700 mb-1">Reason *</label>
                      <select
                        id="ref-reason"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        <option>Wrong size / Fit issue</option>
                        <option>Damaged or defective item</option>
                        <option>Incorrect item received</option>
                        <option>Quality not as expected</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ref-desc" className="block text-xs font-medium text-zinc-700 mb-1">Issue Details *</label>
                      <textarea
                        id="ref-desc"
                        rows={3}
                        required
                        value={refundDesc}
                        onChange={(e) => setRefundDesc(e.target.value)}
                        placeholder="Describe the issue clearly..."
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer">
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        <span>Upload supporting photos ({refundEvidence.length}/4)</span>
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleRefundUpload(e)} />
                      </label>
                      <button
                        type="submit"
                        disabled={submittingRefund}
                        className="px-5 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
                      >
                        {submittingRefund ? 'Submitting...' : 'Submit Refund Request'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#111111]">Your Refund History</h3>
                {myRefunds.length === 0 ? (
                  <p className="text-xs text-zinc-500">No refund requests submitted.</p>
                ) : (
                  myRefunds.map((rf) => (
                    <div key={rf.id} className="p-4 border border-zinc-200 rounded-xl space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#111111]">
                          {rf.orderNumber} · {rf.productName}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-zinc-100 font-semibold">{rf.status}</span>
                      </div>
                      <p className="text-zinc-600">{rf.reason} — {rf.description}</p>
                      {rf.evidenceUrls && rf.evidenceUrls.length > 0 && (
                        <div className="flex gap-2">
                          {rf.evidenceUrls.map((u, idx) => (
                            <ResilientImage key={`${u}_${idx}`} src={u} alt="Refund evidence" className="w-14 h-14 rounded object-cover" />
                          ))}
                        </div>
                      )}
                      {rf.adminResponse && (
                        <p className="p-2.5 bg-zinc-50 border border-zinc-200 rounded text-zinc-800">
                          <strong>Store Response:</strong> {rf.adminResponse}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'messages' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold">Support Conversations</h2>
                <button
                  type="button"
                  onClick={() => openSupportChat()}
                  className="px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg"
                >
                  Open Live Chat
                </button>
              </div>
              {myConversations.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">No support threads yet.</p>
              ) : (
                <div className="space-y-3">
                  {myConversations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openSupportChat()}
                      className="w-full text-left p-4 border border-zinc-200 rounded-xl hover:bg-zinc-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111111] truncate">{c.subject}</p>
                        <p className="text-xs text-zinc-500 truncate mt-0.5">{c.lastMessageText}</p>
                      </div>
                      <span className="text-xs px-2 py-0.5 rounded bg-zinc-100 capitalize shrink-0">{c.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold">Notifications</h2>
              {myNotifications.length === 0 ? (
                <p className="text-sm text-zinc-500 py-8 text-center">No notifications yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {myNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 border rounded-xl flex items-start justify-between gap-3 ${
                        n.read ? 'border-zinc-200 bg-white' : 'border-emerald-200 bg-emerald-50/40'
                      }`}
                    >
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-[#111111]">{n.title}</p>
                        <p className="text-zinc-600">{n.message}</p>
                        <p className="text-[11px] text-zinc-400">{formatDateTime(n.createdAt)}</p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateDoc(doc(db, 'notifications', n.id), { read: true });
                          }}
                          className="text-xs font-semibold text-[#065F46] hover:underline shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
