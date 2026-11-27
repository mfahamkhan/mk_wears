import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  limit,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computeEffectivePrice,
  formatPkr,
  isValidPakistaniPhone,
  toJsDate,
  type BusinessSettings,
  type CartItem,
  type Coupon,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type Product,
  type Promotion,
  type SavedAddress,
} from '../types/ecommerce';
import { dispatchTransactionalEmail, type EmailDispatchResult } from './emailService';

export interface PlaceOrderPayload {
  idempotencyKey: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: SavedAddress;
  deliveryInstructions?: string;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  items: CartItem[];
  promotions: Promotion[];
  settings: BusinessSettings;
}

export interface PlaceOrderResult {
  order: Order;
  duplicate: boolean;
  emailResult: EmailDispatchResult;
}

export async function placeOrderAtomically(
  payload: PlaceOrderPayload
): Promise<PlaceOrderResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to place your order.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before placing an order.');
  }
  if (!payload.items.length) {
    throw new Error('Your shopping bag is empty.');
  }
  if (!isValidPakistaniPhone(payload.customerPhone)) {
    throw new Error('Please enter a valid Pakistani mobile number (e.g., 03XX-XXXXXXX).');
  }

  let couponDocId: string | null = null;
  const cleanCode = (payload.couponCode || '').trim().toUpperCase();
  if (cleanCode) {
    try {
      const couponSnap = await getDocs(
        query(
          collection(db, 'coupons'),
          where('code', '==', cleanCode),
          where('active', '==', true),
          limit(1)
        )
      );
      if (!couponSnap.empty) {
        couponDocId = couponSnap.docs[0].id;
      } else {
        throw new Error(`Coupon code "${cleanCode}" is invalid or inactive.`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('Coupon code')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.LIST, 'coupons');
    }
  }

  const newOrderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const orderNumber = `MKW-${new Date().getFullYear()}-${String(
    Math.floor(10000 + Math.random() * 90000)
  )}`;

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const idemRef = doc(db, 'orderIdempotency', payload.idempotencyKey);
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists()) {
        const existingOrderId = idemSnap.data().orderId as string;
        const existingOrderSnap = await tx.get(doc(db, 'orders', existingOrderId));
        if (existingOrderSnap.exists()) {
          return {
            duplicate: true,
            order: existingOrderSnap.data() as Order,
          };
        }
      }

      const settingsSnap = await tx.get(doc(db, 'businessSettings', 'default'));
      const liveSettings = settingsSnap.exists()
        ? (settingsSnap.data() as BusinessSettings)
        : payload.settings;

      const defaultShippingFeePkr = Number(liveSettings.defaultShippingFeePkr ?? 250);
      const freeShippingThresholdPkr = Number(liveSettings.freeShippingThresholdPkr ?? 5000);

      const productSnaps = await Promise.all(
        payload.items.map((item) => tx.get(doc(db, 'products', item.productId)))
      );

      let couponSnap = null;
      if (couponDocId) {
        couponSnap = await tx.get(doc(db, 'coupons', couponDocId));
      }

      let subtotalPkr = 0;
      const verifiedItems: OrderItem[] = [];
      const productUpdates: Array<{
        productId: string;
        variations: Product['variations'];
        totalStock: number;
        availabilityStatus: Product['availabilityStatus'];
        soldCount: number;
      }> = [];

      const workingProducts = new Map<string, Product>();
      productSnaps.forEach((snap, index) => {
        const item = payload.items[index];
        if (!snap.exists()) {
          throw new Error(
            `"${item.productName}" is not yet saved in the live database. Please ask an administrator to seed the catalog.`
          );
        }
        if (!workingProducts.has(snap.id)) {
          workingProducts.set(snap.id, snap.data() as Product);
        }
      });

      for (const item of payload.items) {
        const qty = Math.floor(Number(item.quantity));
        if (qty <= 0) {
          throw new Error(`Invalid quantity for ${item.productName}.`);
        }

        const prod = workingProducts.get(item.productId)!;
        if (!prod.active) {
          throw new Error(`${prod.name} is currently unavailable.`);
        }

        const variations = [...(prod.variations || [])];
        const varIdx = variations.findIndex(
          (v) => v.size === item.size && v.color === item.color
        );
        if (varIdx === -1) {
          throw new Error(
            `Variation ${item.size} / ${item.color} for ${prod.name} is no longer available.`
          );
        }

        const targetVar = variations[varIdx];
        if (targetVar.stock < qty) {
          throw new Error(
            `Only ${targetVar.stock} unit(s) left for ${prod.name} (${item.size} · ${item.color}).`
          );
        }

        const pricing = computeEffectivePrice(
          prod,
          payload.promotions,
          targetVar.priceOverridePkr
        );
        const lineTotalPkr = pricing.finalPricePkr * qty;
        subtotalPkr += lineTotalPkr;

        variations[varIdx] = {
          ...targetVar,
          stock: targetVar.stock - qty,
        };
        const newTotalStock = variations.reduce((sum, v) => sum + Number(v.stock || 0), 0);
        const threshold = Number(prod.lowStockThreshold ?? 5);
        const availabilityStatus: Product['availabilityStatus'] =
          newTotalStock <= 0
            ? 'Out of Stock'
            : newTotalStock <= threshold
            ? 'Low Stock'
            : 'In Stock';

        const updatedProd: Product = {
          ...prod,
          variations,
          totalStock: newTotalStock,
          availabilityStatus,
          soldCount: Number(prod.soldCount || 0) + qty,
        };
        workingProducts.set(prod.id, updatedProd);

        verifiedItems.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          image: prod.images?.[0] || item.image || '',
          size: item.size,
          color: item.color,
          quantity: qty,
          unitPricePkr: pricing.finalPricePkr,
          lineTotalPkr,
        });
      }

      for (const [productId, updatedProd] of workingProducts.entries()) {
        productUpdates.push({
          productId,
          variations: updatedProd.variations,
          totalStock: updatedProd.totalStock,
          availabilityStatus: updatedProd.availabilityStatus,
          soldCount: Number(updatedProd.soldCount || 0),
        });
      }

      let discountPkr = 0;
      let appliedCouponCode = '';
      if (couponSnap && couponSnap.exists()) {
        const coupon = couponSnap.data() as Coupon;
        const nowMs = Date.now();
        const startsMs = toJsDate(coupon.startsAt)?.getTime() ?? 0;
        const endsMs = toJsDate(coupon.endsAt)?.getTime() ?? Infinity;

        if (!coupon.active || nowMs < startsMs || nowMs > endsMs) {
          throw new Error(`Coupon "${coupon.code}" has expired.`);
        }
        if (coupon.usedCount >= coupon.usageLimit) {
          throw new Error(`Coupon "${coupon.code}" has reached its usage limit.`);
        }
        if (subtotalPkr < coupon.minOrderPkr) {
          throw new Error(
            `Coupon "${coupon.code}" requires a minimum order of ${formatPkr(coupon.minOrderPkr)}.`
          );
        }

        if (coupon.discountType === 'percent') {
          discountPkr = Math.round((subtotalPkr * coupon.discountValue) / 100);
          if (coupon.maxDiscountPkr && coupon.maxDiscountPkr > 0) {
            discountPkr = Math.min(discountPkr, coupon.maxDiscountPkr);
          }
        } else {
          discountPkr = Math.min(subtotalPkr, coupon.discountValue);
        }
        appliedCouponCode = coupon.code;

        tx.update(couponSnap.ref, {
          usedCount: coupon.usedCount + 1,
          updatedAt: serverTimestamp(),
        });
      }

      const discountedSubtotal = Math.max(0, subtotalPkr - discountPkr);
      const shippingFeePkr =
        discountedSubtotal >= freeShippingThresholdPkr ? 0 : defaultShippingFeePkr;
      const totalPkr = discountedSubtotal + shippingFeePkr;

      const orderData: Order = {
        id: newOrderId,
        orderNumber,
        idempotencyKey: payload.idempotencyKey,
        userId: user.uid,
        customerName: payload.customerName.trim(),
        customerEmail: payload.customerEmail.trim().toLowerCase(),
        customerPhone: payload.customerPhone.trim(),
        shippingAddress: {
          fullName: payload.customerName.trim(),
          phone: payload.customerPhone.trim(),
          street: payload.shippingAddress.street.trim(),
          city: payload.shippingAddress.city.trim(),
          province: payload.shippingAddress.province,
          postalCode: (payload.shippingAddress.postalCode || '').trim(),
        },
        items: verifiedItems,
        subtotalPkr,
        discountPkr,
        couponCode: appliedCouponCode,
        shippingFeePkr,
        totalPkr,
        paymentMethod: payload.paymentMethod,
        paymentStatus: 'pending',
        status: 'Pending',
        statusHistory: [
          {
            status: 'Pending',
            note: 'Order placed with Cash on Delivery.',
            timestamp: new Date().toISOString(),
          },
        ],
        deliveryInstructions: (payload.deliveryInstructions || '').trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      for (const upd of productUpdates) {
        tx.update(doc(db, 'products', upd.productId), {
          variations: upd.variations,
          totalStock: upd.totalStock,
          availabilityStatus: upd.availabilityStatus,
          soldCount: upd.soldCount,
          lastOrderId: newOrderId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'orders', newOrderId), orderData);
      tx.set(idemRef, {
        key: payload.idempotencyKey,
        userId: user.uid,
        orderId: newOrderId,
        createdAt: serverTimestamp(),
      });

      tx.set(
        doc(db, 'carts', user.uid),
        {
          userId: user.uid,
          customerEmail: payload.customerEmail.trim().toLowerCase(),
          customerName: payload.customerName.trim(),
          items: [],
          subtotalPkr: 0,
          couponCode: '',
          status: 'converted',
          lastActivityAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const custNotifId = `notif_c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      tx.set(doc(db, 'notifications', custNotifId), {
        id: custNotifId,
        recipientType: 'customer',
        recipientId: user.uid,
        type: 'order_placed',
        title: `Order ${orderNumber} Placed`,
        message: `Your Cash on Delivery order (${formatPkr(totalPkr)}) is awaiting confirmation.`,
        link: `/order-confirmation/${newOrderId}`,
        read: false,
        createdAt: serverTimestamp(),
      });

      const adminNotifId = `notif_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      tx.set(doc(db, 'notifications', adminNotifId), {
        id: adminNotifId,
        recipientType: 'admin',
        recipientId: 'admin',
        type: 'new_order',
        title: `New Order ${orderNumber}`,
        message: `${payload.customerName} placed a COD order for ${formatPkr(totalPkr)}.`,
        link: '/admin/orders',
        read: false,
        createdAt: serverTimestamp(),
      });

      return { duplicate: false, order: orderData };
    });

    let emailResult: EmailDispatchResult = { sent: false, configured: false };
    if (!txResult.duplicate) {
      emailResult = await dispatchTransactionalEmail({
        to: txResult.order.customerEmail,
        subject: `Order Confirmed — ${txResult.order.orderNumber} | ${payload.settings.brandName}`,
        eventType: 'order_confirmation',
        headline: `Thank you for your order, ${txResult.order.customerName}`,
        brandName: payload.settings.brandName,
        bodyLines: [
          `Order Number: ${txResult.order.orderNumber}`,
          `Payment Method: Cash on Delivery (COD)`,
          `Total Payable on Delivery: ${formatPkr(txResult.order.totalPkr)}`,
          `Delivery Address: ${txResult.order.shippingAddress.street}, ${txResult.order.shippingAddress.city}, ${txResult.order.shippingAddress.province}`,
          `We will notify you once your parcel is confirmed and dispatched.`,
        ],
      });
    }

    return {
      order: txResult.order,
      duplicate: txResult.duplicate,
      emailResult,
    };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, 'orders');
  }
}

