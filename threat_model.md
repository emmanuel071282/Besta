# Threat Model

## Project Overview

BESTA is a monolithic React + Express e-commerce application with a PostgreSQL database, session-based authentication, customer checkout, admin operations, and third-party integrations for SMS/WhatsApp (Twilio), payments (Razorpay), shipping (Shiprocket), and OpenAI-powered catalog/stylist features. Production-relevant risk is concentrated in the single server process under `server/`, because it owns authentication, order creation, payment verification, admin APIs, and webhook handling.

This scan treats development-only conveniences as out of scope unless they are reachable in production code paths. Replit-managed TLS is assumed. The current deployment metadata indicates a public autoscale deployment, but the primary URL was not serving the app during this scan (`hasSuccessfulBuild: false`), so findings are based on production-reachable code paths rather than a live instance.

## Assets

- **User accounts and sessions** — session cookies, mobile numbers, hashed PINs, OTPs, and account profile data. Compromise enables account takeover and access to orders and addresses.
- **Order and fulfillment data** — order contents, totals, shipping addresses, shipment IDs, AWBs, status history, and invoices. Tampering can create financial loss, fulfillment errors, or customer fraud.
- **Admin capabilities** — product/catalog management, customer analytics, inventory, sales metrics, support workflows, and shipping controls. Abuse of admin-only actions would materially impact the business.
- **Payment state and integrity** — Razorpay order IDs, payment IDs, signature verification, and the invariant that a paid order reflects the real catalog price. This is core revenue-protection data.
- **Third-party credentials and spend** — Twilio, Shiprocket, OpenAI, database credentials, and session secrets. Abuse can leak data, send unauthorized messages, or incur platform costs.
- **Customer communications and PII** — mobile numbers, emails, shipping details, support requests, stylist conversations, and invoice delivery data.

## Trust Boundaries

- **Browser/mobile app → Express API** — all client input is untrusted, including cart contents, prices, totals, shipping details, OTP inputs, and any identifiers passed back after payment.
- **Express API → PostgreSQL** — the server is the authority for users, products, orders, inventory, sessions, OTPs, and admin data.
- **Authenticated user → admin user** — admin routes under `/api/admin/*` must remain isolated from normal customer sessions.
- **Express API → third-party services** — Razorpay, Twilio/WhatsApp, Shiprocket, and OpenAI all receive or return security-sensitive data that must be authenticated and validated.
- **Third-party service → webhook endpoints** — webhook requests are untrusted until their origin and integrity are verified.
- **Public routes → privileged side effects** — any public endpoint that can create orders, send messages, consume AI credits, or change order state must defend against spoofing and abuse.

## Scan Anchors

- **Primary production entry points:** `server/index.ts`, `server/routes.ts`
- **High-risk code areas:** auth/session flows, payment verification, order creation, admin routes, webhook handlers, Twilio/OpenAI integration helpers
- **Public surfaces:** `/api/auth/*`, product APIs, support request, pincode/shipping config, public webhooks
- **Authenticated surfaces:** `/api/orders*`, wishlist, reviews, payment routes
- **Admin surfaces:** `/api/admin/*`, especially catalog, inventory, customer, order, and image-generation endpoints
- **Usually lower-priority/dev-only:** Vite/dev server paths and mock/demo behavior, unless the behavior is invoked by production routes without an environment gate

## Threat Categories

### Spoofing

This project accepts inbound requests that can impersonate users or external services: session-backed customer APIs, OTP-based login, and public webhooks from Shiprocket and Twilio. The system must ensure session secrets are strong and deployment-specific, OTP delivery never degrades into a self-service bypass in production, and webhook endpoints verify provider authenticity before trusting sender identity or acting on the request.

### Tampering

The client controls cart contents, quantities, selected products, shipping fields, and payment callback parameters. The server must treat catalog pricing, order totals, discount logic, fulfillment state, and inventory deductions as server-authoritative values derived from the database or trusted provider APIs. Customer input must never be the source of truth for what an order costs or whether it has been paid.

### Information Disclosure

The application handles shipping addresses, mobile numbers, emails, OTPs, stylist conversations, support requests, and admin customer analytics. API responses, logs, and webhook processing must avoid exposing OTPs, secrets, or unnecessary PII. Public routes must not disclose cross-user order or customer data, and server-side fetch/file helpers must not expose local files or internal resources.

### Denial of Service

Several public or lightly authenticated paths can trigger expensive work: OTP issuance, OpenAI-backed features, image generation, and inbound webhook processing. The service must bound request rates and payload sizes, and public endpoints must not allow attackers to drive unbounded third-party spend or database growth.

### Elevation of Privilege

The server contains a strong admin/customer trust boundary and several sensitive back-office operations. All admin APIs must enforce authorization server-side, and public/authenticated routes must not allow attackers to alter order status, shipment state, catalog data, or messaging behavior through spoofed callbacks, path traversal, or weak secrets.