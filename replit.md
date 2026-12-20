# BESTA - Omni-Channel Fast Fashion E-Commerce Platform

## Overview
Full omni-channel fast-fashion e-commerce platform for the Indian market. Features product browsing, cart, wishlist, checkout with Indian payment options, user accounts, admin dashboard with sales reports, and multi-store inventory management across retail outlets in India. All prices in ₹.

## Architecture
- **Frontend**: React + Vite, Wouter routing, TanStack Query, Zustand (cart & wishlist), Tailwind CSS, Shadcn UI
- **Backend**: Express.js, PostgreSQL via Drizzle ORM, express-session + connect-pg-simple
- **State Management**: Zustand with persistence for cart (`use-cart.ts`) and wishlist (`use-wishlist.ts`)

## Key Features
- 124 products across 5 categories with grouped subcategories
- Shopping cart (drawer UI), wishlist (heart toggle)
- User accounts: registration (mobile + 4-digit PIN), OTP-based login via Twilio WhatsApp, sessions
- Checkout with shipping address form + Indian payment options (Card, Net Banking, UPI)
- Order placement via API (POST /api/orders), order history, order detail with status tracking
- Exchange & Returns policy page
- Best Sellers section on home page
- **Admin Dashboard**: stats overview, recent orders
- **Admin Orders**: list with status tabs, expandable rows, inline status update
- **Admin Sales Reports**: bar chart, top products, date range selector (7/30/90 days)
- **Admin Stores**: add/edit/toggle 10 retail outlets across India
- **Admin Inventory**: omni-channel stock management, inline qty editing, low stock alerts, filter by store

## Routes

### Storefront
- `/` - Home (hero, categories, best sellers)
- `/category/:category` - Category listing with subcategory filters
- `/category/:category?sub=X` - Filtered by subcategory
- `/product/:id` - Product detail
- `/wishlist` - Wishlist page
- `/checkout` - Shipping + payment checkout (2-step)
- `/exchange-policy` - Returns & Exchange policy
- `/login` - Sign in (mobile + PIN)
- `/register` - Create account
- `/account` - Profile, My Orders link, Admin Panel link (admin only)
- `/orders` - Customer order history
- `/orders/:id` - Order detail with status tracking

### Admin (requires role=admin)
- `/admin` - Dashboard (stats + recent orders)
- `/admin/orders` - Order management (status tabs, detail expand, status update)
- `/admin/customers` - Customer Details dashboard (per-customer orders, shop value, returns, address, last order date; CSV export; per-customer Marketing "Reach" dialog → WhatsApp + social share)
- `/admin/sales` - Sales report (bar chart, top products)
- `/admin/stores` - Store management (CRUD, activate/deactivate)
- `/admin/inventory` - Inventory management (inline edit, low stock alerts)

### Account
- `/account/size-profile` - Smart Size Prediction profile (measurements, fit preference)

### Discovery
- `/visual-search` - Upload/snap a photo to find similar pieces (AI vision search)

## API Endpoints

### Auth
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login (legacy PIN-based, kept as fallback)
- `POST /api/auth/send-otp` - Send OTP via Twilio WhatsApp (falls back to simulated mode if Twilio not configured)
- `POST /api/auth/verify-otp` - Verify OTP and login
- `GET /api/auth/me` - Current user
- `POST /api/auth/logout` - Logout

### Products
- `GET /api/products` - All products
- `GET /api/products/category/:category` - By category (optional ?subcategory=)

### Visual Search
- `POST /api/visual-search` - Upload base64 image, returns `{ analysis, products[] }` (OpenAI gpt-4o-mini vision; rate-limited 15/hr/IP)

### Hyperlocal Delivery
- `GET /api/stores` - Public list of active retail outlets (used by /store-locator)
- `GET /api/delivery/check/:pincode` - Serviceability + ETA + fee for a pincode (zone table → state-prefix fallback)
- `GET /api/delivery/slots/:pincode` - Returns `{ slots: [Standard, Express?] }` with fees in paise and ETA
- `/store-locator` - Public page listing all active stores with address, phone, hours, directions link
- Product detail page: `PincodeChecker` (input + Check button) shows "Expected by ..." date, fee or FREE above ₹1500. Last checked pincode saved in localStorage.
- Checkout: delivery-slot radio picker (Standard/Express) injected into order summary; line-item delivery fee added to total.

### Smart Size Prediction
- `GET /api/user/size-profile` - Get current user's size profile (auth)
- `POST /api/user/size-profile` - Upsert user's size profile (auth)
- `GET /api/products/:id/size-recommendation` - AI-powered size suggestion (OpenAI gpt-4o-mini + order history + measurements; falls back to rule-based)

### Customer Orders
- `POST /api/orders` - Place order (requires auth)
- `GET /api/orders` - User's order history
- `GET /api/orders/:id` - Order detail with items

