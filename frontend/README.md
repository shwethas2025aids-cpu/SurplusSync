# SurplusSync Frontend

Intelligent B2B Surplus Inventory Matching and Trading System — React.js + Vite + Tailwind CSS frontend application.

## Installed Dependencies

- **Core & Routing:** `react`, `react-dom`, `react-router-dom`
- **Styling & Icons:** `tailwindcss` (v4 via `@tailwindcss/vite`), `lucide-react`, `react-hot-toast`
- **HTTP & Real-Time:** `axios`, `socket.io-client` (with `ws@^8.23.0` override)
- **Forms & Validation:** `react-hook-form`, `zod`, `@hookform/resolvers`
- **Charts:** `recharts`
- **Build Tooling:** `vite`, `@vitejs/plugin-react`

## Phase 14 Structure

```text
frontend/
├── src/
│   ├── components/
│   │   ├── admin/
│   │   │   └── AdminUserTable.jsx                # Reusable account list & safe self-lockout toggle
│   │   ├── chat/, common/, forms/, inventory/, layout/, marketplace/
│   │   ├── notifications/, requests/, reviews/, transactions/, watchlist/
│   ├── pages/
│   │   ├── AdminDashboard.jsx                    # /admin platform metrics & Recharts visualizations
│   │   ├── AdminUsers.jsx                        # /admin/users search, filters & activate/deactivate
│   │   ├── AdminUserDetails.jsx                  # /admin/users/:id full inspection & status toggle
│   │   ├── AdminInventory.jsx                    # /admin/inventory search, filter & unreserved deletion
│   │   ├── AdminTransactions.jsx                 # /admin/transactions status filter & read-only oversight
│   │   ├── AdminReviews.jsx                      # /admin/reviews hide/restore moderation & deletion
│   │   ├── AdminActivities.jsx                   # /admin/activities paginated platform audit log
│   │   └── ...                                   # Plus Phase 3–13 pages
│   ├── services/
│   │   ├── adminService.js                       # Complete /api/admin/* service layer
│   │   └── ...
```

## Phase 14 Admin Console & Platform Management