export async function cancelCustomerOrder(order: Order): Promise<void> {
  try {
    const history = [
      ...(order.statusHistory || []),
      {
        status: 'Cancelled' as OrderStatus,
        note: 'Cancelled by customer.',
        timestamp: new Date().toISOString(),
      },
    ];
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'Cancelled',
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function updateAdminOrderStatus(params: {
  order: Order;
  newStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  note?: string;
  brandName: string;
}): Promise<EmailDispatchResult> {
  const { order, newStatus, paymentStatus, note, brandName } = params;
  try {
    const history = [
      ...(order.statusHistory || []),
      {
        status: newStatus,
        note: note || `Order status updated to ${newStatus}.`,
        timestamp: new Date().toISOString(),
      },
    ];

    await updateDoc(doc(db, 'orders', order.id), {
      status: newStatus,
      paymentStatus,
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });

    const notifId = `notif_status_${Date.now()}`;
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientType: 'customer',
        recipientId: order.userId,
        type: 'order_status',
        title: `Order ${order.orderNumber} is ${newStatus}`,
        message: note || `Your order status was updated to ${newStatus}.`,
        link: '/account',
        read: false,
        createdAt: serverTimestamp(),
      });
    });

    return dispatchTransactionalEmail({
      to: order.customerEmail,
      subject: `Order ${order.orderNumber} Update: ${newStatus} | ${brandName}`,
      eventType: 'order_status_update',
      headline: `Your order ${order.orderNumber} is now ${newStatus}`,
      brandName,
      bodyLines: [
        `Hi ${order.customerName},`,
        note || `Your order status has been updated to ${newStatus}.`,
        `Order Total: ${formatPkr(order.totalPkr)} (${order.paymentMethod})`,
      ],
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}
