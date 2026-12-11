# SurplusSync Backend — Frontend Integration Guide

This document describes the HTTP REST API, authentication behavior, error format, statuses, and real-time Socket.IO contract for the separately developed React frontend. It is updated at the completion of each development phase.

---

## Base Configuration

- **Base URL (local development):** `http://localhost:3000/api`
- **Allowed Origin:** Configured via `CLIENT_URL` (default `http://localhost:5173`)
- **Credentials:** `credentials: true` is enabled on CORS. The frontend must send `withCredentials: true` (Axios) or `credentials: 'include'` (Fetch) so HttpOnly authentication cookies are included on every request.

---

## Standard Response & Error Format

### Success Response
```json
{
  "success": true,
  "message": "Human-readable description",
  "data": {}
}
```

### Error Response
```json
{
  "success": false,
  "message": "Human-readable error message",
  "errors": [
    {
      "field": "fieldName",
      "message": "Validation detail"
    }
  ]
}
```
> Note: `errors` is included on validation failures (HTTP `400`). Internal stack traces are never returned when `NODE_ENV=production`.

### Common HTTP Status Codes
- `200 OK` — Request succeeded
- `201 Created` — Resource created
- `400 Bad Request` — Validation error, malformed JSON, or invalid ObjectId
- `401 Unauthorized` — Missing, invalid, or expired authentication token
- `403 Forbidden` — Authenticated user lacks role/ownership permission, deactivated account, or disallowed CORS origin
- `404 Not Found` — Route or resource does not exist
- `409 Conflict` — Duplicate record (e.g., duplicate email or duplicate active request)
- `429 Too Many Requests` — Rate limit exceeded
- `500 Internal Server Error` — Unexpected server error
- `503 Service Unavailable` — Database or external dependency unavailable

---

## Authentication & User Roles

### Cookie Configuration
- Cookie name: `token`
- **Development (`NODE_ENV=development`):** `httpOnly: true`, `secure: false`, `sameSite: 'lax'`, `maxAge: 7 days`
- **Production (`NODE_ENV=production`):** `httpOnly: true`, `secure: true` (HTTPS only), `sameSite` configurable via `COOKIE_SAME_SITE` (default `'none'`)
- The backend reads the JWT from the `token` HttpOnly cookie first, and also accepts `Authorization: Bearer <token>` if supplied.

### User Roles & Trading Capabilities
- **Account Roles (`user.role`):**
  - `member`: Standard business account (assigned automatically on registration).
  - `admin`: Platform administrator (created only via controlled CLI script `npm run create-admin`, never via public registration).
- **Trading Capabilities (`user.tradingRole`):**
  - `buyer`: Can post requirements, send purchase requests, manage watchlist, etc.
  - `seller`: Can create and manage surplus inventory listings and respond to requests.
  - `both` (default): Can buy and sell within a single business account without creating duplicate accounts.

---

## Phase 1 Endpoints

### Health Check
- **Method & Path:** `GET /api/health`
- **Auth Required:** No
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "SurplusSync API is running and connected to MongoDB",
  "data": {
    "service": "surplussync-backend",
    "environment": "development",
    "database": "connected",
    "timestamp": "2026-12-11T03:45:00.000Z"
  }
}
```

---

## Phase 2 Endpoints — Authentication (`/api/auth`)

### 1. Register Business Account
- **Method & Path:** `POST /api/auth/register`
- **Auth Required:** No (sets `token` HttpOnly cookie on success; always creates `role: "member"`)
- **Request Body:**
```json
{
  "businessName": "Acme Packaging Pvt Ltd",
  "ownerName": "Asha Verma",
  "email": "asha@acmepackaging.com",
  "password": "Password123!",
  "phone": "+91-9876543210",
  "businessCategory": "Packaging & Containers",
  "location": "Bengaluru",
  "address": "Plot 42, Peenya Industrial Area, Bengaluru",
  "tradingRole": "both",
  "description": "Manufacturer of corrugated boxes and stretch film"
}
```
  > `tradingRole` (`"buyer"`, `"seller"`, `"both"`) and `description` are optional (`tradingRole` defaults to `"both"`).
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Business account registered successfully",
  "data": {
    "user": {
      "_id": "6759...",
      "businessName": "Acme Packaging Pvt Ltd",
      "ownerName": "Asha Verma",
      "email": "asha@acmepackaging.com",
      "phone": "+91-9876543210",
      "businessCategory": "Packaging & Containers",
      "location": "Bengaluru",
      "address": "Plot 42, Peenya Industrial Area, Bengaluru",
      "role": "member",
      "tradingRole": "both",
      "description": "Manufacturer of corrugated boxes and stretch film",
      "logo": { "url": "", "publicId": "" },
      "isActive": true,
      "averageRating": 0,
      "totalReviews": 0,
      "completedTradesCount": 0,
      "watchlist": [],
      "createdAt": "2026-12-11T04:00:00.000Z",
      "updatedAt": "2026-12-11T04:00:00.000Z"
    }
  }
}
```
- **Error Responses:** `400` (validation failed), `409` (email already exists), `429` (rate limit).

### 2. Login
- **Method & Path:** `POST /api/auth/login`
- **Auth Required:** No (sets `token` HttpOnly cookie on success)
- **Request Body:**
```json
{
  "email": "asha@acmepackaging.com",
  "password": "Password123!"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Logged in successfully",
  "data": {
    "user": { "...": "user object without password" }
  }
}
```
- **Error Responses:** `400` (validation failed), `401` (invalid email or password), `403` (account deactivated), `429` (rate limit).

### 3. Logout
- **Method & Path:** `POST /api/auth/logout`
- **Auth Required:** No (clears `token` cookie)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Logged out successfully",
  "data": null
}
```

### 4. Get Current Authenticated User
- **Method & Path:** `GET /api/auth/me`
- **Auth Required:** Yes (`token` HttpOnly cookie or `Authorization: Bearer <token>`)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Current user fetched successfully",
  "data": {
    "user": { "...": "authenticated user object without password" }
  }
}
```
- **Error Responses:** `401` (not logged in / invalid or expired token), `403` (account deactivated).

