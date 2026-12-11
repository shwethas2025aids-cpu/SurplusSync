# SurplusSync – Intelligent B2B Surplus Inventory Matching & Trading System

SurplusSync is a full-stack **MERN** (`MongoDB`, `Express.js`, `React.js`, `Node.js`) B2B marketplace where businesses list surplus industrial or commercial stock, define procurement requirements, evaluate transparent rule-based supplier matches, negotiate multi-seller offers, track reservations and pickup fulfillment, exchange real-time messages, and manage governance through an Admin Console.

---

## Key Features

- **Role-Based B2B Authentication:** `HttpOnly` JWT cookie authentication (`bcryptjs` password hashing), `member` accounts (`buyer`, `seller`, or `both` trading capabilities), and protected `admin` accounts.
- **Surplus Inventory Management:** Seller CRUD, search/filtering/sorting/pagination, `Multer` + `Cloudinary` multi-image upload (`<= 5 MB`, JPEG/PNG/WebP magic-byte checked), visibility toggling, low-stock, expiry, and overstock alerts.
- **Buyer Requirements & Rule-Based Matching:** Deterministic `0–100` rule-based scoring across product/category similarity, quantity suitability, price compatibility, location proximity, condition, and expiry suitability, with multi-seller partial fulfillment plans (never reserves stock during matching).
- **Multi-Seller Requests & Reservation Lifecycle:** Independent purchase requests to multiple sellers, price/quantity counteroffers with full negotiation timeline, atomic stock reservation on acceptance, configurable reservation expiry (`RESERVATION_EXPIRY_MINUTES`), buyer confirmation before expiry, and safe cancellation release.
- **Split Fulfillment & Transactions:** Independent transaction creation from `Buyer Confirmed` requests, seller fulfillment stages (`Confirmed` → `Preparing` → `Ready for Pickup` → `Dispatched` → `Delivered`), buyer delivery completion (`Completed`) settling reserved stock once, pre-dispatch cancellation, and requirement `fulfilledQuantity`/`remainingQuantity` tracking.
- **Real-Time Socket.IO Messaging, Notifications & Activity Feed:** Authenticated Socket.IO rooms (`user:<userId>`) for private conversations, typing indicators, live notifications, unread counts, and user-scoped activity logs.
- **Optional External AI Proxy:** Advisory-only backend AI integration (`/api/ai/*`) for listing description improvement, category suggestions, inventory/requirement summaries, and a session-only SurplusSync Q&A assistant.
- **Analytics, Watchlist, Reviews & Profiles:** Recharts period analytics (`GET /api/dashboard/analytics`), buyer watchlist with unavailable-item alternatives, verified post-completion business reviews (`1–5★`), business profile updates (`PUT /api/users/profile`), and account deactivation.
- **Admin Console:** Platform overview metrics, user activation/deactivation (with self-lockout and last-admin protections), unreserved inventory removal, transaction oversight, review hide/restore/delete moderation, and audit logs.

---

## MERN Architecture & Folder Structure

```text
SurplusSync/
├── .gitignore
├── README.md
├── Backend/                        # Express.js + Mongoose REST & Socket.IO server
│   ├── config/                     # db.js, cloudinary.js, aiConfig.js
│   ├── controllers/                # Route handlers (auth, user, inventory, matching, request, transaction, message, notification, activity, watchlist, review, dashboard, admin, ai)
│   ├── middleware/                 # JWT protect, RBAC, Zod validate, Multer upload, error handler
│   ├── models/                     # User, Inventory, BuyerRequirement, PurchaseRequest, Transaction, Message, Notification, Review, Activity
│   ├── routes/                     # REST endpoints under /api/*
│   ├── scripts/createAdmin.js      # Controlled CLI script for creating Admin accounts
│   ├── services/                   # Matching, reservation expiry scheduler, alerts scheduler, messaging, notifications, activities, AI proxy
│   ├── sockets/                    # socketManager.js, chatSocket.js, notificationSocket.js
│   ├── tests/                      # 10 Jest + Supertest suites (52 tests)
│   ├── validation/                 # Zod request schemas
│   ├── .env.example
│   ├── INTEGRATION_GUIDE.md
│   ├── README.md
│   └── server.js
└── frontend/                       # React 19 + Vite + Tailwind CSS v4 SPA
    ├── src/
    │   ├── components/             # admin, chat, common, forms, inventory, layout, marketplace, notifications, requests, reviews, transactions, watchlist
    │   ├── context/                # AuthContext.jsx, NotificationContext.jsx
    │   ├── pages/                  # Landing, Auth, Buyer/Seller/Admin Dashboards, Marketplace, Requirements, Matching, Requests, Transactions, Messages, Notifications, Activity, AI Assistant, Analytics, Watchlist, Reviews, Profile, Settings, Admin Console
    │   ├── services/               # Axios API wrappers & singleton Socket.IO client
    │   ├── utils/                  # entityLinks.js, formatters.js, roleHelpers.js
    │   └── validation/             # Client Zod schemas matching backend rules
    ├── .env.example
    ├── README.md
    └── vite.config.js
```

---

## Prerequisites

