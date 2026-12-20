---
name: Payment integrity
description: Invariants the checkout/payment flow must preserve (BESTA e-commerce)
---

# Payment integrity

Order creation flows ONLY through `POST /api/payment/create-order` + `POST /api/payment/verify`
in `server/routes.ts`. There is intentionally NO `POST /api/orders` (it was removed because it
created orders + deducted inventory with no payment proof and trusted client prices).

Invariants any future change must keep:
- **Authoritative pricing:** never trust client-supplied `price`/`totalAmount`. Recompute every
  line and the total from `storage.getProducts()` catalog prices. Reject unknown productIds.
- **Fail closed, no demo mode (owner decision, Dec 2026):** without both Razorpay keys, the
  create-order and verify endpoints return 503 "Online payments are not available right now" before
  auth or any DB work, and the signature check returns false. Never reintroduce fake/demo orders.
- **Amount binding:** in `verify`, always fetch the Razorpay order and reject unless
  `status==='paid'` and `amount === Math.round(total*100)` and `amount_paid >= that`. The total is
  catalog subtotal + server-computed delivery fee. Use the same delivery rules as the delivery slots
  endpoint (free standard delivery at or above freeOver). Never use a fee sent by the client.
- **Replay safety:** check `storage.getOrderByPaymentRef(orderId, paymentId)` before creating,
  and a partial unique index `UQ_orders_razorpay_payment_id` (startup migration) blocks duplicates
  even under races.

**Why:** customers can edit the checkout request; without these, they could underpay or replay a
single payment to mint multiple paid orders and drain inventory.