---

*Upcoming sections (Requirements, Matching, Requests, Transactions, AI, Socket.IO, Dashboards, Admin) will be added as each corresponding phase is implemented and verified.*

---

## Phase 3 Endpoints — Business Profiles & Inventory Management

### Image Upload Rules (Multer & Cloudinary)
- **Content-Type:** `multipart/form-data` (required when uploading images; JSON is also accepted when no images are attached).
- **Allowed Formats:** JPEG, PNG, WebP (validated by both MIME type and binary file signature/magic bytes).
- **Maximum Size:** `5 MB` per image file.
- **Logo Field Name:** `logo` (single file on `PUT /api/users/profile`).
- **Inventory Images Field Name:** `images` (up to `5` files on `POST /api/inventory` and `PUT /api/inventory/:id`).
- **Stored Image Object:** `{ "url": "https://res.cloudinary.com/...", "publicId": "surplussync/..." }`.

---

## Business Profile Endpoints (`/api/users`)

### 1. View Own Profile & Trade Statistics
- **Method & Path:** `GET /api/users/profile`
- **Auth Required:** Yes
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Business profile fetched successfully",
  "data": {
    "user": { "...": "authenticated user profile" },
    "stats": {
      "completedTradesCount": 0,
      "averageRating": 0,
      "totalReviews": 0,
      "activeListingsCount": 3
    }
  }
}
```

### 2. Update Own Business Profile (and Optional Logo)
- **Method & Path:** `PUT /api/users/profile`
- **Auth Required:** Yes
- **Request Body (`application/json` or `multipart/form-data`):**
  - Optional text fields: `businessName`, `ownerName`, `phone`, `businessCategory`, `location`, `address`, `tradingRole` (`"buyer" | "seller" | "both"`), `description`.
  - Optional file field: `logo` (JPEG/PNG/WebP, max 5 MB). Uploading a new logo replaces and deletes the previous Cloudinary logo.
- **Success Response (`200 OK`):** `{ "success": true, "message": "Business profile updated successfully", "data": { "user": { ... } } }`

### 3. Deactivate Own Business Profile
- **Method & Path:** `DELETE /api/users/profile`
- **Auth Required:** Yes
- **Behavior:** Marks account inactive (`isActive: false`), marks `Available` listings `Inactive`, and clears the `token` cookie. Fails with `400` if the business has active reserved stock.
- **Success Response (`200 OK`):** `{ "success": true, "message": "Business profile deactivated successfully", "data": null }`

### 4. View Public Business Profile
- **Method & Path:** `GET /api/users/:id`
- **Auth Required:** No
- **Success Response (`200 OK`):** Returns public business metadata (`businessName`, `ownerName`, `businessCategory`, `location`, `address`, `tradingRole`, `description`, `logo`, `averageRating`, `totalReviews`, `completedTradesCount`) and `stats`.
- **Error Responses:** `400` (invalid ID), `404` (business not found or inactive).

---

## Inventory Endpoints (`/api/inventory`)

### Inventory Enums
- **Conditions (`condition`):** `New`, `Like New`, `Good`, `Fair`, `Refurbished`, `Near Expiry`
- **Statuses (`status`):** `Available`, `Partially Reserved`, `Reserved`, `Sold`, `Expired`, `Inactive`
- **Stock Semantics:** `availableQuantity` is total unsold stock on hand; `reservedQuantity` is stock currently locked by accepted requests; virtual `unreservedQuantity = availableQuantity - reservedQuantity`. `availableQuantity` can never be less than `reservedQuantity`.

### 1. Create Inventory Listing
- **Method & Path:** `POST /api/inventory`
- **Auth Required:** Yes (`role: "member"`, `tradingRole: "seller"` or `"both"`)
- **Request Body (`multipart/form-data` or `application/json`):**
  - `productName` (string, required)
  - `description` (string, min 10 chars, required)
  - `category` (string, required)
  - `availableQuantity` (number > 0, required)
  - `unit` (string, required, e.g. `"kg"`, `"units"`, `"boxes"`)
  - `originalPrice` (number >= 0, required)
  - `sellingPrice` (number > 0, required)
  - `condition` (enum, required)
  - `pickupLocation` (string, required)
  - `manufacturingDate` (ISO date, optional)
  - `expiryDate` (ISO date > manufacturingDate & future date, optional)
  - `images` (up to 5 image files, optional)
- **Success Response (`201 Created`):** `{ "success": true, "message": "Inventory listing created successfully", "data": { "inventory": { ... } } }`

### 2. Browse & Search Available Inventory
- **Method & Path:** `GET /api/inventory`
- **Auth Required:** No (buyers & members)
- **Query Parameters:**
  - `search` — matches `productName`, `description`, or `category`
  - `category` — exact category match (case-insensitive)
  - `location` — partial match on `pickupLocation` (case-insensitive)
  - `condition` — exact condition enum
  - `status` — defaults to `Available` and `Partially Reserved`
  - `minPrice`, `maxPrice` — filters `sellingPrice`
  - `minQuantity` — filters `unreservedQuantity >= minQuantity`
  - `sortBy` — `newest` (default), `oldest`, `price_asc`, `price_desc`, `quantity_desc`, `expiry_asc`
  - `page` (default `1`), `limit` (default `10`, max `50`)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Inventory listings fetched successfully",
  "data": {
    "items": [ { "...": "inventory document with populated seller" } ],
    "pagination": {
      "total": 24,
      "page": 1,
      "limit": 10,
      "totalPages": 3
    }
  }
}
```

### 3. Get Seller's Own Inventory Listings
- **Method & Path:** `GET /api/inventory/my-listings`
- **Auth Required:** Yes (`role: "member"`, `tradingRole: "seller"` or `"both"`)
- **Query Parameters:** `search`, `category`, `status`, `sortBy`, `page`, `limit`
- **Success Response (`200 OK`):** Same `{ items, pagination }` shape scoped to the authenticated seller.