- **Strict Admin RBAC & Routing (`/admin/*`):** Protected by `<ProtectedRoute allowedRoles={['admin']} />` in [App.jsx](file:///c:/Users/Shwetha/Downloads/SurplusSync/frontend/src/App.jsx) and [roleHelpers.js](file:///c:/Users/Shwetha/Downloads/SurplusSync/frontend/src/utils/roleHelpers.js), backed by Express `authorizeRoles('admin')`. Member accounts receive unauthorized protection and never see Admin navigation items.
- **Platform Overview (`/admin`):** Combines `GET /api/admin/overview`, `GET /api/dashboard/analytics?days=30`, transaction `summaryByStatus`, inventory status counts (`Available`, `Inactive`, `Expired`), and review moderation totals with Recharts daily activity and category quantity charts.
- **User Management (`/admin/users`, `/admin/users/:id`):** Searches/filters registered accounts (`GET /api/admin/users`), displays listings/transactions stats (`GET /api/admin/users/:id`), and toggles status via `PATCH /api/admin/users/:id/status` with self-deactivation prevention.
- **Inventory & Transaction Oversight (`/admin/inventory`, `/admin/transactions`):** Filters listings and deletes only unreserved inventory (`DELETE /api/admin/inventory/:id`, locked when `reservedQuantity > 0`), and provides read-only transaction oversight (`GET /api/admin/transactions` + links to `/transactions/:id`).
- **Review Moderation & Audit Log (`/admin/reviews`, `/admin/activities`):** Lists visible and hidden reviews (`GET /api/admin/reviews`), moderates with notes (`PATCH /api/admin/reviews/:id/moderate`), deletes violations (`DELETE /api/admin/reviews/:id`) while recalculating seller ratings, and paginates platform-wide audit events (`GET /api/admin/activities`).

## Phase 13 Structure

```text
frontend/
├── src/
│   ├── components/
│   │   ├── chat/, common/, forms/, inventory/, layout/, marketplace/
│   │   │   └── marketplace/InventoryCard.jsx     # Buyer quick Watchlist save/remove toggle
│   │   ├── notifications/, requests/, transactions/
│   │   ├── reviews/
│   │   │   ├── ReviewCard.jsx                    # Verified buyer rating card & moderation status badge
│   │   │   └── ReviewForm.jsx                    # Zod-validated 1–5 star seller review form
│   │   └── watchlist/
│   │       └── WatchlistCard.jsx                 # Saved item status, deleted alerts & alternative sellers
│   ├── pages/
│   │   ├── Analytics.jsx                         # Recharts period trends, status breakdown & role KPIs
│   │   ├── BusinessProfile.jsx                   # View/edit permitted profile fields & Cloudinary logo
│   │   ├── Reviews.jsx                           # Completed-order review submission & public rating summary
│   │   ├── Settings.jsx                          # Persisted tradingRole switch, honest security notice & deactivation
│   │   ├── Watchlist.jsx                         # Paginated buyer watchlist management
│   │   └── ...                                   # Plus Phase 3–12 pages
│   ├── services/
│   │   ├── analyticsService.js                   # GET /api/dashboard/analytics & /admin
│   │   ├── reviewService.js                      # POST /api/reviews & GET /api/reviews/business/:sellerId
│   │   ├── userService.js                        # GET/PUT/DELETE /api/users/profile & GET /api/users/:id
│   │   ├── watchlistService.js                   # GET/POST/DELETE /api/watchlist
│   │   └── ...
│   └── validation/
│       └── phase13Schemas.js                     # createReviewSchema, updateProfileSchema & logo limits
```

## Phase 13 Analytics, Watchlist, Reviews, Business Profile & Settings

- **Analytics (`/analytics`):** Uses `GET /api/dashboard/analytics?days=...` (7–365 days) paired with role-scoped dashboard totals (`/buyer`, `/seller`, `/admin`) to render Recharts daily trade trends, transaction status pie breakdowns, category inventory charts, and buyer requirement fulfillment breakdowns using live MongoDB aggregations only.
- **Buyer Watchlist (`/watchlist` & listing toggles):** Backed by `GET /api/watchlist`, `POST /api/watchlist/:inventoryId`, and `DELETE /api/watchlist/:inventoryId`. Handles `409 Conflict` duplicates, removed listings, unavailable/expired badges, and alternative seller suggestions returned by the backend.
- **Business Reviews (`/reviews`, `/businesses/:sellerId/reviews`, and `TransactionDetails`):** Restricted to `Completed` buyer transactions (`POST /api/reviews`), blocks duplicates (`409`) and self-reviews, and renders 1–5 star rating breakdowns (`GET /api/reviews/business/:sellerId`).
- **Business Profile & Settings (`/profile`, `/settings`):** Displays verified profile stats (`GET /api/users/profile`), updates supported fields and optional JPEG/PNG/WebP logos `<= 5 MB` (`PUT /api/users/profile`), persists `tradingRole` changes via `AuthContext.refreshUser()`, clearly states that self-service password change and permanent DB record deletion are unavailable in the backend API, and supports confirmed account deactivation (`DELETE /api/users/profile`).

## Phase 12 Structure

```text
frontend/
├── src/
│   ├── components/
│   │   ├── chat/
│   │   ├── common/, forms/, inventory/, layout/, marketplace/
│   │   │   ├── forms/RequirementForm.jsx          # Integrated advisory AI requirement summary helper
│   │   │   └── inventory/InventoryForm.jsx        # Integrated advisory AI description, category & listing suggestions
│   │   ├── notifications/, requests/, transactions/
│   ├── context/
│   │   ├── AuthContext.jsx
│   │   └── NotificationContext.jsx
│   ├── pages/
│   │   ├── AIAssistant.jsx                        # Session-only SurplusSync AI Q&A assistant (/ai-assistant)
│   │   ├── InventoryDetails.jsx                   # Owner quick AI summary preview (summarize-inventory)
│   │   ├── RequirementDetails.jsx                 # Buyer AI sourcing summary preview (summarize-requirement)
│   │   └── ...                                    # Plus Phase 3–11 pages
│   ├── services/
│   │   ├── aiService.js                           # Centralized /api/ai/* wrappers & error normalization (503/429/504/502)
│   │   └── ...
│   └── validation/
│       └── aiSchemas.js                           # Zod schemas matching MAX_PROMPT_LENGTH = 2000
```

## Phase 12 AI Assistant & Advisory Listing/Requirement Helpers

- **Strict Backend Proxy & Advisory-Only Design (`aiService.js`):** All AI requests go through `Backend/routes/aiRoutes.js` (`POST /api/ai/improve-description`, `/api/ai/suggest-category`, `/api/ai/summarize-inventory`, `/api/ai/listing-suggestions`, `/api/ai/summarize-requirement`, and `/api/ai/assistant`). AI provider keys are stored only in `Backend/.env` and never appear in frontend code.
- **Role-Based Access & Security:** Seller helpers (`improve-description`, `suggest-category`, `summarize-inventory`, `listing-suggestions`) require `seller` or `both` trading capability; buyer summary (`summarize-requirement`) requires `buyer` or `both`; `/api/ai/assistant` permits `member` and `admin`. Matching remains deterministic rule-based (`GET /api/matching/...`).
- **Human-in-the-Loop Confirmation:** Generated description drafts, categories, titles, and requirement summaries are displayed in preview boxes and must be explicitly accepted, edited, or rejected before updating form fields. AI never overwrites or submits database records automatically.
- **Resilient Error Handling:** Gracefully handles missing AI credentials (`503`), AI rate limits (`429`), provider timeouts (`504` / client 25s timeout), malformed provider output (`502`), and validation errors (`400`, 2000-character limit) without affecting core trading workflows.

## Phase 11 Structure

```text
frontend/
├── src/
│   ├── components/
│   │   ├── chat/
│   │   │   ├── ChatWindow.jsx              # Private thread view, Socket.IO send/REST fallback, typing
│   │   │   └── MessageBubble.jsx           # Sender/receiver message bubble with links & read state
│   │   ├── common/, forms/, inventory/, layout/, marketplace/
│   │   ├── notifications/
│   │   │   ├── NotificationDropdown.jsx    # Live Navbar bell popover & socket connection indicator
│   │   │   └── NotificationItem.jsx        # Reusable notification card & mark-as-read action
│   │   ├── requests/, transactions/        # Phase 9–10 negotiation, reservation & order widgets
│   ├── context/
│   │   ├── AuthContext.jsx
│   │   └── NotificationContext.jsx         # Authenticated Socket.IO lifecycle & unread notification state
│   ├── pages/
│   │   ├── ActivityFeed.jsx                # /activity feed with event filter, pagination & live updates
│   │   ├── Messages.jsx                    # /messages conversation list & private ChatWindow
│   │   ├── Notifications.jsx               # /notifications center (All / Unread / Read)
│   │   └── ...                             # Plus Phase 3–10 pages
│   ├── services/
│   │   ├── activityService.js              # GET /api/activities
│   │   ├── api.js, authService.js, buyerService.js, inventoryService.js, matchingService.js
│   │   ├── messageService.js               # GET/POST /api/messages & /api/messages/conversations
│   │   ├── notificationService.js          # GET/PATCH /api/notifications
│   │   ├── requestService.js, requirementService.js, transactionService.js
│   │   └── socketService.js                # Singleton Socket.IO client (HttpOnly cookie auth)
│   ├── utils/
│   │   ├── entityLinks.js                  # Maps relatedEntity types to app routes safely
│   │   └── formatters.js, roleHelpers.js
│   ├── validation/
│   │   ├── authSchemas.js, inventorySchemas.js, requestSchemas.js, requirementSchemas.js, transactionSchemas.js
│   │   └── messageSchemas.js               # sendMessageSchema & ACTIVITY_TYPES enum
```

## Phase 11 Real-Time Notifications, Private Messaging & Activity Feed

- **Authenticated Socket.IO Client (`socketService.js`, `NotificationContext.jsx`):** Connects to `VITE_SOCKET_URL` (default `http://localhost:3000`) using `withCredentials: true` (Backend `HttpOnly` JWT cookie) only while `isAuthenticated && user` is active, joining private room `user:<userId>` (`connection:ready`). Disconnects cleanly on logout or session invalidation without ever storing JWTs in browser storage.
- **Notifications (`NotificationContext.jsx`, `NotificationDropdown.jsx`, `Notifications.jsx`, `NotificationItem.jsx`):** Loads paginated history via `GET /api/notifications`, merges live `notification:new` events with ID deduplication, updates unread counts in real time across the `Navbar`, `BuyerDashboard`, and `SellerDashboard`, and supports `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, and Socket events (`notification:read`, `notification:all_read`).
- **Private Messaging (`Messages.jsx`, `ChatWindow.jsx`, `MessageBubble.jsx`, `messageService.js`):** Fetches conversations (`GET /api/messages/conversations`) and paginated per-partner threads (`GET /api/messages/:userId`), sends messages strictly via authenticated `message:send` Socket.IO event (with `POST /api/messages` REST fallback) without trusting any client `senderId`, shows live typing indicators (`message:typing`), prevents duplicate submissions, handles deactivated recipients (`403`), and integrates `?userId=` shortcuts directly from `InventoryDetails`, `RequestDetails`, and `TransactionDetails`.
- **Activity Feed (`ActivityFeed.jsx`, `activityService.js`):** Queries `GET /api/activities` (scoped strictly to the authenticated user), supports `ACTIVITY_TYPES` filtering and pagination, subscribes to live `activity:new` events, and links entities safely using `resolveRelatedEntityLink`.

## Phase 10 Transactions, Fulfillment Tracking & Stock Settlement

- **Transaction Creation (`CreateTransactionModal`):** Only `Buyer Confirmed` purchase requests can initialize a transaction (`POST /api/transactions`). Duplicate creation is blocked (`409 Conflict`). Manual B2B pickup/delivery tracking is used; no online payment processing is simulated.
- **Seller Fulfillment (`SellerTransactions.jsx`, `UpdateFulfillmentModal.jsx`):** Restricts seller transitions strictly to backend `SELLER_TRANSITIONS` (`Confirmed` → `Preparing` → `Ready for Pickup` → `Dispatched` → `Delivered`).
- **Buyer Completion & Stock Settlement (`BuyerTransactions.jsx`, `TransactionDetails.jsx`):** Buyers confirm delivery on `Ready for Pickup`, `Dispatched`, or `Delivered` transactions (`PATCH /api/transactions/:id/confirm-delivery`), atomically settling reserved stock and crediting split-fulfillment `BuyerRequirement` totals.
- **Pre-Dispatch Cancellation:** Available to buyer or seller only in `Confirmed`, `Preparing`, or `Ready for Pickup` (`PATCH /api/transactions/:id/cancel`), releasing reserved stock back to available inventory.

## Phase 9 Multi-Seller Requests, Offer Comparison & Price Negotiation

- **Send Independent Requests (`SendRequestModal`):** Buyers send independent requests from `MatchingResults` or `InventoryDetails` (`POST /api/requests`). Sending never reserves stock; duplicate active `(buyer, inventory, requirement)` requests return `409 Conflict`.
- **Buyer Sent Requests & Offer Comparison (`/requests/sent`, `/requests/requirement/:requirementId/offers`):** Buyers track statuses (`Pending`, `Counter Offered`, `Accepted`, `Buyer Confirmed`, `Rejected`, `Cancelled`, `Expired`, `Completed`), compare seller offers side-by-side, respond to counteroffers (`accept-counteroffer`, `reject-counteroffer`), confirm reservations before expiry (`confirm`), and cancel (`cancel`). Rejecting one seller never affects competing offers.
- **Seller Received Requests (`/requests/received`):** Sellers review incoming requests, atomically reserve stock on `accept` (`PATCH /api/requests/:id/accept`), submit price/quantity counteroffers (`counteroffer` without reserving), or decline (`reject`).
- **Negotiation & Reservation Tracking (`/requests/:id`):** Displays chronological `negotiationHistory`, seller vs. buyer vs. system roles, and live `ReservationCountdown` backed by `GET /api/requests/:id/reservation-status` (lazy expiry sync).

## Phase 8 Buyer Requirements & Rule-Based Matching

- **Requirement Management (`/requirements`, `/requirements/new`, `/requirements/:id`, `/requirements/:id/edit`):** Restricted to `buyer` and `both` member accounts. Supports creating requirements (`targetPrice` or `maximumBudget`), searching/filtering/sorting/pagination, closing requirements, and deleting zero-fulfillment requirements.
- **Deterministic Rule-Based Matching (`/matching/requirement/:requirementId`):** Calls `GET /api/matching/requirement/:requirementId` (read-only; never reserves stock). Displays backend 0–100 scores, 7 weighted criteria (`productSimilarity`, `category`, `quantity`, `price`, `location`, `condition`, `expiry`), explanation sentences, `alternativeSellersCount`, and suggested multi-seller `fulfillmentPlan.suggestedSplit`.
- **Reverse Matching for Sellers (`/matching/inventory/:inventoryId`):** Calls `GET /api/matching/inventory/:inventoryId` (owner seller only) to show compatible open buyer requirements without exposing sensitive buyer data.

## Phase 7 Buyer Dashboard & Marketplace

- **Buyer Dashboard (`/buyer/dashboard`, and `/dashboard` for `buyer` accounts):** Fetches `GET /api/dashboard/buyer`, `GET /api/requirements`, and `GET /api/transactions/buyer` to display active requirements, fulfillment progress bars, pending/accepted/confirmed purchase requests, Recharts request-stage breakdown, active transactions, completed purchases & spend, and recent notifications/activity. Dual-capability (`both`) members get one-click switching between Buyer and Seller dashboards.
- **Surplus Marketplace (`/marketplace`):** Fetches live listings via `GET /api/inventory` with search (`productName`/`description`/`category`), category, pickup location, condition, availability status (`Available` / `Partially Reserved`), price range (`minPrice`/`maxPrice`), minimum unreserved quantity (`minQuantity`), sorting, and pagination.
- **Buyer Inventory Details (`/inventory/:id`):** Displays full images, pricing, stock availability (`available`, `reserved`, `unreserved`), seller profile & ratings, unavailable-listing notices, and Phase 8–9 requirement/request workflow links without fabricating checkout actions.
- **Role Restrictions:** `buyer` and `both` members can access `/buyer/dashboard`; `seller`-only accounts are restricted by `ProtectedRoute` and backend `authorizeTradingCapability('buyer')` (`403 Forbidden`).

## Phase 6 Seller Dashboard & Inventory Management

- **Seller Dashboard (`/dashboard` & `/seller/dashboard`):** Fetches `GET /api/dashboard/seller` to display real MongoDB totals (listings, unreserved/reserved stock, pending requests, completed revenue), configured stock alerts (low stock, expiring soon, expired, overstock), a Recharts category bar chart, and recent inventory activity.
- **Seller Inventory CRUD:**
  - `GET /api/inventory/my-listings` via [MyInventory.jsx](file:///c:/Users/Shwetha/Downloads/SurplusSync/frontend/src/pages/MyInventory.jsx) with search, category, status filtering, sorting (`newest`, `oldest`, `price_asc`, `price_desc`, `quantity_desc`, `expiry_asc`), pagination, visibility toggle (`Available`/`Inactive`), and confirmed deletion.
  - `POST /api/inventory` via [AddInventory.jsx](file:///c:/Users/Shwetha/Downloads/SurplusSync/frontend/src/pages/AddInventory.jsx) with `multipart/form-data` support for up to 5 JPEG/PNG/WebP images (`<= 5 MB` each).
  - `GET /api/inventory/:id` and `PUT /api/inventory/:id` via [InventoryDetails.jsx](file:///c:/Users/Shwetha/Downloads/SurplusSync/frontend/src/pages/InventoryDetails.jsx) and [EditInventory.jsx](file:///c:/Users/Shwetha/Downloads/SurplusSync/frontend/src/pages/EditInventory.jsx) with client/server ownership checks and Cloudinary image replacement/removal (`removeImagePublicIds`).
- **Role Restrictions:** `seller` and `both` member accounts have full seller access; `buyer`-only accounts are blocked both in the UI (`ProtectedRoute`) and on the Express backend (`403 Forbidden`).

## Phase 5 Authentication, Protected Routes & RBAC

- **Session Persistence (`AuthContext`):** Restores user state on startup via a single deduplicated `GET /api/auth/me` request using the Backend `HttpOnly` cookie (`token`). Sensitive tokens or passwords are never stored in `localStorage` or `sessionStorage`. Expired runtime sessions (`401`) clear client auth state cleanly.
- **Route Guards:**
  - `ProtectedRoute`: Shows a loading screen while `isLoading` is true, redirects unauthenticated visitors to `/login` (preserving `state.from`), and enforces `allowedRoles` (`member`, `admin`) plus `requiredCapability` (`buyer`, `seller`, `any`).
  - `GuestRoute`: Redirects signed-in users away from `/login` and `/register` to their saved destination or default workspace (`/dashboard` for members, `/admin` for admins).
- **Role-Based Navigation:** `Sidebar` and `Navbar` dynamically render routes permitted for the signed-in account's `role` and `tradingRole` (`buyer`, `seller`, `both`) and provide a working logout flow. Backend authorization remains the authoritative security boundary.

## Setup & Installation

1. **Navigate to the frontend folder:**
   ```bash
   cd frontend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env` (never commit `.env` or add private secrets to `VITE_*` variables):
   ```bash
   cp .env.example .env
   ```
   Variables:
   - `VITE_API_URL` — Backend REST API base URL (default `http://localhost:3000/api`)
   - `VITE_SOCKET_URL` — Backend Socket.IO URL (default `http://localhost:3000`)
   - `VITE_MAINTENANCE_NOTICE` — Optional maintenance notice displayed in `SystemBanner`

4. **Start the SurplusSync Backend (in a separate terminal):**
   ```bash
   cd ../Backend
   npm run dev
   ```

5. **Start the Vite development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`.

6. **Build for verification:**
   ```bash
   npm run build
   ```

## Git Workflow (Do Not Commit Secrets or `node_modules`)

```bash
git status
git add frontend/
git commit -m "feat(frontend): implement Phase 14 admin console, user management, review moderation, and audit logs"
```
