# SurplusSync Backend

Intelligent B2B Surplus Inventory Matching and Trading System — Node.js, Express, and MongoDB backend API.

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MongoDB with Mongoose ODM
- **Authentication:** JWT + HttpOnly cookies + `bcryptjs`
- **Validation:** Zod
- **Security:** Helmet, restricted CORS, `cookie-parser`, `express-rate-limit`
- **File Uploads:** Multer + Cloudinary
- **Real-time:** Socket.IO
- **Testing:** Jest + Supertest

## Project Structure

```text
Backend/
├── config/
│   ├── aiConfig.js           # Optional external AI provider environment config
│   ├── cloudinary.js         # Cloudinary SDK setup, stream upload, and image cleanup
│   └── db.js                 # MongoDB connection, status, and replica-set detection
├── controllers/
│   ├── activityController.js # Authenticated activity feed endpoint
│   ├── adminController.js    # Admin overview, user status, review moderation & oversight
│   ├── aiController.js       # Optional AI proxy endpoints (advisory only)
│   ├── authController.js       # Register, login, logout, and current-user handlers
│   ├── dashboardController.js# Buyer, Seller, Admin & Analytics dashboard metrics
│   ├── inventoryController.js  # Inventory CRUD, search, and seller listing handlers
│   ├── matchingController.js   # Rule-based inventory/requirement matching endpoints
│   ├── messageController.js    # Private messaging & conversation history handlers
│   ├── notificationController.js # Notification list & mark-read handlers
│   ├── requestController.js    # Multi-seller purchase requests & price negotiation
│   ├── requirementController.js# Buyer requirement CRUD & closing handlers
│   ├── reviewController.js   # Business reviews & seller rating recalculation
│   ├── transactionController.js# Transaction lifecycle, split fulfillment & completion
│   ├── userController.js       # Business profile view/update/deactivate & public profile
│   └── watchlistController.js# Buyer watchlist management & alternative suggestions
├── middleware/
│   ├── authMiddleware.js     # JWT cookie/Bearer verification (protect)
│   ├── errorMiddleware.js    # AppError, 404 handler, centralized error handler
│   ├── roleMiddleware.js     # Role (admin/member) & trading capability checks
│   ├── uploadMiddleware.js   # Multer memory upload (5 MB max) & magic-byte validation
│   └── validateMiddleware.js # Zod schema & ObjectId validation middleware
├── models/
│   ├── Activity.js           # Business activity feed log schema
│   ├── BuyerRequirement.js   # Buyer demand schema, split-fulfillment tracking, status
│   ├── Inventory.js          # Surplus inventory schema, stock invariants, status computation
│   ├── Message.js            # Private messaging & conversationKey schema
│   ├── Notification.js       # User notification schema with optional dedupeKey
│   ├── PurchaseRequest.js    # Purchase requests, negotiation history & reservation fields
│   ├── Review.js             # Completed-transaction seller reviews & moderation fields
│   ├── Transaction.js        # Trade fulfillment, statusHistory & stockSettled flags
│   └── User.js               # Business account schema, bcrypt pre-save hook, stats
├── routes/
│   ├── activityRoutes.js     # /api/activities endpoints
│   ├── adminRoutes.js        # /api/admin admin-only management endpoints
│   ├── aiRoutes.js           # /api/ai rate-limited proxy endpoints
│   ├── authRoutes.js         # /api/auth endpoints with auth rate limiting
│   ├── dashboardRoutes.js    # /api/dashboard buyer/seller/admin/analytics endpoints
│   ├── inventoryRoutes.js    # /api/inventory endpoints
│   ├── matchingRoutes.js     # /api/matching endpoints
│   ├── messageRoutes.js      # /api/messages endpoints
│   ├── notificationRoutes.js # /api/notifications endpoints
│   ├── requestRoutes.js      # /api/requests endpoints
│   ├── requirementRoutes.js  # /api/requirements endpoints
│   ├── reviewRoutes.js       # /api/reviews endpoints
│   ├── transactionRoutes.js  # /api/transactions endpoints
│   ├── userRoutes.js         # /api/users endpoints
│   └── watchlistRoutes.js  # /api/watchlist endpoints
├── scripts/
│   └── createAdmin.js        # Controlled CLI script to create Admin accounts
├── services/
│   ├── activityService.js    # Activity feed persistence & real-time emit
│   ├── aiService.js          # External AI HTTPS client with timeouts & safe error handling
│   ├── alertService.js       # Expiry/overstock detection, deduped alerts & scheduler
│   ├── inventoryService.js   # Inventory business logic, filtering, pagination, cleanup
│   ├── matchingService.js    # Rule-based 0-100 scoring, explanations & split fulfillment plan
│   ├── messageService.js     # Private message persistence, validation & real-time delivery
│   ├── notificationService.js# Notification persistence, dedupe & real-time emit
│   └── reservationService.js # Atomic stock reservation/release, expiry & scheduler
├── sockets/
│   ├── chatSocket.js         # Authenticated private messaging & typing events
│   ├── notificationSocket.js # Real-time notification read-sync handlers
│   └── socketManager.js      # Socket.IO server init, JWT handshake auth & room isolation
├── tests/
│   ├── ai.test.js            # Jest + Supertest suite for mocked AI proxy & error handling
│   ├── auth.test.js          # Jest + Supertest suite for auth & RBAC
│   ├── e2e.integration.test.js # End-to-end lifecycle, security matrix & resilience tests
│   ├── inventory.test.js     # Jest + Supertest suite for profiles, inventory & uploads
│   ├── matching.test.js      # Jest + Supertest suite for requirements & matching
│   ├── phase10.test.js       # Jest + Supertest suite for watchlist, reviews, alerts, dashboards & admin
│   ├── request.test.js       # Jest + Supertest suite for multi-seller requests & concurrency
│   ├── reservation.test.js   # Jest + Supertest suite for expiry, confirm & concurrency
│   ├── socket.test.js        # Jest + Supertest suite for Socket.IO, messages, notifications & activities
│   └── transaction.test.js   # Jest + Supertest suite for transactions & split fulfillment
├── utils/
│   ├── asyncHandler.js       # Async wrapper for Express route handlers
│   └── generateToken.js      # JWT signing/verification and HttpOnly cookie helpers
├── validation/
│   ├── aiValidation.js       # Zod prompt schemas (max 2000 chars)
│   ├── authValidation.js     # Zod schemas for registration and login
│   ├── inventoryValidation.js# Zod schemas for inventory create, update & query params
│   ├── messageValidation.js  # Zod schemas for private messages & feed pagination
│   ├── phase10Validation.js  # Zod schemas for reviews, moderation, admin & analytics
│   ├── requestValidation.js  # Zod schemas for requests & counteroffers
│   ├── requirementValidation.js # Zod schemas for buyer requirements & matching filters
│   ├── transactionValidation.js # Zod schemas for transactions & fulfillment transitions
│   └── userValidation.js     # Zod schemas for business profile updates
├── .env.example              # Environment variable template
├── .gitignore                # Git ignore rules for Node/env/logs
├── INTEGRATION_GUIDE.md      # Frontend integration contract (updated per phase)
├── jest.config.js            # Jest configuration
├── package.json
├── package-lock.json
├── README.md
└── server.js                 # Express + HTTP server entry point
```