### 4. Get Single Inventory Listing
- **Method & Path:** `GET /api/inventory/:id`
- **Auth Required:** No
- **Success Response (`200 OK`):** `{ "success": true, "message": "Inventory listing fetched successfully", "data": { "inventory": { ... } } }`

### 5. Update Inventory Listing
- **Method & Path:** `PUT /api/inventory/:id`
- **Auth Required:** Yes (listing owner seller only)
- **Request Body (`multipart/form-data` or `application/json`):** Any updatable inventory fields, `status` (`"Available"` or `"Inactive"`), `removeImagePublicIds` (array or comma/JSON string of Cloudinary public IDs to delete), and optional new `images` files (total images <= 5).
- **Rules:** Returns `403` if caller is not the listing owner; returns `400` if `availableQuantity < reservedQuantity`.

### 6. Delete Inventory Listing
- **Method & Path:** `DELETE /api/inventory/:id`
- **Auth Required:** Yes (listing owner seller only)
- **Rules:** Deletes listing and its Cloudinary images. Returns `403` if not owner, `400` if `reservedQuantity > 0`.
- **Success Response (`200 OK`):** `{ "success": true, "message": "Inventory listing deleted successfully", "data": null }`

---

## Phase 4 Endpoints — Buyer Requirements & Rule-Based Matching

### Buyer Requirement Statuses
- `Open`, `Partially Fulfilled`, `Fulfilled`, `Closed`, `Expired`

### 1. Create Buyer Requirement
- **Method & Path:** `POST /api/requirements`
- **Auth Required:** Yes (`role: "member"`, `tradingRole: "buyer"` or `"both"`)
- **Request Body:**
```json
{
  "productName": "Corrugated Shipping Boxes",
  "category": "Packaging",
  "description": "Need 5-ply corrugated shipping boxes for warehouse dispatch",
  "requiredQuantity": 200,
  "unit": "boxes",
  "targetPrice": 30,
  "maximumBudget": 6000,
  "preferredLocation": "Bengaluru",
  "maxDistanceKm": 150,
  "minimumCondition": "Good",
  "requiredByDate": "2027-02-01T00:00:00.000Z"
}
```
  > Provide `targetPrice` (per unit), `maximumBudget` (total), or both; if one is omitted, the backend computes it automatically.
- **Success Response (`201 Created`):** `{ "success": true, "message": "Buyer requirement created successfully", "data": { "requirement": { ... } } }`