### Admin (requires admin role)
- `GET /api/admin/dashboard` - Stats (totalOrders, totalRevenue, totalProducts, activeStores)
- `GET /api/admin/dashboard/metrics` - Per-period metrics (LD/WTD/MTD/YTD) → orders, sale (₹K), pcs, marginPercent, valuePerOrder, avgPcsPerOrder, dispatched, delivered, pending
- `GET /api/admin/dashboard/trends?period=weekly|monthly|quarterly` - Sales-trend series for the single dashboard graph (weekly = calendar Wk 1–52; monthly/quarterly = financial year Apr–Mar)
- `GET /api/admin/dashboard/category-sales?period=ld|wtd|mtd|ytd` - Category sales breakdown (revenue/orders/profit per category) for the dashboard pie chart; date windows mirror dashboard metrics
- `GET /api/admin/orders` - All orders (optional ?status=)
- `GET /api/admin/customers` - Customer details (aggregated per customer: ordersCount, shopValue, returnOrders, latest shipping address/city/state/pincode, lastOrderDate; country defaults to India)
- `PATCH /api/admin/orders/:id/status` - Update order status
- `GET /api/admin/orders/:id/items` - Order items
- `GET /api/admin/sales?days=30` - Sales report + top products
- `GET /api/admin/stores` - All stores
- `POST /api/admin/stores` - Create store
- `PATCH /api/admin/stores/:id` - Update store
- `DELETE /api/admin/stores/:id` - Delete store (atomic: removes its inventory rows, nulls order_items.storeId to preserve order history, then deletes the store)
- `GET /api/admin/inventory` - Inventory (optional ?storeId=&productId=)
- `PATCH /api/admin/inventory/:id` - Update inventory quantity
- `POST /api/admin/inventory` - Add/upsert inventory
- `POST /api/admin/seed-demo-catalogue` - Idempotent, additive re-seed of the demo product catalogue. Dedups by case-insensitive name (skips existing), creates missing products with valid EAN-13 + per-size `sizeBarcodes`, and seeds per-size inventory at the first store. Never deletes/overwrites admin-managed products. Returns `{ created, skipped, inventoryRecords, total }`. Logic in `server/demo-catalogue.ts` (`seedDemoCatalogue`, `DEMO_PRODUCTS`). Admin UI: "Demo Catalogue" button on `/admin/articles` (confirm dialog → result summary).

## Database Schema
- `products` - id, name, description, price, imageUrl, category, subcategory, sizes (text array), barcode (EAN13), sizeBarcodes (jsonb: `{ "M": "8900000011193-M", ... }`)
- `users` - id, name, mobile (unique), email, pin (bcrypt), birthday, role (customer/admin)
- `stores` - id, name, city, state, pincode, address, phone, isActive
- `inventory` - id, productId, storeId, quantity, reservedQty
- `users` - … + `marketingOptIn` (boolean, used by admin Customer Details marketing targeting)
- `orders` - id, userId, orderNumber (unique), status, totalAmount, shipping fields, paymentMethod, createdAt
- `order_items` - id, orderId, productId, storeId, quantity, price
- `session` - managed by connect-pg-simple

## Admin Credentials
- Mobile: `9999999999`, PIN: `0000`, Role: `admin`

## Categories & Subcategories
- **Mens** (grouped): Casual Wear, Ethnic Wear, Athleisure, Accessories, Footwear
- **Ladies** (grouped): Western Wear, Winter Wear (Cardigans, Sweaters, Sweatshirts, Accessories), Indian Wear, Sleepwear, Intimate Wear, Footwear
- **Kids** (grouped): Boys, Girls, Infants, Footwear
- **Accessories** (flat): Watches, Bags, Belts, Sunglasses, Jewellery, Scarves
- **Footwear** (flat): Sneakers, Formal Shoes, Sandals, Heels, Boots, Loafers

## Per-Category Size Selection
- `SIZE_CHART` in `shared/schema.ts` maps category/subcategory → size arrays
- Mens clothing: S, M, L, XL, XXL; Mens footwear: UK 6-11
- Ladies clothing: XS, S, M, L, XL; Ladies footwear: UK 3-8; Bras: band/cup sizes
- Kids clothing: age groups (2-3Y to 12-13Y); Infants: 0-3M to 9-12M; Kids footwear: UK 8C-3
- Accessories: Free Size (auto-added, no selector shown)
- Cart key = `productId + selectedSize` (same product in different sizes = separate items)
- `getSizesForProduct(category, subcategory)` helper auto-assigns sizes

## Design
- Brand: "BESTA" typography-only (bold, tracking-tighter)
- Minimalist black/white, rounded-none buttons, uppercase tracking-widest labels
- Currency: ₹ with `toLocaleString('en-IN')` formatting
- **Visual Consistency Standards** (all customer-facing pages):
  - Page shell: `min-h-screen bg-background pt-28 pb-20`
  - Page headings: `font-display font-bold tracking-tighter uppercase`
  - CTA buttons/links: `py-3.5 text-xs uppercase tracking-widest font-semibold`
  - Loading/error/empty states use same shell classes as main content
  - Fonts: DM Sans (body), Outfit (display/headings)

## Mobile App (Capacitor)
- **App ID**: `in.besta.app`
- **Framework**: Capacitor (wraps web app into native Android/iOS)
- **Config**: `capacitor.config.ts`
- **Build Guide**: `MOBILE_BUILD_GUIDE.md` — step-by-step instructions for building and publishing to Google Play & App Store
- **Web Manifest**: `client/public/manifest.json` — PWA manifest with app icons
- **Icons**: `client/public/icons/` — SVG icons (replace with PNG for production)
- **Build flow**: `npm run build` → `npx cap sync` → `npx cap open android/ios`

## File Structure
- `shared/schema.ts` - Drizzle schema + SUBCATEGORIES map + helpers
- `server/routes.ts` - API routes + seed data (products, stores, admin user, inventory)
- `server/storage.ts` - Database storage layer (all CRUD + analytics)
- `client/src/pages/` - Storefront pages
- `client/src/pages/admin/` - Admin pages (AdminLayout, DashboardPage, OrdersPage, SalesPage, StoresPage, InventoryPage)
- `client/src/components/` - Shared UI (Navbar, Footer, CartDrawer, ProductCard)
- `client/src/hooks/` - Custom hooks (use-cart, use-wishlist, use-products, use-auth)
- `capacitor.config.ts` - Capacitor native app configuration
- `MOBILE_BUILD_GUIDE.md` - Complete Android & iOS build/publish instructions