## Database Requirements

- **MongoDB 6.0+** (local MongoDB Community Server or MongoDB Atlas).
- Standalone MongoDB works for local development and testing.
- **Replica Set / MongoDB Atlas** is recommended in production if you want multi-document ACID transactions (`supportsTransactions()` in `config/db.js` automatically detects replica set support).

## Setup & Installation

1. **Navigate to the Backend folder:**
   ```bash
   cd Backend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   Key variables:
   - `PORT` — HTTP server port (default `3000`)
   - `MONGO_URI` — Primary MongoDB connection string
   - `MONGO_URI_TEST` — Separate test database URI (never use production DB for tests)
   - `JWT_SECRET` — Strong random secret (`>= 32` characters enforced in production) for signing JWTs
   - `CLIENT_URL` — Allowed frontend origin(s), comma-separated (e.g. `http://localhost:5173`)
   - `COOKIE_SECURE` / `COOKIE_SAME_SITE` — Cookie flags (`false`/`lax` in dev; `secure` is always forced `true` in `NODE_ENV=production`)
   - `SOCKET_CORS_ORIGIN` — Allowed origin(s) for Socket.IO connections
   - `CLOUDINARY_*` — Cloudinary credentials for image uploads (`5 MB` max per image, JPEG/PNG/WebP magic-byte validated)
   - `AI_API_KEY`, `AI_API_URL`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_MAX_TOKENS`, `AI_RATE_LIMIT_MAX` — Optional external AI provider proxy settings
   - `RESERVATION_EXPIRY_MINUTES`, `RESERVATION_CHECK_INTERVAL_MS` — Reservation confirmation deadline (`30` min default) and sweep interval (`60000` ms)
   - `EXPIRY_ALERT_DAYS`, `OVERSTOCK_MIN_QUANTITY`, `OVERSTOCK_UNSOLD_DAYS`, `LOW_STOCK_THRESHOLD`, `ALERT_CHECK_INTERVAL_MS` — Inventory alert thresholds and sweep interval (`3600000` ms)

4. **Start the server:**
   ```bash
   # Development (auto-reloads with Node native watch)
   npm run dev

   # Production mode
   npm start
   ```

5. **Verify server health:**
   ```bash
   curl http://localhost:3000/api/health
   ```

6. **Create an Admin account (controlled CLI process):**
   Public admin registration is disabled. Create an admin via:
   ```bash
   npm run create-admin -- --email admin@surplussync.com --password StrongPassword123 --name "Platform Admin"
   ```

7. **Run tests & security audit:**
   ```bash
   # Complete Jest + Supertest suite (uses MONGO_URI_TEST, never production DB)
   npm test

   # Audit production dependencies
   npm audit --omit=dev
   ```

## API Endpoint Groups

- `/api/health` — Server and MongoDB health status
- `/api/auth` — Registration, login, logout, current user (`/me`)
- `/api/users` — Business profile CRUD, logo upload, public profile view
- `/api/inventory` — Inventory CRUD, search, filtering, sorting, pagination
- `/api/requirements` — Buyer requirement CRUD & closing
- `/api/matching` — Rule-based 0–100 inventory/requirement matching & split fulfillment plans
- `/api/requests` — Multi-seller purchase requests, negotiation, counteroffers, confirmation, cancellation
- `/api/transactions` — Transaction creation, fulfillment transitions, delivery completion, cancellation
- `/api/ai` — Optional rate-limited external AI proxy (advisory only)
- `/api/notifications` — Paginated notifications & read/read-all
- `/api/messages` — Private business messaging & conversation history
- `/api/activities` — User-scoped business activity feed
- `/api/watchlist` — Buyer watchlist & unavailable alternative recommendations
- `/api/reviews` — Post-completion seller reviews & rating summaries
- `/api/dashboard` — Buyer, Seller, Admin dashboards & date-based analytics
- `/api/admin` — Admin-only platform oversight, user status management & review moderation

## Known Limitations

- **Standalone MongoDB vs. Replica Set:** Local standalone MongoDB instances do not support multi-document ACID transactions (`supportsTransactions()` returns `false`). In standalone mode, multi-document operations use atomic conditional MongoDB updates (`findOneAndUpdate`) and compensating rollbacks; full Mongoose `session.withTransaction(...)` activates automatically when connected to a MongoDB replica set or Atlas cluster.
- **Optional External Services:** Live image uploads require valid `CLOUDINARY_*` keys and live AI assistance requires `AI_API_KEY`. When omitted, `/api/ai/*` safely returns `503 Service Unavailable` without affecting core trading workflows.

## Git Workflow

Follow these steps to track and push changes safely (never commit `.env` or `node_modules/`):

1. **Initialize Git (already initialized at the `SurplusSync` root):**
   ```bash
   git init
   ```

2. **Check status before staging (ensure `.env` is ignored):**
   ```bash
   git status
   ```

3. **Stage files and create meaningful commits:**
   ```bash
   git add Backend/
   git commit -m "chore(backend): initialize Phase 1 Express server and MongoDB connection"
   ```

4. **Connect a GitHub remote and push (only when ready):**
   ```bash
   git branch -M main
   git remote add origin <your-github-repo-url>
   git push -u origin main
   ```

## Integration Documentation

See [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md) for the frontend API contract, status enums, cookie behavior, error formats, and Socket.IO specifications.