### 2. List Own Buyer Requirements
- **Method & Path:** `GET /api/requirements` (alias: `GET /api/requirements/my-requirements`)
- **Auth Required:** Yes (buyer/both; strictly scoped to the authenticated buyer)
- **Query Parameters:** `search`, `category`, `status`, `sortBy` (`newest`, `oldest`, `date_asc`), `page`, `limit`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "items": [...], "pagination": { ... } } }`

### 3. Get Single Buyer Requirement
- **Method & Path:** `GET /api/requirements/:id`
- **Auth Required:** Yes (owner buyer only; returns `403` for other buyers)

### 4. Update or Close Buyer Requirement
- **Method & Path:** `PUT /api/requirements/:id`
- **Auth Required:** Yes (owner buyer only; set `status: "Closed"` to close)
- **Rules:** Cannot lower `requiredQuantity` below `fulfilledQuantity`, and cannot modify `Fulfilled` requirements.

### 5. Delete Buyer Requirement
- **Method & Path:** `DELETE /api/requirements/:id`
- **Auth Required:** Yes (owner buyer only; blocked with `400` if `fulfilledQuantity > 0`)

---

## Intelligent Rule-Based Matching (`/api/matching`)

> **Important:** Matching is a transparent, deterministic rule-based scoring system (not an external AI/ML model). Running matching is strictly read-only and never reserves or deducts inventory stock.

### Scoring Breakdown (0 to 100 Points)
| Factor | Max Weight | Evaluation Rule |
| --- | --- | --- |
| Product Name & Description Similarity | 25 | Substring & token keyword overlap between product name/description |
| Category Compatibility | 15 | Exact match (15), related substring (9), partial token overlap (7.5) |
| Available Quantity | 20 | Full fulfillment (`unreservedQuantity >= remainingQuantity`) = 20; partial scaled proportionally |
| Price Compatibility | 20 | `sellingPrice <= targetPrice` = 20; up to +15% = 14; up to +35% = 7 |
| Location Compatibility | 10 | Exact location = 10; city/region overlap = 8; wide distance tolerance = 4 |
| Condition Suitability | 5 | Meets or exceeds `minimumCondition` = 5; one tier below = 2 |
| Expiry Date Suitability | 5 | Non-perishable or >30 days after `requiredByDate` = 5; before `requiredByDate` = 0 |

### 1. Find Matching Inventory for a Requirement
- **Method & Path:** `GET /api/matching/requirement/:requirementId` (alias: `GET /api/matching/:requirementId`)
- **Auth Required:** Yes (owner buyer only; returns `403` for other users)
- **Query Parameters:** `minScore` (default `15`), `location`, `maxPrice`, `fulfillmentType` (`all` | `Full` | `Partial`), `sortBy` (`score_desc` | `price_asc` | `price_desc` | `quantity_desc`), `page`, `limit`
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Matching inventory listings calculated successfully",
  "data": {
    "requirement": { "_id": "...", "requiredQuantity": 200, "remainingQuantity": 200 },
    "weights": { "productSimilarity": 25, "category": 15, "quantity": 20, "price": 20, "location": 10, "condition": 5, "expiry": 5 },
    "fulfillmentPlan": {
      "requiredQuantity": 200,
      "isFullySatisfiableBySingleSeller": false,
      "canFulfillCombined": true,
      "totalAvailableAcrossMatches": 220,
      "unfulfilledGap": 0,
      "suggestedSplit": [
        { "inventoryId": "...", "sellerName": "Seller A", "allocatedQuantity": 120, "sellingPrice": 28, "matchScore": 91 },
        { "inventoryId": "...", "sellerName": "Seller B", "allocatedQuantity": 80, "sellingPrice": 29, "matchScore": 87 }
      ],
      "alternativeSellersCount": 1
    },
    "matches": [
      {
        "inventory": { "...": "inventory document" },
        "seller": { "...": "seller summary" },
        "availableQuantity": 120,
        "sellingPrice": 28,
        "location": "Bengaluru",
        "matchScore": 91,
        "matchPercentage": 91,
        "fulfillmentType": "Partial",
        "fulfillableQuantity": 120,
        "shortfallQuantity": 80,
        "scoreBreakdown": { "productSimilarity": 25, "category": 15, "quantity": 12, "price": 20, "location": 10, "condition": 5, "expiry": 4 },
        "explanation": [ "Product name closely matches ...", "Supports partial fulfillment..." ]
      }
    ],
    "pagination": { "total": 2, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 2. Find Matching Requirements for Seller Inventory
- **Method & Path:** `GET /api/matching/inventory/:inventoryId`
- **Auth Required:** Yes (owner seller only; returns non-sensitive open requirement summaries)

---

## Phase 5 Endpoints — Purchase Requests, Negotiation & Stock Reservation (`/api/requests`)

### Request Statuses & Lifecycle
- **Statuses:** `Pending`, `Accepted`, `Rejected`, `Counter Offered`, `Buyer Confirmed`, `Cancelled`, `Expired`, `Completed`
- **Stock Reservation Rules:**
  - Creating a purchase request (`POST /api/requests`) or submitting a counteroffer (`PATCH /api/requests/:id/counteroffer`) **never** reserves or reduces inventory stock.
  - Stock is atomically reserved (`reservedQuantity += quantity`) **only** when a seller accepts a request (`accept`) or when a buyer accepts a seller's counteroffer (`accept-counteroffer`).
  - Simultaneous acceptance attempts against limited stock use atomic conditional MongoDB updates (`$expr` check on `availableQuantity - reservedQuantity >= qty`), preventing overselling (`409 Conflict` if insufficient stock).
  - Standalone MongoDB deployments execute via atomic conditional updates + compensating rollback; replica-set deployments additionally wrap operations in MongoDB multi-document transactions.
  - Rejecting one seller's request never cancels or affects other independent seller requests.

### 1. Send Purchase Request
- **Method & Path:** `POST /api/requests`
- **Auth Required:** Yes (`role: "member"`, `tradingRole: "buyer"` or `"both"`)
- **Request Body:**
```json
{
  "inventoryId": "6759...",
  "requirementId": "675a...",
  "requestedQuantity": 120,
  "proposedPrice": 28,
  "message": "Can pick up within 3 days"
}
```
  > `requirementId` is optional (omit or `null` for direct listing inquiries). Duplicate active requests for the same `(buyer, inventory, requirement)` return `409 Conflict`.
- **Success Response (`201 Created`):** `{ "success": true, "message": "Purchase request sent successfully", "data": { "request": { ... } } }`

### 2. View Sent Requests (Buyer)
- **Method & Path:** `GET /api/requests/sent`
- **Auth Required:** Yes (buyer/both)
- **Query Parameters:** `status`, `requirementId`, `inventoryId`, `page`, `limit`

### 3. View Received Requests (Seller)
- **Method & Path:** `GET /api/requests/received`
- **Auth Required:** Yes (seller/both)
- **Query Parameters:** `status`, `inventoryId`, `page`, `limit`

### 4. Compare Seller Offers for a Requirement
- **Method & Path:** `GET /api/requests/requirement/:requirementId/offers`
- **Auth Required:** Yes (requirement owner buyer only)
- **Success Response (`200 OK`):** Returns `requirement`, `comparisonSummary` (`totalRequests`, `acceptedCount`, `counterOfferedCount`, `pendingCount`, `rejectedCount`, `acceptedTotalQuantity`, `remainingNeededAfterAccepted`, `bestAcceptedOfferPrice`, `bestOverallOfferPrice`), and sorted `offers`.

### 5. View Single Purchase Request
- **Method & Path:** `GET /api/requests/:id`
- **Auth Required:** Yes (request `buyer` or `seller` only; `403` otherwise)

### 6. Seller Accepts Request (Reserves Stock Atomically)
- **Method & Path:** `PATCH /api/requests/:id/accept` (alias: `PUT /api/requests/:id/accept`)
- **Auth Required:** Yes (intended seller only)
- **Request Body:** `{ "message": "Optional confirmation note" }`
- **Behavior:** Reserves `requestedQuantity` atomically, sets `reservationExpiresAt`, transitions status to `Accepted`, and appends to `negotiationHistory`. Returns `409` if already accepted or stock is insufficient.

### 7. Seller Rejects Request
- **Method & Path:** `PATCH /api/requests/:id/reject` (alias: `PUT /api/requests/:id/reject`)
- **Auth Required:** Yes (intended seller only)
- **Request Body:** `{ "message": "Optional rejection reason" }`
- **Behavior:** Transitions only this request to `Rejected`; never affects other seller requests.

### 8. Seller Submits Counteroffer
- **Method & Path:** `PATCH /api/requests/:id/counteroffer` (alias: `PUT /api/requests/:id/counter`)
- **Auth Required:** Yes (intended seller only)
- **Request Body:**
```json
{
  "counterOfferPrice": 32,
  "counterOfferQuantity": 100,
  "message": "Best price for 100 units"
}
```
  > `counterOfferQuantity` is optional (defaults to `requestedQuantity`). Does not reserve stock.

### 9. Buyer Accepts Counteroffer (Reserves Stock Atomically)
- **Method & Path:** `PATCH /api/requests/:id/accept-counteroffer` (alias: `PUT /api/requests/:id/accept-counteroffer`)
- **Auth Required:** Yes (requesting buyer only)
- **Request Body:** `{ "message": "Optional note" }`
- **Behavior:** Atomically reserves `counterOfferQuantity || requestedQuantity` at `counterOfferPrice` and transitions status to `Accepted`. Returns `409` if stock is insufficient.

### 10. Buyer Rejects Counteroffer
- **Method & Path:** `PATCH /api/requests/:id/reject-counteroffer` (alias: `PUT /api/requests/:id/reject-counteroffer`)
- **Auth Required:** Yes (requesting buyer only)

### 11. Buyer Cancels Request (Releases Reserved Stock if Accepted)
- **Method & Path:** `PATCH /api/requests/:id/cancel` (alias: `PUT /api/requests/:id/cancel`)
- **Auth Required:** Yes (requesting buyer only)
- **Behavior:** Transitions `Pending`, `Counter Offered`, or `Accepted` requests to `Cancelled` and atomically releases any reserved stock back to the listing exactly once.

---

## Phase 6 Endpoints — Reservation Confirmation, Expiration & Concurrency Control

### Reservation Lifecycle & Configuration
- **Configuration:** `RESERVATION_EXPIRY_MINUTES` (default `30`) controls how long an `Accepted` reservation stays valid waiting for buyer confirmation; `RESERVATION_CHECK_INTERVAL_MS` (default `60000`) sets the periodic expiry sweep interval.
- **Lifecycle:**
  1. **Request Sent (`Pending`) / Counteroffer (`Counter Offered`):** Zero stock reserved.
  2. **Seller Accepts / Buyer Accepts Counteroffer (`Accepted`):** Requested quantity is atomically reserved (`reservedQuantity += qty`) and `reservationExpiresAt` is set.
  3. **Buyer Confirms Before Expiry (`Buyer Confirmed`):** Retains reserved stock for transaction completion (Phase 7). Confirmation is idempotent and does **not** reserve stock twice.
  4. **Unconfirmed Reservation Expires (`Expired`):** The periodic scheduler (plus startup catch-up sweep and lazy status checks) atomically transitions overdue `Accepted` requests to `Expired` and releases reserved stock back to `Available`/`Partially Reserved` exactly once.
  5. **Buyer Cancels Before Confirmation (`Cancelled`):** Releases reserved stock back to the listing exactly once.
- **Safety Guarantees:** Conditional atomic `findOneAndUpdate` guards prevent concurrent confirmation, cancellation, and expiration from releasing stock twice or expiring already-confirmed reservations.

### 12. Buyer Confirms Accepted Reservation
- **Method & Path:** `PATCH /api/requests/:id/confirm` (alias: `PUT /api/requests/:id/confirm`)
- **Auth Required:** Yes (requesting buyer only)
- **Request Body:** `{ "message": "Optional confirmation note" }`
- **Success Response (`200 OK`):** `{ "success": true, "message": "Reservation confirmed successfully", "data": { "request": { "...": "status: Buyer Confirmed" } } }`
- **Error Responses:** `400` (not Accepted/Cancelled/Rejected), `403` (not requesting buyer), `409` (reservation already expired — stock released).

### 13. Get Live Reservation Status
- **Method & Path:** `GET /api/requests/:id/reservation-status`
- **Auth Required:** Yes (request buyer or seller only)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Reservation status fetched successfully",
  "data": {
    "requestId": "6759...",
    "status": "Accepted",
    "reservedStockQuantity": 80,
    "reservationExpiresAt": "2026-12-11T05:00:00.000Z",
    "confirmedAt": null,
    "expiredAt": null,
    "isReserved": true,
    "isConfirmed": false,
    "isExpired": false,
    "remainingSeconds": 1742,
    "inventory": {
      "_id": "6758...",
      "productName": "Corrugated Boxes",
      "availableQuantity": 100,
      "reservedQuantity": 80,
      "unit": "boxes",
      "status": "Partially Reserved"
    }
  }
}
```

