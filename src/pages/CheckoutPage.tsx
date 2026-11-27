import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { CheckCircle2, Lock, Printer, ShieldCheck, Truck } from 'lucide-react';
import { db } from '../lib/firebase';
import { useStore } from '../context/StoreContext';
import { placeOrderAtomically } from '../services/orderService';
import {
  formatDateTime,
  formatPkr,
  isValidPakistaniPhone,
  PAKISTANI_PROVINCES,
  type Order,
  type PaymentMethod,
} from '../types/ecommerce';
import { ResilientImage } from '../components/ui/ResilientImage';

export const CheckoutPage: React.FC = () => {
  const {
    authUser,
    userProfile,
    needsEmailVerification,
    resendVerificationEmail,
    refreshAuthUser,
    cartItems,
    appliedCoupon,
    cartSubtotalPkr,
    cartDiscountPkr,
    cartShippingPkr,
    cartTotalPkr,
    promotions,
    settings,
    clearLocalCart,
    navigate,
    showToast,
  } = useStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState<string>(PAKISTANI_PROVINCES[0]);
  const [postalCode, setPostalCode] = useState('');
  const [instructions, setInstructions] = useState('');
  const [saveAddress, setSaveAddress] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');

  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(
    () => `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  useEffect(() => {
    if (userProfile) {
      setFullName((prev) => prev || userProfile.savedAddress?.fullName || userProfile.fullName || '');
      setEmail((prev) => prev || userProfile.email || authUser?.email || '');
      setPhone((prev) => prev || userProfile.savedAddress?.phone || userProfile.phone || '');
      setStreet((prev) => prev || userProfile.savedAddress?.street || '');
      setCity((prev) => prev || userProfile.savedAddress?.city || '');
      if (userProfile.savedAddress?.province) {
        setProvince(userProfile.savedAddress.province);
      }
      setPostalCode((prev) => prev || userProfile.savedAddress?.postalCode || '');
    } else if (authUser) {
      setFullName((prev) => prev || authUser.displayName || '');
      setEmail((prev) => prev || authUser.email || '');
    }
  }, [userProfile, authUser]);

  if (cartItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111111]">Your Bag Is Empty</h1>
        <p className="text-sm text-zinc-600">Add wearables to your bag before checking out.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 text-sm font-semibold bg-[#111111] text-white rounded-lg"
        >
          Browse Catalog
        </button>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-4">
          <Lock className="w-8 h-8 mx-auto text-zinc-700" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-[#111111]">Sign In to Complete Checkout</h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Your shopping bag is preserved. Sign in or create an account so we can link your order tracking, verification, and Cash on Delivery dispatch updates.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={() => navigate('/login?redirect=/checkout')}
              className="px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/register?redirect=/checkout')}
              className="px-5 py-2.5 text-sm font-semibold border border-zinc-300 text-[#111111] rounded-lg"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const validateStep1 = (): boolean => {
    if (fullName.trim().length < 2) {
      showToast('Please enter your full name.', 'error');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast('Please enter a valid email address.', 'error');
      return false;
    }
    if (!isValidPakistaniPhone(phone)) {
      showToast('Enter a valid Pakistani mobile number (e.g., 03XX-XXXXXXX or +923XXXXXXXXX).', 'error');
      return false;
    }
    if (street.trim().length < 5 || city.trim().length < 2) {
      showToast('Please enter your complete street address and city.', 'error');
      return false;
    }
    return true;
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    if (needsEmailVerification) {
      showToast('Please verify your email address before placing an order.', 'error');
      return;
    }
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      if (saveAddress) {
        await updateDoc(doc(db, 'users', authUser.uid), {
          fullName: fullName.trim(),
          phone: phone.trim(),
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
      }

      const result = await placeOrderAtomically({
        idempotencyKey,
        customerName: fullName.trim(),
        customerEmail: email.trim(),
        customerPhone: phone.trim(),
        shippingAddress: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          street: street.trim(),
          city: city.trim(),
          province,
          postalCode: postalCode.trim(),
        },
        deliveryInstructions: instructions.trim(),
        couponCode: appliedCoupon?.code || '',
        paymentMethod,
        items: cartItems,
        promotions,
        settings,
      });

      clearLocalCart();
      showToast(`Order ${result.order.orderNumber} placed successfully.`, 'success');
      navigate(`/order-confirmation/${result.order.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to complete order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111111]">Checkout</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Secure Cash on Delivery across Pakistan · {settings.currency}
          </p>
        </div>

        <ol className="flex items-center gap-3 text-xs font-medium">
          {[
            { num: 1 as const, label: '1. Delivery' },
            { num: 2 as const, label: '2. Payment' },
            { num: 3 as const, label: '3. Confirm' },
          ].map((s) => (
            <li
              key={s.num}
              className={`px-3 py-1.5 rounded-md ${
                step === s.num
                  ? 'bg-[#111111] text-white'
                  : step > s.num
                  ? 'bg-emerald-50 text-[#065F46] border border-emerald-200'
                  : 'bg-zinc-100 text-zinc-500'
              }`}
            >
              {s.label}
            </li>
          ))}
        </ol>
      </div>

      {needsEmailVerification && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950"
        >
          <div>
            <p className="font-semibold">Verify Your Email Before Placing Order</p>
            <p className="mt-0.5">
              We sent a verification link to <strong>{authUser.email}</strong>. Click the link, then refresh status.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void resendVerificationEmail()}
              className="px-3 py-1.5 border border-amber-700 rounded-md font-semibold hover:bg-amber-100"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={() => void refreshAuthUser()}
              className="px-3 py-1.5 bg-amber-900 text-white rounded-md font-semibold hover:bg-amber-800"
            >
              I Verified
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                Delivery Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="chk-name" className="block text-xs font-medium text-zinc-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="chk-email" className="block text-xs font-medium text-zinc-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    id="chk-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-zinc-700 mb-1">
                  Pakistani Mobile Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX or +923XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="chk-street" className="block text-xs font-medium text-zinc-700 mb-1">
                  Complete Delivery Address *
                </label>
                <input
                  id="chk-street"
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="House / Flat #, Street, Block / Sector, Landmark"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-zinc-700 mb-1">
                    City *
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Lahore, Karachi..."
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="chk-province" className="block text-xs font-medium text-zinc-700 mb-1">
                    Province / Territory *
                  </label>
                  <select
                    id="chk-province"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    {PAKISTANI_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="chk-postal" className="block text-xs font-medium text-zinc-700 mb-1">
                    Postal Code (Optional)
                  </label>
                  <input
                    id="chk-postal"
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="54000"
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="chk-instructions" className="block text-xs font-medium text-zinc-700 mb-1">
                  Delivery Instructions (Optional)
                </label>
                <textarea
                  id="chk-instructions"
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Call before arrival, preferred gate, etc."
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(e) => setSaveAddress(e.target.checked)}
                  className="accent-[#111111]"
                />
                <span>Save these delivery details to my profile for faster future checkout</span>
              </label>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep1()) setStep(2);
                  }}
                  className="px-6 py-3 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
                >
                  Continue to Payment
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                Payment Method
              </h2>

              <label className="flex items-start gap-3 p-4 border-2 border-[#111111] rounded-xl bg-[#FAF9F7] cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 accent-[#111111]"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
                    <span className="text-sm font-semibold text-[#111111]">
                      Cash on Delivery (COD)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    Pay in cash to the courier upon receiving your parcel. Exact PKR total is verified on dispatch.
                  </p>
                </div>
              </label>

              <div className="p-4 border border-zinc-200 rounded-xl bg-zinc-50 text-xs text-zinc-500 flex items-center justify-between">
                <span>Online Card / Bank Transfer / Raast</span>
                <span className="font-medium">Coming Soon</span>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 text-sm font-medium border border-zinc-300 rounded-lg text-zinc-700 hover:bg-zinc-100"
                >
                  ← Back to Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-6 py-3 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
                >
                  Review Order
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                Review & Place Order
              </h2>

              <div className="p-4 bg-[#FAF9F7] border border-zinc-200 rounded-xl space-y-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#111111]">Shipping To</span>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs underline text-zinc-600 hover:text-[#111111]"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-zinc-800">{fullName} · {phone}</p>
                <p className="text-zinc-600">
                  {street}, {city}, {province} {postalCode}
                </p>
                {instructions && <p className="text-xs text-zinc-500">Note: {instructions}</p>}
              </div>

              <div className="p-4 bg-[#FAF9F7] border border-zinc-200 rounded-xl flex items-center justify-between text-sm">
                <div>
                  <span className="font-semibold text-[#111111]">Payment</span>
                  <p className="text-zinc-600 text-xs mt-0.5">Cash on Delivery (COD)</p>
                </div>
                <ShieldCheck className="w-5 h-5 text-[#065F46]" aria-hidden="true" />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2.5 text-sm font-medium border border-zinc-300 rounded-lg text-zinc-700 hover:bg-zinc-100"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={submitting || needsEmailVerification}
                  onClick={() => void handlePlaceOrder()}
                  className="px-7 py-3.5 text-sm font-semibold bg-[#065F46] text-white rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                >
                  {submitting
                    ? 'Confirming Stock & Placing Order...'
                    : `Place COD Order (${formatPkr(cartTotalPkr, settings.currency)})`}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Order Summary Sidebar */}
        <aside className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-semibold text-[#111111]">
            Order Summary ({cartItems.length})
          </h2>
          <ul className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {cartItems.map((item) => (
              <li
                key={`${item.productId}_${item.size}_${item.color}`}
                className="flex items-center gap-3 text-xs"
              >
                <ResilientImage
                  src={item.image}
                  alt={item.productName}
                  className="w-14 h-14 rounded object-cover bg-[#F2F0EC] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[#111111] truncate">{item.productName}</p>
                  <p className="text-zinc-500">
                    {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-[#111111]">
                  {formatPkr(item.unitPricePkr * item.quantity, settings.currency)}
                </span>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-zinc-200 space-y-2 text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatPkr(cartSubtotalPkr, settings.currency)}</span>
            </div>
            {cartDiscountPkr > 0 && (
              <div className="flex justify-between text-[#065F46]">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span className="tabular-nums">-{formatPkr(cartDiscountPkr, settings.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-zinc-600">
              <span>Shipping (COD)</span>
              <span className="tabular-nums">
                {cartShippingPkr === 0 ? 'Free' : formatPkr(cartShippingPkr, settings.currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-zinc-200 flex justify-between text-base font-bold text-[#111111]">
              <span>Payable on Delivery</span>
              <span className="tabular-nums">{formatPkr(cartTotalPkr, settings.currency)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export const OrderConfirmationPage: React.FC<{ orderId: string }> = ({ orderId }) => {
  const { myOrders, settings, navigate } = useStore();
  const order: Order | undefined = useMemo(
    () => myOrders.find((o) => o.id === orderId || o.orderNumber === orderId),
    [myOrders, orderId]
  );

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <CheckCircle2 className="w-10 h-10 text-[#065F46] mx-auto" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-[#111111]">Order Confirmed</h1>
        <p className="text-sm text-zinc-600">
          Your order has been placed. Open your Customer Dashboard to view full tracking details.
        </p>
        <button
          type="button"
          onClick={() => navigate('/account')}
          className="px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg"
        >
          View My Orders
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-[#065F46] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#065F46]">
                Order Confirmed
              </p>
              <h1 className="font-display text-2xl font-bold text-[#111111] font-mono">
                {order.orderNumber}
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                Placed on {formatDateTime(order.createdAt)} · Status: {order.status}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-zinc-300 rounded-lg hover:bg-zinc-100 self-start"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print Receipt</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Delivery Address
            </p>
            <p className="font-medium text-[#111111]">{order.customerName}</p>
            <p className="text-zinc-600">{order.customerPhone}</p>
            <p className="text-zinc-600">
              {order.shippingAddress.street}, {order.shippingAddress.city},{' '}
              {order.shippingAddress.province}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Payment Summary
            </p>
            <p className="text-zinc-700">Method: Cash on Delivery (COD)</p>
            <p className="text-zinc-700">Payment Status: {order.paymentStatus}</p>
            <p className="font-bold text-[#111111] mt-1 tabular-nums">
              Total Payable: {formatPkr(order.totalPkr, settings.currency)}
            </p>
          </div>
        </div>

        <div className="border-t border-zinc-200 pt-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Items</p>
          {order.items.map((item, idx) => (
            <div key={`${item.productId}_${idx}`} className="flex items-center justify-between text-sm">
              <div>
                <p className="font-medium text-[#111111]">{item.productName}</p>
                <p className="text-xs text-zinc-500">
                  Size {item.size} · {item.color} · Qty {item.quantity}
                </p>
              </div>
              <span className="font-semibold tabular-nums">
                {formatPkr(item.lineTotalPkr, settings.currency)}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-zinc-200 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg"
          >
            Track Order in Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-5 py-2.5 text-sm font-semibold border border-zinc-300 text-[#111111] rounded-lg"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </div>
  );
};
