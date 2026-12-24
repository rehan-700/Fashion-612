# Fashion 612 — Firestore Security Specification

## Data Invariants
1. **Strict Brand & Margin Isolation**: Public `products` documents contain zero cost price, margin, or supplier information. Partner-only financials live in `productCosts` and `orderFinancials`, readable and writable strictly by verified admins (`isAdmin()`).
2. **PII Isolation**: Customer `users` profiles and `orders` (containing name, email, phone, delivery address, and PIN) are readable strictly by the owning verified user (`resource.data.userId == request.auth.uid`) or verified partner admins (`isAdmin()`).
3. **Role Protection**: No user can self-assign admin status in `admins/{uid}` unless they are the bootstrapped primary partner (`khanrehanmd.123@gmail.com` with `email_verified == true`), already an `isAdmin()`, or hold a matching verified `partnerInvites/{inviteId}` document created by an existing admin.
4. **Order Integrity & Terminal Locking**: Customers can create orders strictly with `status == 'placed'` and `request.time` timestamps. Customers may cancel only their own `'placed'` order. Once `'delivered'` or `'cancelled'`, only `isAdmin()` can modify the record.
5. **Query Safety**: Every `allow list` rule enforces ownership or admin privilege on the server; client queries cannot scrape other customers' data.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Order**: Authenticated user A submits an order with `userId: "userB"`.
2. **Status Shortcutting on Order Create**: Authenticated user creates an order with `status: "delivered"` or `total: 0` with negative discount.
3. **Shadow Field Injection on Product**: Authenticated non-admin attempts to add `costPrice: 100` or `isFeaturedHack: true` to `/products/p1`.
4. **Public Read of Cost Margin**: Unauthenticated or non-admin user attempts `get` or `list` on `/productCosts/p1` or `/orderFinancials/o1`.
5. **Email Spoofing on Admin Access**: Request carries `token.email: "khanrehanmd.123@gmail.com"` with `email_verified: false`.
6. **Privilege Escalation via Admins**: Non-invited customer tries to `setDoc` `/admins/{theirUid}` directly.
7. **PII Scraping on Users List**: Customer A attempts `list` on `/users` or `get` on `/users/userB`.
8. **PII Scraping on Orders List**: Customer A attempts `list` on `/orders` without `where('userId', '==', auth.uid)`.
9. **Terminal State Mutation**: Customer attempts to change a `'delivered'` or `'shipped'` order back to `'cancelled'`.
10. **Path ID Poisoning**: Attacker attempts `create` on `/products/` with a 1500-character or special-character document ID.
11. **Timestamp Forgery**: Customer creates a review or order with backdated `createdAt` not equal to `request.time`.
12. **Coupon Scraping**: Non-admin customer attempts `list` on `/coupons` to harvest all private discount codes.