---

## Phase 7 Endpoints — Transactions & Split Fulfillment (`/api/transactions`)

### Transaction Statuses & Workflow
- **Statuses:** `Confirmed`, `Preparing`, `Ready for Pickup`, `Dispatched`, `Delivered`, `Completed`, `Cancelled`
- **Notice:** SurplusSync uses manual B2B fulfillment confirmation; no online payment processing is simulated or performed.
- **Allowed Seller Transitions:**
  - `Confirmed` → `Preparing` or `Ready for Pickup`
  - `Preparing` → `Ready for Pickup` or `Dispatched`
  - `Ready for Pickup` → `Dispatched` or `Delivered`
  - `Dispatched` → `Delivered`
- **Buyer Completion (`confirm-delivery` / `complete`):** Allowed when status is `Ready for Pickup`, `Dispatched`, or `Delivered`. Atomically deducts `quantity` from both `availableQuantity` and `reservedQuantity` once (`stockSettled: true`), marks the linked `PurchaseRequest` as `Completed`, credits `fulfilledQuantity` / `remainingQuantity` / `sellerContributions` on the linked `BuyerRequirement`, and increments `completedTradesCount`.
- **Cancellation (`cancel`):** Allowed before dispatch (`Confirmed`, `Preparing`, `Ready for Pickup`) by buyer or seller; releases reserved stock back to available inventory once.

### 1. Create Transaction from Buyer Confirmed Request
- **Method & Path:** `POST /api/transactions`
- **Auth Required:** Yes (buyer or seller of the `Buyer Confirmed` purchase request)
- **Request Body:**
```json
{
  "purchaseRequestId": "6759...",
  "pickupDetails": {
    "location": "Peenya Industrial Area, Bengaluru",
    "instructions": "Gate 3 loading dock",
    "scheduledDate": "2026-12-20T10:00:00.000Z"
  }
}
```
- **Success Response (`201 Created`):** `{ "success": true, "message": "Transaction created successfully", "data": { "transaction": { ... } } }`
- **Error Responses:** `400` (request is not `Buyer Confirmed`), `403` (not participant), `404` (request not found), `409` (transaction already exists for this request).

