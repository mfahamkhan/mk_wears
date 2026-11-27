import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';

initializeApp();
const db = getFirestore();
const emailApiKeySecret = defineSecret('EMAIL_API_KEY');

interface OrderItemInput {
  productId: string;
  size: string;
  color: string;
  quantity: number;
}

interface PlaceOrderInput {
  idempotencyKey: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    street: string;
    city: string;
    province: string;
    postalCode?: string;
  };
  deliveryInstructions?: string;
  couponCode?: string;
  items: OrderItemInput[];
}

async function sendEmailWithResend(params: {
  apiKey: string | undefined;
  to: string;
  subject: string;
  html: string;
}) {
  if (!params.apiKey) {
    console.info('[Functions Email Hook - Pending EMAIL_API_KEY]', {
      to: params.to,
      subject: params.subject,
    });
    return { sent: false, reason: 'EMAIL_API_KEY_NOT_CONFIGURED' };
  }

  const fromAddress = process.env.EMAIL_FROM || 'MK wears <onboarding@resend.dev>';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn('[Functions Email Hook - Non-Blocking Provider Notice]', errText);
      return { sent: false, reason: errText };
    }
    return { sent: true };
  } catch (err) {
    console.warn('[Functions Email Hook - Network Deferred]', err);
    return { sent: false, reason: 'EMAIL_PROVIDER_UNREACHABLE' };
  }
}

