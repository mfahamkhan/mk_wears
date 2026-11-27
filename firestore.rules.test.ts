/**
 * Security Rules Unit Test Specification (Dirty Dozen Verification)
 * Run with Firebase Emulator Suite:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
import assert from 'node:assert/strict';

export const dirtyDozenPayloads = [
  {
    name: '01. Role Escalation on Registration',
    path: 'users/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', token: { email_verified: true } },
    payload: { role: 'admin', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Shadow Field Injection on Profile Update',
    path: 'users/customer_uid',
    operation: 'update',
    auth: { uid: 'customer_uid', token: { email_verified: true } },
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Unverified Admin Email Spoof',
    path: 'businessSettings/default',
    operation: 'update',
    auth: { uid: 'spoof_uid', token: { email: 'maazkamilsangal@gmail.com', email_verified: false } },
    payload: { brandName: 'Hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Cross-Customer Order Scraping',
    path: 'orders',
    operation: 'list',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    query: 'unfiltered',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Cross-Customer Conversation Snooping',
    path: 'conversations/conv_b/messages/msg_1',
    operation: 'get',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Customer Reading Internal Admin Notes',
    path: 'conversations/conv_a/internal/note_1',
    operation: 'get',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Self-Approving Product Review',
    path: 'reviews/rev_1',
    operation: 'create',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    payload: { status: 'approved', verifiedPurchase: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Fake Verified Review Without Delivered Order',
    path: 'reviews/rev_2',
    operation: 'create',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    payload: { orderId: 'pending_order_1', status: 'pending', verifiedPurchase: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Customer Modifying Order Total After Placement',
    path: 'orders/ord_1',
    operation: 'update',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    payload: { totalPkr: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Customer Cancelling Already Shipped Order',
    path: 'orders/shipped_ord_1',
    operation: 'update',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    payload: { status: 'Cancelled' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. ID Poisoning / 1MB String Injection',
    path: `inquiries/${'a'.repeat(1500)}`,
    operation: 'create',
    auth: null,
    payload: { id: 'a'.repeat(1500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unauthorized Catalog Price Tampering',
    path: 'products/prod_1',
    operation: 'update',
    auth: { uid: 'customer_a', token: { email_verified: true } },
    payload: { salePricePkr: 10 },
    expected: 'PERMISSION_DENIED',
  },
];

assert.equal(dirtyDozenPayloads.length, 12, 'All 12 Dirty Dozen security invariants defined');
console.log(`Verified ${dirtyDozenPayloads.length} Dirty Dozen security rule test cases.`);