### 2. List Transactions
- **All My Transactions:** `GET /api/transactions` (query: `role=buyer|seller`, `status`, `page`, `limit`)
- **Buyer Transactions:** `GET /api/transactions/buyer`
- **Seller Transactions:** `GET /api/transactions/seller`

### 3. Split-Fulfillment Transactions for a Requirement
- **Method & Path:** `GET /api/transactions/requirement/:requirementId`
- **Auth Required:** Yes (requirement owner buyer only)
- **Success Response (`200 OK`):** Returns `requirement` (with `fulfilledQuantity`, `remainingQuantity`, `status`, `sellerContributions`), `summary`, and `transactions`.

### 4. View Single Transaction
- **Method & Path:** `GET /api/transactions/:id`
- **Auth Required:** Yes (transaction buyer, seller, or admin)

### 5. Update Fulfillment Status (Seller)
- **Method & Path:** `PATCH /api/transactions/:id/status` (alias for ready: `PUT /api/transactions/:id/ready`)
- **Auth Required:** Yes (transaction seller only)
- **Request Body:** `{ "status": "Preparing", "note": "Packed on pallets", "pickupDetails": { ... } }`

### 6. Confirm Delivery & Complete Transaction (Buyer)
- **Method & Path:** `PATCH /api/transactions/:id/confirm-delivery` (alias: `PUT /api/transactions/:id/complete`)
- **Auth Required:** Yes (transaction buyer only)
- **Request Body:** `{ "note": "Received in good condition" }`
- **Behavior:** Idempotent; repeated calls return `200 OK` without double-deducting stock or double-crediting the requirement.

### 7. Cancel Eligible Transaction
- **Method & Path:** `PATCH /api/transactions/:id/cancel` (alias: `PUT /api/transactions/:id/cancel`)
- **Auth Required:** Yes (transaction buyer or seller; allowed in `Confirmed`, `Preparing`, or `Ready for Pickup`)

---

## Phase 8 Endpoints — Optional AI Assistant Proxy (`/api/ai`)

### Important Architecture & Security Rules
- **Optional & Advisory Only:** All AI features are completely optional. Core trading, rule-based matching (`/api/matching`), inventory, requests, reservations, and transactions work independently even if `AI_API_KEY` is not set or the AI provider is down.
- **No Auto-Mutation:** AI responses return `advisoryOnly: true` and never modify inventory prices, quantities, or buyer requirements without explicit user action through standard CRUD endpoints.
- **No Fake Fallback:** If `AI_API_KEY` is missing, AI endpoints return `503 Service Unavailable` with a clear message.
- **Security:** API keys live strictly in `Backend/.env`. All `/api/ai/*` routes require authentication (`401`), enforce trading-role permissions (`403`), validate prompt lengths (`max 2000` chars), and apply dedicated rate limiting (`429`).
- **Provider Configuration (`.env`):** Supports OpenAI-compatible Chat Completions URLs (default `https://api.openai.com/v1/chat/completions`, model `gpt-4o-mini`) or Google Gemini `generateContent` endpoints via `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_MAX_TOKENS`, and `AI_RATE_LIMIT_MAX`.

### 1. Improve Inventory Description
- **Method & Path:** `POST /api/ai/improve-description` (alias: `POST /api/ai/suggest-description`)
- **Auth Required:** Yes (`member` with `seller` or `both` capability)
- **Request Body:**
```json
{
  "productName": "Corrugated Shipping Boxes",
  "category": "Packaging",
  "condition": "New",
  "currentDescription": "Unused 5-ply corrugated boxes left over after seasonal packaging run.",
  "keyDetails": "Size 40x30x30cm, stacked on pallets"
}
```
- **Success Response (`200 OK`):** `{ "success": true, "data": { "improvedDescription": "...", "highlights": [...], "tips": [...], "model": "...", "advisoryOnly": true } }`

### 2. Suggest Inventory Category
- **Method & Path:** `POST /api/ai/suggest-category`
- **Auth Required:** Yes (`member` with `seller` or `both` capability)
- **Request Body:** `{ "productName": "HDPE Blue Drums", "description": "200L food-grade plastic storage drums unused in warehouse" }`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "primaryCategory": "...", "alternativeCategories": [...], "reasoning": "...", "advisoryOnly": true } }`

### 3. Summarize Inventory Listing
- **Method & Path:** `POST /api/ai/summarize-inventory`
- **Auth Required:** Yes (`member` with `seller` or `both` capability)
- **Request Body:** `{ "productName": "...", "description": "...", "category": "...", "condition": "...", "availableQuantity": 100, "unit": "boxes", "sellingPrice": 25 }`

### 4. Summarize Buyer Requirement
- **Method & Path:** `POST /api/ai/summarize-requirement`
- **Auth Required:** Yes (`member` with `buyer` or `both` capability)
- **Request Body:** `{ "productName": "Kraft Paper Rolls", "category": "Packaging", "description": "Need 120 GSM virgin kraft paper rolls for carton manufacturing", "requiredQuantity": 200, "unit": "rolls", "targetPrice": 480, "preferredLocation": "Chennai" }`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "summary": "...", "keySpecifications": [...], "sourcingChecklist": [...], "advisoryOnly": true } }`