export const placeOrder = onCall(
  { secrets: [emailApiKeySecret] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Please sign in to place an order.');
    }
    if (!request.auth.token.email_verified) {
      throw new HttpsError('failed-precondition', 'Please verify your email address before placing an order.');
    }

    const uid = request.auth.uid;
    const input = request.data as PlaceOrderInput;
    if (!input?.idempotencyKey || !Array.isArray(input.items) || input.items.length === 0) {
      throw new HttpsError('invalid-argument', 'Invalid order payload.');
    }

    const phoneRegex = /^(\+92|0)?3\d{2}-?\d{7}$/;
    if (!phoneRegex.test(input.customerPhone.replace(/\s+/g, ''))) {
      throw new HttpsError('invalid-argument', 'Enter a valid Pakistani mobile number (e.g., 03XX-XXXXXXX).');
    }

    const result = await db.runTransaction(async (tx) => {
      const idemRef = db.collection('orderIdempotency').doc(input.idempotencyKey);
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        const existingOrderId = idemSnap.data()?.orderId as string;
        const existingOrderSnap = await tx.get(db.collection('orders').doc(existingOrderId));
        if (existingOrderSnap.exists) {
          return { duplicate: true, order: existingOrderSnap.data() };
        }
      }

      const settingsSnap = await tx.get(db.collection('businessSettings').doc('default'));
      const settings = settingsSnap.exists ? settingsSnap.data()! : {};
      const defaultShippingFeePkr = Number(settings.defaultShippingFeePkr ?? 250);
      const freeShippingThresholdPkr = Number(settings.freeShippingThresholdPkr ?? 5000);

      let subtotalPkr = 0;
      const verifiedItems: Array<Record<string, unknown>> = [];

      for (const reqItem of input.items) {
        const qty = Math.floor(Number(reqItem.quantity));
        if (qty <= 0) {
          throw new HttpsError('invalid-argument', 'Quantity must be positive.');
        }

        const prodRef = db.collection('products').doc(reqItem.productId);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists) {
          throw new HttpsError('not-found', `Product ${reqItem.productId} not found.`);
        }

        const prod = prodSnap.data()!;
        if (!prod.active) {
          throw new HttpsError('failed-precondition', `${prod.name} is currently unavailable.`);
        }

        const variations = Array.isArray(prod.variations) ? [...prod.variations] : [];
        const varIdx = variations.findIndex(
          (v) => v.size === reqItem.size && v.color === reqItem.color
        );
        if (varIdx === -1) {
          throw new HttpsError('failed-precondition', `Selected variation (${reqItem.size} / ${reqItem.color}) is unavailable.`);
        }

        const variation = variations[varIdx];
        if (Number(variation.stock) < qty) {
          throw new HttpsError('failed-precondition', `Insufficient stock for ${prod.name} (${reqItem.size} / ${reqItem.color}).`);
        }

        const unitPricePkr = Number(variation.priceOverridePkr || prod.salePricePkr);
        const lineTotalPkr = unitPricePkr * qty;
        subtotalPkr += lineTotalPkr;

        variations[varIdx] = { ...variation, stock: Number(variation.stock) - qty };
        const newTotalStock = variations.reduce((acc, v) => acc + Number(v.stock || 0), 0);
        const threshold = Number(prod.lowStockThreshold ?? 5);
        const availabilityStatus =
          newTotalStock <= 0 ? 'Out of Stock' : newTotalStock <= threshold ? 'Low Stock' : 'In Stock';

        verifiedItems.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          image: Array.isArray(prod.images) && prod.images[0] ? prod.images[0] : '',
          size: reqItem.size,
          color: reqItem.color,
          quantity: qty,
          unitPricePkr,
          lineTotalPkr,
        });

        tx.update(prodRef, {
          variations,
          totalStock: newTotalStock,
          availabilityStatus,
          soldCount: Number(prod.soldCount || 0) + qty,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      let discountPkr = 0;
      let appliedCouponCode = '';
      if (input.couponCode && input.couponCode.trim()) {
        const cleanCode = input.couponCode.trim().toUpperCase();
        const couponQuery = await db
          .collection('coupons')
          .where('code', '==', cleanCode)
          .where('active', '==', true)
          .limit(1)
          .get();

        if (!couponQuery.empty) {
          const couponDoc = couponQuery.docs[0];
          const coupon = couponDoc.data();
          const nowMs = Date.now();
          const startsOk = !coupon.startsAt || coupon.startsAt.toMillis() <= nowMs;
          const endsOk = !coupon.endsAt || coupon.endsAt.toMillis() >= nowMs;
          if (
            startsOk &&
            endsOk &&
            subtotalPkr >= Number(coupon.minOrderPkr || 0) &&
            Number(coupon.usedCount || 0) < Number(coupon.usageLimit || 0)
          ) {
            if (coupon.discountType === 'percent') {
              discountPkr = Math.round((subtotalPkr * Number(coupon.discountValue)) / 100);
              if (coupon.maxDiscountPkr) {
                discountPkr = Math.min(discountPkr, Number(coupon.maxDiscountPkr));
              }
            } else {
              discountPkr = Math.min(subtotalPkr, Number(coupon.discountValue));
            }
            appliedCouponCode = cleanCode;
            tx.update(couponDoc.ref, {
              usedCount: Number(coupon.usedCount || 0) + 1,
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        }
      }

      const discountedSubtotal = Math.max(0, subtotalPkr - discountPkr);
      const shippingFeePkr =
        discountedSubtotal >= freeShippingThresholdPkr ? 0 : defaultShippingFeePkr;
      const totalPkr = discountedSubtotal + shippingFeePkr;

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const orderNumber = `MKW-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;

      const orderDoc = {
        id: orderId,
        orderNumber,
        idempotencyKey: input.idempotencyKey,
        userId: uid,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail.trim().toLowerCase(),
        customerPhone: input.customerPhone.trim(),
        shippingAddress: input.shippingAddress,
        items: verifiedItems,
        subtotalPkr,
        discountPkr,
        couponCode: appliedCouponCode,
        shippingFeePkr,
        totalPkr,
        paymentMethod: 'COD',
        paymentStatus: 'pending',
        status: 'Pending',
        statusHistory: [
          {
            status: 'Pending',
            note: 'Order placed with Cash on Delivery.',
            timestamp: new Date().toISOString(),
          },
        ],
        deliveryInstructions: (input.deliveryInstructions || '').trim(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      tx.set(db.collection('orders').doc(orderId), orderDoc);
      tx.set(idemRef, {
        key: input.idempotencyKey,
        userId: uid,
        orderId,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        db.collection('carts').doc(uid),
        {
          userId: uid,
          items: [],
          subtotalPkr: 0,
          couponCode: '',
          status: 'converted',
          lastActivityAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      const notifCustomerId = `notif_c_${Date.now()}`;
      tx.set(db.collection('notifications').doc(notifCustomerId), {
        id: notifCustomerId,
        recipientType: 'customer',
        recipientId: uid,
        type: 'order_placed',
        title: `Order ${orderNumber} Confirmed`,
        message: `Your Cash on Delivery order of PKR ${totalPkr.toLocaleString()} has been received.`,
        link: `/account/orders/${orderId}`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });

      const notifAdminId = `notif_a_${Date.now()}`;
      tx.set(db.collection('notifications').doc(notifAdminId), {
        id: notifAdminId,
        recipientType: 'admin',
        recipientId: 'admin',
        type: 'new_order',
        title: `New Order ${orderNumber}`,
        message: `${input.customerName} placed a COD order worth PKR ${totalPkr.toLocaleString()}.`,
        link: '/admin/orders',
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });

      return { duplicate: false, order: orderDoc };
    });

    if (!result.duplicate && result.order) {
      await sendEmailWithResend({
        apiKey: emailApiKeySecret.value(),
        to: input.customerEmail,
        subject: `Order Confirmed — ${result.order.orderNumber} | MK wears`,
        html: `<h2>Thank you for shopping with MK wears</h2><p>Your order <strong>${result.order.orderNumber}</strong> for <strong>PKR ${Number(result.order.totalPkr).toLocaleString()}</strong> (Cash on Delivery) is now pending confirmation.</p>`,
      });
    }

    return result;
  }
);

export const onOrderUpdated = onDocumentUpdated(
  { document: 'orders/{orderId}', secrets: [emailApiKeySecret] },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after || before.status === after.status) return;

    const notifId = `notif_ord_${Date.now()}`;
    await db.collection('notifications').doc(notifId).set({
      id: notifId,
      recipientType: 'customer',
      recipientId: after.userId,
      type: 'order_status',
      title: `Order ${after.orderNumber} is ${after.status}`,
      message: `Your order status was updated to ${after.status}.`,
      link: `/account/orders/${after.id}`,
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });

    await sendEmailWithResend({
      apiKey: emailApiKeySecret.value(),
      to: after.customerEmail,
      subject: `Order ${after.orderNumber} Update: ${after.status} | MK wears`,
      html: `<p>Hi ${after.customerName},</p><p>Your order <strong>${after.orderNumber}</strong> is now <strong>${after.status}</strong>.</p>`,
    });
  }
);

export const onRefundUpdated = onDocumentUpdated(
  { document: 'refundRequests/{refundId}', secrets: [emailApiKeySecret] },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after || before.status === after.status) return;

    const notifId = `notif_ref_${Date.now()}`;
    await db.collection('notifications').doc(notifId).set({
      id: notifId,
      recipientType: 'customer',
      recipientId: after.userId,
      type: 'refund_status',
      title: `Return Update: ${after.status}`,
      message: `Your return request for ${after.orderNumber} is now ${after.status}.`,
      link: '/account/refunds',
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });

    if (after.customerEmail) {
      await sendEmailWithResend({
        apiKey: emailApiKeySecret.value(),
        to: after.customerEmail,
        subject: `Return Request ${after.status} — ${after.orderNumber} | MK wears`,
        html: `<p>Your return request for order <strong>${after.orderNumber}</strong> has been updated to <strong>${after.status}</strong>.</p>`,
      });
    }
  }
);

export const processAbandonedCartReminders = onSchedule(
  { schedule: 'every 60 minutes', secrets: [emailApiKeySecret] },
  async () => {
    const settingsSnap = await db.collection('businessSettings').doc('default').get();
    const mins = Number(settingsSnap.data()?.abandonedCartMinutes ?? 45);
    const cutoff = Timestamp.fromMillis(Date.now() - mins * 60 * 1000);

    const activeCarts = await db
      .collection('carts')
      .where('status', '==', 'active')
      .where('lastActivityAt', '<=', cutoff)
      .limit(50)
      .get();

    for (const cartDoc of activeCarts.docs) {
      const cart = cartDoc.data();
      if (!Array.isArray(cart.items) || cart.items.length === 0) continue;

      await cartDoc.ref.update({
        status: 'abandoned',
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (cart.marketingOptIn === true && cart.customerEmail && !cart.recoveryEmailSentAt) {
        const res = await sendEmailWithResend({
          apiKey: emailApiKeySecret.value(),
          to: cart.customerEmail,
          subject: 'Items left in your MK wears bag',
          html: `<p>Hi ${cart.customerName || 'there'}, you still have items waiting in your bag worth PKR ${Number(cart.subtotalPkr).toLocaleString()}.</p>`,
        });
        if (res.sent) {
          await cartDoc.ref.update({ recoveryEmailSentAt: FieldValue.serverTimestamp() });
        }
      }
    }
  }
);