- **Node.js** (v18+ recommended; verified on Node v24) and **npm**
- **MongoDB** running locally (`mongodb://localhost:27017`) or MongoDB Atlas connection URI
- Optional **Cloudinary** account (for inventory image and business logo cloud storage)
- Optional **OpenAI-compatible or Gemini AI API key** (for `/api/ai/*` endpoints)

---

## Environment Configuration

Never commit actual `.env` files or API keys to Git.

### 1. Backend (`Backend/.env`)

Copy `Backend/.env.example` to `Backend/.env` and configure:

- **Core Server & DB:** `PORT=3000`, `MONGO_URI`, `MONGO_URI_TEST`, `NODE_ENV=development`
- **Authentication & CORS:** `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `CLIENT_URL=http://localhost:5173`, `COOKIE_SAME_SITE=lax`, `COOKIE_SECURE=false`, `SOCKET_CORS_ORIGIN=http://localhost:5173`
- **Cloudinary (optional for image uploads):** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **External AI Provider (optional, backend-only):** `AI_API_KEY`, `AI_API_URL`, `AI_MODEL`, `AI_TIMEOUT_MS=15000`, `AI_MAX_TOKENS=600`, `AI_RATE_LIMIT_MAX=20`
- **Reservation & Alert Schedulers:** `RESERVATION_EXPIRY_MINUTES=30`, `RESERVATION_CHECK_INTERVAL_MS=60000`, `EXPIRY_ALERT_DAYS=7`, `OVERSTOCK_MIN_QUANTITY=100`, `OVERSTOCK_UNSOLD_DAYS=30`, `LOW_STOCK_THRESHOLD=10`, `ALERT_CHECK_INTERVAL_MS=3600000`

### 2. Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env`:

- `VITE_API_URL=http://localhost:3000/api`
- `VITE_SOCKET_URL=http://localhost:3000`
- `VITE_MAINTENANCE_NOTICE=` (optional banner notice; never store secrets in `VITE_*` variables)

---

## Installation & Startup

Open two terminals from the repository root:

### Terminal 1 – Backend

```bash
cd Backend
npm install
npm run dev
```

Verify backend health at `http://localhost:3000/api/health`.

### Terminal 2 – Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Creating an Admin Account

Public HTTP registration creates only `member` accounts. Create an `admin` account using the controlled CLI script inside `Backend/`:

```bash
cd Backend
npm run create-admin -- --email admin@surplussync.com --password StrongPassword123 --name "Platform Admin"
```

---

## API Overview & Permissions

| Route Prefix | Purpose | Access Control |
|---|---|---|
| `/api/health` | Backend & DB status check | Public |
| `/api/auth/*` | Register, Login, Logout (`HttpOnly` cookie), `/me` | Public + Protected (`/me`) |
| `/api/users/*` | Own profile (`GET/PUT/DELETE /profile`), public profile (`/:id`) | Authenticated / Public |
| `/api/inventory/*` | Marketplace listing search, seller CRUD & Multer uploads | Public read / `seller` or `both` write |
| `/api/requirements/*` | Buyer requirement CRUD & closing | `buyer` or `both` |
| `/api/matching/*` | Rule-based 0–100 requirement & reverse inventory matches | Owner buyer / Owner seller |
| `/api/requests/*` | Multi-seller requests, counteroffers, reservations, expiry | Participant buyer/seller |
| `/api/transactions/*` | Split fulfillment orders, status transitions, delivery completion | Participant buyer/seller / Admin read |
| `/api/messages/*` | Private conversation list & paginated message threads | Authenticated participants |
| `/api/notifications/*` | Paginated notifications & mark-read actions | Owner user |
| `/api/activities` | Scoped workspace activity feed | Authenticated user |
| `/api/watchlist/*` | Saved listings & inactive alternatives | `buyer` or `both` |
| `/api/reviews/*` | Submit completed-trade review / read seller reviews | `buyer` / Public |
| `/api/dashboard/*` | Buyer, Seller, Admin dashboards & `/analytics` | Role-scoped |
| `/api/ai/*` | Advisory AI description, category, summary & Q&A proxy | Role-scoped + rate limited |
| `/api/admin/*` | Platform governance, user status, review moderation, audit logs | `admin` only |

---

## Testing & Verification Commands

```bash
# Backend Jest + Supertest integration suite (10 suites, 52 tests)
cd Backend
npm test

# Backend production dependency security audit
npm audit --omit=dev

# Frontend Vite production build
cd ../frontend
npm run build

# Frontend dependency security audit
npm audit
```

---

## Known Limitations

- **Standalone Local MongoDB:** Multi-document ACID replica-set transactions require a MongoDB replica set; on standalone local MongoDB, `Backend` falls back safely to atomic conditional updates (`findOneAndUpdate`) and compensating rollbacks rather than claiming replica-set ACID transactions.
- **External Service Credentials:** Image/logo uploads require valid `CLOUDINARY_*` credentials in `Backend/.env`, and live AI suggestions require `AI_API_KEY` (returning `503 Service Unavailable` cleanly when unconfigured without disrupting core trading).
- **Account Lifecycle Scope:** Self-service password change/reset and permanent deletion of historical trade records are not implemented in the backend API; `Settings` supports `tradingRole` persistence and account deactivation (`DELETE /api/users/profile`).
- **Session-Only AI Chat:** `/api/ai/assistant` is stateless, so AI conversation history exists only in the current browser session.