### 5. Generate Structured Listing Suggestions
- **Method & Path:** `POST /api/ai/listing-suggestions`
- **Auth Required:** Yes (`member` with `seller` or `both` capability)
- **Request Body:** `{ "productName": "...", "description": "...", "category": "...", "condition": "...", "availableQuantity": 50, "unit": "units", "originalPrice": 500, "sellingPrice": 350 }`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "titleSuggestion": "...", "improvedDescription": "...", "suggestedTags": [...], "pricingGuidance": "...", "packagingAndPickupTips": [...], "advisoryOnly": true } }`

### 6. General Platform Assistant
- **Method & Path:** `POST /api/ai/assistant`
- **Auth Required:** Yes (`member` or `admin`)
- **Request Body:** `{ "question": "How does partial fulfillment work when one seller does not have enough stock?", "context": "Need 200 units" }`
- **Success Response (`200 OK`):** `{ "success": true, "data": { "answer": "...", "model": "...", "advisoryOnly": true } }`

### AI Error Status Codes
- `400` — Prompt validation failed or exceeded `2000` characters
- `401` / `403` — Unauthenticated or insufficient trading capability
- `429` — Rate limit (`AI_RATE_LIMIT_MAX`) or external provider quota exceeded
- `502` — Malformed or invalid response from external AI provider
- `503` — `AI_API_KEY` not configured or external AI provider unreachable
- `504` — External AI provider request timed out (`AI_TIMEOUT_MS`)

---

## Phase 9 — Real-Time Socket.IO, Private Messaging, Notifications & Activity Feed

### Socket.IO Connection & Authentication
- **Server URL:** `http://localhost:3000` (same HTTP server as REST API)
- **Allowed Origins:** Configured via `SOCKET_CORS_ORIGIN` (falls back to `CLIENT_URL`)
- **Authentication:** Every Socket.IO connection requires a valid JWT for an active account via:
  1. HttpOnly `token` cookie sent automatically when `withCredentials: true` is configured on the client, OR
  2. `auth: { token }` / `Authorization: Bearer <token>` header.
- **Room Isolation:** Upon connection, the server joins the socket strictly to `user:<userId>`. Clients cannot supply arbitrary user IDs to join other users' rooms or spoof message senders.
- **React Client Lifecycle Example:**
```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', {
  withCredentials: true, // Sends HttpOnly token cookie automatically
  autoConnect: false,
});

// Connect after login / auth state confirmed:
socket.connect();

// Disconnect cleanly on logout or unmount:
socket.disconnect();
```

### Socket.IO Events

