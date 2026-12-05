# Module 4: Cart, Orders & Test Payments — Backend Task Brief

**Project:** Hunar (Semester 1 Backend)

**Branch Name:** `feat/commerce` (branch off `dev`, open PR back into `dev`)

**Tables Owned:** `carts`, `cart_items`, `orders`, `order_items`, `payments`

## 1. Files to Create & Own

Follow the modular `routes -> controllers -> services` pattern used in Module 1:

* `src/routes/cart.js` — Cart endpoints (`/api/v1/cart`)
* `src/routes/orders.js` — Order & test payment endpoints (`/api/v1/orders`, `/api/v1/payments`)
* `src/controllers/cart.controller.js` & `src/controllers/orders.controller.js` — Thin `req`/`res` handlers
* `src/services/cart.service.js` & `src/services/orders.service.js` — Database & transactional business logic
* `src/services/paymentMock.js` — Test-mode payment adapter (`is_test_mode: true`) so Sem 1 runs end-to-end without live money movement

Import the shared Prisma client from `src/db/prisma.js`, auth middleware (`requireAuth`, `requireRole`) from `src/middleware/auth.js`, `AppError` from `src/utils/appError.js`, and `logAudit` from `src/utils/audit.js`. Mount the routers in `src/routes/index.js`.

## 2. Endpoints to Build (Semester 1 Scope)

### A. Shopping Cart (`src/routes/cart.js`)

| Method & Route | Auth / Role | Behavior & Requirements |
| :--- | :--- | :--- |
| `GET /api/v1/cart` | `requireAuth` | Fetch the logged-in buyer's cart (`carts.buyer_id = req.user.id`). If no cart exists yet, return an empty cart (`items: []`, `subtotal_inr: 0`). Join `cart_items` -> `products` (title, `price_inr`, `status`, primary image) and compute `subtotal_inr` on the server. |
| `POST /api/v1/cart/items` | `requireAuth` | Add a product (`product_id`, `quantity >= 1`) to the buyer's cart. Auto-create the `carts` row if it doesn't exist. Verify the product exists and has `status: 'published'`. If the product is already in `cart_items`, increment its `quantity` instead of creating a duplicate row. |
| `PATCH /api/v1/cart/items/:itemId` | `requireAuth` | Update `quantity` for a cart item belonging to the logged-in user's cart. If `quantity <= 0`, delete the item. |
| `DELETE /api/v1/cart/items/:itemId` | `requireAuth` | Remove a single item from the logged-in user's cart (verify cart ownership first). |
| `DELETE /api/v1/cart` | `requireAuth` | Clear all `cart_items` in the logged-in user's cart. |

### B. Orders (`src/routes/orders.js`)

| Method & Route | Auth / Role | Behavior & Requirements |
| :--- | :--- | :--- |
| `POST /api/v1/orders` | `requireAuth` | **Transactional checkout.** Accept `idempotency_key` (from `Idempotency-Key` header or `req.body.idempotency_key`). If an order with that `idempotency_key` already exists for `req.user.id`, return the existing order (`200`) instead of creating a duplicate. Inside `prisma.$transaction()`: validate all cart items are still `published`, calculate `total_inr` strictly from `products.price_inr` in the DB, create the `orders` row (`status: 'pending_payment'`), create `order_items` rows (snapshotting `unit_price_inr` and `artisan_id`), clear `cart_items`, and write an `audit_log` entry. |
| `GET /api/v1/orders` | `requireAuth` | **Buyer view:** Return all orders where `buyer_id = req.user.id`, ordered by `created_at DESC`, including `order_items` (with product title & image) and latest `payments` status. Support `limit` and `offset` pagination. |
| `GET /api/v1/orders/artisan` | `requireAuth`, `requireRole('artisan', 'admin')` | **Artisan view:** Return `order_items` belonging to the logged-in artisan's `artisan_profiles.id` (joined with parent `orders.status`, `orders.created_at`, and `products.title`). *(Define this route **above** `GET /:id` so Express doesn't treat `"artisan"` as a UUID.)* |
| `GET /api/v1/orders/:id` | `requireAuth` | Return full order details (`orders`, `order_items`, `payments`). Allow access only if `order.buyer_id === req.user.id`, the user is an artisan with an item in the order, or `req.user.role === 'admin'`. |

### C. Test Payments (`src/routes/orders.js`)

| Method & Route | Auth / Role | Behavior & Requirements |
| :--- | :--- | :--- |
| `POST /api/v1/payments/verify` | `requireAuth` | **Test-mode payment verification.** Accept `order_id`, `gateway` (e.g., `'mock_razorpay'`), `gateway_payment_id`, and optional `outcome` (`'succeeded'` or `'failed'`). Verify the order belongs to `req.user.id` and is in `'pending_payment'`. Inside `prisma.$transaction()`: insert a `payments` row with `is_test_mode: true`, `amount_inr: order.total_inr`, `status`, and `raw_payload`, then update `orders.status` to `'paid'` (if succeeded) or `'payment_failed'` (if failed). Log the result in `audit_log`. |

## 3. Security & Implementation Rules

1. **Never trust prices from the frontend:** Always read `products.price_inr` from PostgreSQL inside `POST /api/v1/orders` to compute `unit_price_inr` and `total_inr`. Ignore any price sent in `req.body`.
2. **Idempotency is mandatory:** Require an `idempotency_key` on `POST /api/v1/orders` so double-clicks or network retries never create duplicate orders.
3. **Atomic checkout:** Creating `orders`, inserting `order_items`, and clearing `cart_items` must run inside a single `prisma.$transaction(...)` block.
4. **Always enforce test mode in Sem 1:** Hard-set `is_test_mode: true` on every `payments` record—never allow `req.body` to override it.
5. **Enforce ownership everywhere:** Buyers can only view/modify their own cart and orders; artisans can only view `order_items` where `artisan_id` matches their own `artisan_profiles.id`.
6. **Do not modify the database schema:** Use the existing Prisma client from `src/db/prisma.js`. Do not edit `prisma/schema.prisma` or Supabase tables directly.

## 4. Out of Scope for Semester 1 (Skip for Now)

* **Live Razorpay / Stripe real-money charges & webhooks:** Keep all payments in test mode (`is_test_mode: true`) via `paymentMock.js` for Semester 1.
* **Shipping labels, courier tracking & refunds:** Keep order statuses simple (`pending_payment`, `paid`, `payment_failed`, `cancelled`).
* **Inventory stock deduction:** `products` does not track stock counts in the current schema—skip stock locking for now.

## 5. Definition of Done (PR Checklist)

* [ ] `POST /api/v1/cart/items` adds a seeded published product and rejects unpublished/invalid product IDs.
* [ ] `GET /api/v1/cart` returns cart items with server-calculated `subtotal_inr`.
* [ ] `POST /api/v1/orders` creates an order + `order_items` transactionally, clears the cart, and returns the same order if called twice with the same `idempotency_key`.
* [ ] `POST /api/v1/payments/verify` records a `payments` row with `is_test_mode: true` and updates `orders.status` to `'paid'`.
* [ ] `GET /api/v1/orders` (buyer) and `GET /api/v1/orders/artisan` (artisan) enforce strict ownership and roles.
* [ ] Tested in Postman / Thunder Client against the seeded Supabase database.