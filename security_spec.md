# Security Specification — MK wears

## 1. Data Invariants
1. **Identity Isolation (PII Protection)**: A customer's `users/{userId}`, `carts/{userId}`, `orders/{orderId}`, `refundRequests/{refundId}`, `conversations/{conversationId}`, and `notifications/{notificationId}` documents are strictly readable and listable only by the owning user (`uid == request.auth.uid`) or a verified administrator.
2. **No Self-Assigned Privileges**: A user registering or updating `users/{userId}` can never set `role: "admin"` or modify `orderCount` / `lifetimeSpendPkr` / `status: "suspended"`.
3. **Email Spoofing Guard**: Any admin email allowlist check requires `request.auth.token.email_verified == true` alongside `request.auth.token.email`.
4. **Verified Purchase Reviews**: A customer can submit a review only with `status == "pending"`, `userId == request.auth.uid`, and referencing a valid `orderId` owned by the caller whose status is `"Delivered"`. Customers can never set `status: "approved"`.
5. **Internal Notes Isolation**: Private admin notes reside in `conversations/{id}/internal/{noteId}` and `refundRequests/{id}/internal/{noteId}` and are strictly blocked from customer `get`/`list`/`write`.
6. **Immutable Order Financials & Terminal States**: Customers cannot alter `totalPkr`, `subtotalPkr`, `discountPkr`, `shippingFeePkr`, `paymentStatus`, or `orderNumber` after creation; customer self-cancellation is permitted only from `"Pending"` or `"Confirmed"` to `"Cancelled"`.
7. **Atomic Stock Integrity**: Product stock updates from checkout require `totalStock >= 0` and only mutate stock/sold fields alongside an order write.
8. **Strict Key & Size Limits**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, and `.size()` caps on strings and arrays.

## 2. The "Dirty Dozen" Attack Payloads
1. **Role Escalation on Registration**: `POST users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile Update**: `PATCH users/{uid}` adding `isAdmin: true` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Request with `token.email == "maazkamilsangal@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
4. **Cross-Customer Order Scraping**: `LIST orders` without `userId == auth.uid` filter as non-admin -> `PERMISSION_DENIED`.
5. **Cross-Customer Conversation Snooping**: `GET conversations/{otherConvId}/messages/{msgId}` -> `PERMISSION_DENIED`.
6. **Customer Reading Internal Admin Notes**: `GET conversations/{myConvId}/internal/{noteId}` -> `PERMISSION_DENIED`.
7. **Self-Approving Product Review**: `POST reviews/{id}` with `status: "approved"` -> `PERMISSION_DENIED`.
8. **Fake Verified Review Without Delivered Order**: `POST reviews/{id}` referencing a `"Pending"` order -> `PERMISSION_DENIED`.
9. **Customer Modifying Order Total After Placement**: `PATCH orders/{id}` changing `totalPkr: 1` -> `PERMISSION_DENIED`.
10. **Customer Cancelling Already Shipped Order**: `PATCH orders/{id}` setting `status: "Cancelled"` when `existing.status == "Shipped"` -> `PERMISSION_DENIED`.
11. **ID Poisoning / 1MB String Injection**: `POST inquiries/{1500_char_id}` -> `PERMISSION_DENIED`.
12. **Unauthorized Catalog Tampering**: Non-admin `PATCH products/{id}` modifying `salePricePkr: 10` -> `PERMISSION_DENIED`.