#### Server → Client Events (Emitted to `user:<userId>`)
- `connection:ready` — `{ userId, room }`
- `notification:new` — `{ notification: { _id, recipient, type, title, message, relatedEntity, isRead, createdAt } }`
- `notification:read` — `{ notificationId, readAt }`
- `notification:all_read` — `{ readAt }`
- `message:new` — `{ message: { _id, sender, receiver, content, isRead, createdAt } }` (delivered to receiver)
- `message:sent` — `{ message: { ... } }` (synced to sender's tabs)
- `message:typing` — `{ fromUserId, isTyping }`
- `activity:new` — `{ activity: { _id, user, actor, type, title, description, relatedEntity, createdAt } }`

#### Client → Server Events
- `message:send` — Payload `{ receiverId, content, relatedRequestId?, relatedInventoryId? }` + optional ack `(res) => { success, message }`
- `message:typing` — Payload `{ receiverId, isTyping }`
- `notification:mark_read` — Payload `{ notificationId }` + optional ack
- `notification:mark_all_read` — Optional ack

---

## Notification Endpoints (`/api/notifications`)

### 1. List Own Notifications
- **Method & Path:** `GET /api/notifications`
- **Auth Required:** Yes
- **Query Parameters:** `isRead` (`true` | `false`), `type`, `page` (default `1`), `limit` (default `20`, max `50`)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Notifications fetched successfully",
  "data": {
    "items": [ { "_id": "...", "type": "REQUEST_ACCEPTED", "title": "...", "message": "...", "isRead": false, "createdAt": "..." } ],
    "unreadCount": 3,
    "pagination": { "total": 12, "page": 1, "limit": 20, "totalPages": 1 }
  }
}
```

### 2. Mark One Notification as Read
- **Method & Path:** `PUT /api/notifications/:id/read` (alias: `PATCH /api/notifications/:id/read`)
- **Auth Required:** Yes (recipient owner only; `403` for other users)

### 3. Mark All Notifications as Read
- **Method & Path:** `PUT /api/notifications/read-all` (alias: `PATCH /api/notifications/read-all`)
- **Auth Required:** Yes

---

## Private Messaging Endpoints (`/api/messages`)

### 1. Send Private Message
- **Method & Path:** `POST /api/messages`
- **Auth Required:** Yes
- **Request Body:**
```json
{
  "receiverId": "6759...",
  "content": "Are the corrugated boxes still available for pickup on Friday?",
  "relatedRequestId": "675a...",
  "relatedInventoryId": "675b..."
}
```
  > `content` must be `1–2000` characters. Sending to yourself (`400`) or a deactivated user (`403`) is blocked. Persists in MongoDB, emits `message:new` to receiver's room, and creates a `NEW_MESSAGE` notification.
- **Success Response (`201 Created`):** `{ "success": true, "message": "Message sent successfully", "data": { "message": { ... } } }`

### 2. List User Conversations
- **Method & Path:** `GET /api/messages/conversations`
- **Auth Required:** Yes
- **Success Response (`200 OK`):** Returns `{ "conversations": [ { "conversationKey": "...", "participant": { ... }, "lastMessage": { ... }, "unreadCount": 2 } ] }`.

### 3. Get Paginated Conversation History with a User
- **Method & Path:** `GET /api/messages/:userId`
- **Auth Required:** Yes (only messages between authenticated user and `:userId`; automatically marks incoming unread messages from `:userId` as read)
- **Query Parameters:** `page` (default `1`), `limit` (default `20`, max `50`)

---

## Activity Feed Endpoints (`/api/activities`)

### 1. Get Own Business Activity Feed
- **Method & Path:** `GET /api/activities`
- **Auth Required:** Yes (strictly scoped to the authenticated user's own events)
- **Query Parameters:** `type`, `page` (default `1`), `limit` (default `20`, max `50`)
- **Activity Types:** `INVENTORY_CREATED`, `INVENTORY_UPDATED`, `REQUIREMENT_CREATED`, `REQUIREMENT_UPDATED`, `REQUEST_SENT`, `REQUEST_ACCEPTED`, `REQUEST_REJECTED`, `COUNTER_OFFER_SUBMITTED`, `RESERVATION_CONFIRMED`, `RESERVATION_CANCELLED`, `RESERVATION_EXPIRED`, `TRANSACTION_CREATED`, `TRANSACTION_UPDATED`, `TRANSACTION_COMPLETED`, `TRANSACTION_CANCELLED`, `NEW_MESSAGE`, `REVIEW_SUBMITTED`, `REVIEW_MODERATED`, `INVENTORY_ALERT`, `ACCOUNT_STATUS_CHANGED`.

---

## Phase 10 Endpoints — Watchlist, Reviews, Alerts, Dashboards & Admin

### Watchlist (`/api/watchlist`)
- **`POST /api/watchlist/:inventoryId`** (buyer/both) — Saves listing to watchlist; prevents duplicates (`409`) and self-listing (`400`).
- **`GET /api/watchlist`** (buyer/both, query: `page`, `limit`) — Returns saved listings, flags deleted/unavailable/expired items (`isAvailableForPurchase: false`, `unavailableReason`), and suggests up to `3` similar active `alternatives` in the same category.
- **`DELETE /api/watchlist/:inventoryId`** (buyer/both) — Removes listing from watchlist (`404` if not saved).

### Business Reviews (`/api/reviews`)
- **`POST /api/reviews`** (buyer/both) — Body: `{ "transactionId": "...", "rating": 5, "comment": "..." }`. Restricted to the buyer of a `Completed` transaction; prevents self-reviews (`400`) and duplicate reviews per transaction (`409`). Automatically updates `averageRating` and `totalReviews` on the seller's `User` document.
- **`GET /api/reviews/business/:sellerId`** (public, query: `page`, `limit`) — Returns seller rating summary, `ratingBreakdown` (`1..5`), and paginated non-hidden reviews.

### Expiry & Overstock Alerts (Scheduled + Seller Dashboard)
- **Environment Variables:** `EXPIRY_ALERT_DAYS` (`7`), `OVERSTOCK_MIN_QUANTITY` (`100`), `OVERSTOCK_UNSOLD_DAYS` (`30`), `LOW_STOCK_THRESHOLD` (`10`), `ALERT_CHECK_INTERVAL_MS` (`3600000`).
- **Behavior:** Marks unreserved overdue listings as `Expired` (expired inventory cannot be purchased or reserved), sends deduplicated `INVENTORY_ALERT` notifications (`dedupeKey`) for expired, expiring-soon, and overstock/unsold listings without altering stock quantities, and runs cleanly on server startup/shutdown.

### Dashboards & Analytics (`/api/dashboard`)
- **`GET /api/dashboard/buyer`** (buyer/both) — Active requirements, requirements by status, sent/pending/accepted/confirmed/rejected request counts, completed purchases count, `totalPurchasedQuantity`, `totalSpending`, `savedListingsCount`, unread & recent notifications, and recent activities.
- **`GET /api/dashboard/seller`** (seller/both) — Total & active listings, `totalAvailableQuantity`, `totalReservedQuantity`, `totalUnreservedQuantity`, category breakdown, incoming/accepted/confirmed requests, completed sales count, `totalSoldQuantity`, `totalRevenue`, live expiry/overstock/low-stock `alerts`, rating summary, recent notifications & activities.
- **`GET /api/dashboard/admin`** (admin only) — Platform-wide users, inventory, category stats, transactions, and recent platform activity.
- **`GET /api/dashboard/analytics`** (authenticated, query: `days=30`) — Daily transaction trends, status breakdown, and category breakdown (platform-wide for `admin`, scoped strictly to own trades/listings for `member`).

### Admin Management (`/api/admin`, Admin Role Only)
- **`GET /api/admin/overview`** — Platform overview statistics.
- **`GET /api/admin/users`** — Paginated user list (`search`, `role`, `tradingRole`, `isActive`, `page`, `limit`); passwords are never returned.
- **`GET /api/admin/users/:id`** — Detailed user profile + listing/transaction stats.
- **`PUT / PATCH /api/admin/users/:id/status`** — Body: `{ "isActive": false, "reason": "..." }`. Safely activates/deactivates accounts, pauses active listings on deactivation, sends notification/activity, and blocks admins from modifying their own status or deactivating the last active admin (`400`).
- **`GET /api/admin/inventory`** — Paginated platform inventory (`search`, `category`, `status`).
- **`DELETE /api/admin/inventory/:id`** — Removes inventory (blocked `400` if `reservedQuantity > 0`) and cleans up Cloudinary images.
- **`GET /api/admin/transactions`** — Paginated platform transactions with status totals.
- **`GET /api/admin/reviews`** — Lists all reviews including hidden/moderated ones.
- **`PATCH /api/admin/reviews/:id/moderate`** — Body: `{ "isHidden": true, "moderationNote": "..." }`; recalculates seller's rating excluding hidden reviews.
- **`DELETE /api/admin/reviews/:id`** — Deletes review and recalculates seller's rating.
- **`GET /api/admin/activities`** — Paginated platform-wide activity audit log.

---

## Production Notes & Known Limitations

- **HTTPS Cookies in Production:** When `NODE_ENV=production`, auth cookies automatically enforce `httpOnly: true` and `secure: true`, and `JWT_SECRET` must be at least 32 characters (non-placeholder).
- **Standalone MongoDB vs. Replica Set:** Standalone local MongoDB runs atomic conditional updates + compensating rollbacks; full multi-document ACID transactions activate automatically on MongoDB replica sets / Atlas (`supportsTransactions()`).
- **Manual Fulfillment Confirmation:** SurplusSync tracks B2B order progress (`Confirmed` → `Preparing` → `Ready for Pickup` → `Dispatched` → `Delivered` → `Completed`) with manual confirmation; online payment gateways are intentionally not integrated.
