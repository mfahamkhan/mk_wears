import React, { useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatPkr } from '../../types/ecommerce';
import { ResilientImage } from '../ui/ResilientImage';

export const CartDrawer: React.FC = () => {
  const {
    cartDrawerOpen,
    closeCartDrawer,
    cartItems,
    updateCartQty,
    removeFromCart,
    appliedCoupon,
    applyCouponCode,
    clearCouponCode,
    cartSubtotalPkr,
    cartDiscountPkr,
    cartShippingPkr,
    cartTotalPkr,
    settings,
    products,
    navigate,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!cartDrawerOpen) return null;

  const remainingForFreeShipping = Math.max(
    0,
    settings.freeShippingThresholdPkr - Math.max(0, cartSubtotalPkr - cartDiscountPkr)
  );
  const progressPct = Math.min(
    100,
    Math.round(
      (Math.max(0, cartSubtotalPkr - cartDiscountPkr) /
        Math.max(1, settings.freeShippingThresholdPkr)) *
        100
    )
  );

  const recommended = products.filter((p) => p.active && p.totalStock > 0).slice(0, 3);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45"
        onClick={closeCartDrawer}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
        className="relative w-full max-w-md bg-white h-full flex flex-col shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#111111]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#111111]">Your Bag</h2>
          </div>
          <button
            type="button"
            onClick={closeCartDrawer}
            aria-label="Close bag"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {cartItems.length > 0 && (
          <div className="px-5 py-3 bg-[#FAF9F7] border-b border-zinc-200 space-y-2">
            <p className="text-xs text-zinc-700">
              {remainingForFreeShipping === 0 ? (
                <span className="font-medium text-[#065F46]">
                  Complimentary nationwide Cash on Delivery unlocked.
                </span>
              ) : (
                <span>
                  Add <strong className="tabular-nums">{formatPkr(remainingForFreeShipping, settings.currency)}</strong> more for free shipping across Pakistan.
                </span>
              )}
            </p>
            <div className="h-1.5 w-full bg-zinc-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#065F46] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {cartItems.length === 0 ? (
            <div className="space-y-6">
              <div className="py-8 text-center space-y-3 border-b border-zinc-100">
                <p className="text-sm font-medium text-zinc-800">Your shopping bag is empty.</p>
                <p className="text-xs text-zinc-500">
                  Explore our newest cotton-linen shirts and heavyweight fleece below.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    closeCartDrawer();
                    navigate('/shop');
                  }}
                  className="inline-flex items-center px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
                >
                  Browse Catalog
                </button>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Popular Picks
                </h3>
                {recommended.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      closeCartDrawer();
                      navigate(`/product/${item.slug}`);
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-left"
                  >
                    <ResilientImage
                      src={item.images[0]}
                      alt={item.name}
                      className="w-14 h-14 rounded object-cover bg-[#F2F0EC] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#111111] truncate">{item.name}</p>
                      <p className="text-xs text-zinc-500 tabular-nums">
                        {formatPkr(item.salePricePkr, settings.currency)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="space-y-4">
              {cartItems.map((item) => (
                <li
                  key={`${item.productId}_${item.size}_${item.color}`}
                  className="flex gap-3 pb-4 border-b border-zinc-100"
                >
                  <ResilientImage
                    src={item.image}
                    alt={item.productName}
                    className="w-20 h-20 rounded-md object-cover bg-[#F2F0EC] shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          closeCartDrawer();
                          navigate(`/product/${item.slug}`);
                        }}
                        className="text-sm font-semibold text-[#111111] text-left hover:underline line-clamp-1"
                      >
                        {item.productName}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.size, item.color)}
                        aria-label={`Remove ${item.productName}`}
                        className="text-zinc-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-xs text-zinc-500">
                      Size {item.size} · {item.color}
                    </p>
                    <div className="pt-1 flex items-center justify-between">
                      <div className="inline-flex items-center border border-zinc-200 rounded-md">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQty(item.productId, item.size, item.color, item.quantity - 1)
                          }
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-100"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-8 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQty(item.productId, item.size, item.color, item.quantity + 1)
                          }
                          disabled={item.quantity >= item.maxStock}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-[#111111]">
                        {formatPkr(item.unitPricePkr * item.quantity, settings.currency)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="p-5 border-t border-zinc-200 bg-[#FAF9F7] space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = applyCouponCode(couponInput);
                setCouponMsg({ ok: res.ok, text: res.message });
              }}
              className="flex gap-2"
            >
              <label htmlFor="cart-coupon-input" className="sr-only">
                Coupon code
              </label>
              <input
                id="cart-coupon-input"
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Promo code (e.g. MKW10)"
                className="flex-1 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-semibold bg-zinc-900 text-white rounded-lg hover:bg-zinc-700"
              >
                Apply
              </button>
            </form>
            {couponMsg && (
              <p className={`text-xs ${couponMsg.ok ? 'text-[#065F46]' : 'text-red-600'}`}>
                {couponMsg.text}
              </p>
            )}
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-[#065F46] bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
                <span>Coupon {appliedCoupon.code} active</span>
                <button
                  type="button"
                  onClick={() => {
                    clearCouponCode();
                    setCouponMsg(null);
                  }}
                  className="underline font-medium"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatPkr(cartSubtotalPkr, settings.currency)}</span>
              </div>
              {cartDiscountPkr > 0 && (
                <div className="flex justify-between text-[#065F46]">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatPkr(cartDiscountPkr, settings.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Shipping (COD)</span>
                <span className="tabular-nums">
                  {cartShippingPkr === 0 ? 'Free' : formatPkr(cartShippingPkr, settings.currency)}
                </span>
              </div>
              <div className="pt-2 border-t border-zinc-200 flex justify-between font-semibold text-[#111111]">
                <span>Estimated Total</span>
                <span className="tabular-nums">{formatPkr(cartTotalPkr, settings.currency)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                closeCartDrawer();
                navigate('/checkout');
              }}
              className="w-full py-3 px-4 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
