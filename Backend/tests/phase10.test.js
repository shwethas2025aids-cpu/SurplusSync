process.env.NODE_ENV = 'test';

const path = require('path');
const dotenv = require('dotenv');
const request = require('supertest');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB } = require('../config/db');
const { app } = require('../server');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { BuyerRequirement } = require('../models/BuyerRequirement');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { Transaction } = require('../models/Transaction');
const Review = require('../models/Review');
const { Notification } = require('../models/Notification');
const { Activity } = require('../models/Activity');
const {
  runInventoryAlertSweep,
  startInventoryAlertJob,
  stopInventoryAlertJob,
  isInventoryAlertJobRunning,
} = require('../services/alertService');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

const DAYS_MS = 24 * 60 * 60 * 1000;
const futureDate = (days) => new Date(Date.now() + days * DAYS_MS);
const pastDate = (days) => new Date(Date.now() - days * DAYS_MS);

async function createUser(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Biz ${unique}`,
    ownerName: 'Owner',
    email: `p10_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 33, Industrial Estate, Bengaluru',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  return {
    user,
    token: generateToken(user._id, user.role),
  };
}

describe('Phase 10: Watchlist, Reviews, Expiry/Overstock Alerts, Dashboards & Admin', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    stopInventoryAlertJob();
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Transaction.deleteMany({}),
      Review.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
  });

  afterEach(() => {
    stopInventoryAlertJob();
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Transaction.deleteMany({}),
      Review.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
    await disconnectDB();
  });

  describe('Watchlist (/api/watchlist)', () => {
    test('adds, prevents duplicates, detects unavailable listings with alternatives, notifies on restock, and removes', async () => {
      const { user: buyerA, token: buyerAToken } = await createUser({ tradingRole: 'buyer' });
      const { token: buyerBToken } = await createUser({ tradingRole: 'buyer' });
      const { user: seller, token: sellerToken } = await createUser({ tradingRole: 'seller' });

      const invPaused = await Inventory.create({
        seller: seller._id,
        productName: 'Corrugated Cartons Batch 1',
        description: 'Unused 5-ply shipping cartons',
        category: 'Packaging',
        availableQuantity: 60,
        unit: 'boxes',
        originalPrice: 50,
        sellingPrice: 30,
        condition: 'New',
        pickupLocation: 'Bengaluru',
      });

      const invAlternative = await Inventory.create({
        seller: seller._id,
        productName: 'Corrugated Cartons Alternative',
        description: 'Similar unused 5-ply shipping cartons',
        category: 'Packaging',
        availableQuantity: 90,
        unit: 'boxes',
        originalPrice: 50,
        sellingPrice: 28,
        condition: 'New',
        pickupLocation: 'Bengaluru',
      });

      // Seller-only cannot manage watchlist -> 403
      expect(
        (
          await request(app)
            .post(`/api/watchlist/${invPaused._id}`)
            .set('Authorization', `Bearer ${sellerToken}`)
        ).status
      ).toBe(403);

      // Buyer A adds listing
      const addRes = await request(app)
        .post(`/api/watchlist/${invPaused._id}`)
        .set('Authorization', `Bearer ${buyerAToken}`);
      expect(addRes.status).toBe(201);
      expect(addRes.body.data.watchlistCount).toBe(1);

      // Duplicate add rejected -> 409
      const dupRes = await request(app)
        .post(`/api/watchlist/${invPaused._id}`)
        .set('Authorization', `Bearer ${buyerAToken}`);
      expect(dupRes.status).toBe(409);

      // Buyer B's watchlist is isolated (empty) and cannot delete Buyer A's item
      const buyerBList = await request(app)
        .get('/api/watchlist')
        .set('Authorization', `Bearer ${buyerBToken}`);
      expect(buyerBList.body.data.items).toHaveLength(0);

      const buyerBDelete = await request(app)
        .delete(`/api/watchlist/${invPaused._id}`)
        .set('Authorization', `Bearer ${buyerBToken}`);
      expect(buyerBDelete.status).toBe(404);

      // Seller pauses invPaused -> Buyer A's watchlist detects unavailability & recommends invAlternative
      await request(app)
        .put(`/api/inventory/${invPaused._id}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ status: 'Inactive' });

      const listRes = await request(app)
        .get('/api/watchlist?page=1&limit=10')
        .set('Authorization', `Bearer ${buyerAToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.items).toHaveLength(1);
      expect(listRes.body.data.items[0].isAvailableForPurchase).toBe(false);
      expect(listRes.body.data.items[0].alternatives.length).toBeGreaterThanOrEqual(1);
      expect(listRes.body.data.items[0].alternatives[0]._id).toBe(invAlternative._id.toString());

      // Seller reactivates invPaused -> Buyer A receives STOCK_AVAILABLE notification
      await request(app)
        .put(`/api/inventory/${invPaused._id}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ status: 'Available' });

      const stockNote = await Notification.findOne({
        recipient: buyerA._id,
        type: 'STOCK_AVAILABLE',
      });
      expect(stockNote).not.toBeNull();

      // Remove from watchlist
      const removeRes = await request(app)
        .delete(`/api/watchlist/${invPaused._id}`)
        .set('Authorization', `Bearer ${buyerAToken}`);
      expect(removeRes.status).toBe(200);
      expect(removeRes.body.data.watchlistCount).toBe(0);
    });
  });

  describe('Business Reviews & Admin Moderation (/api/reviews)', () => {
    test('restricts reviews to completed transactions, prevents duplicates, updates seller ratings, and supports admin moderation', async () => {
      const { user: buyer, token: buyerToken } = await createUser({ tradingRole: 'buyer' });
      const { user: otherBuyer, token: otherBuyerToken } = await createUser({ tradingRole: 'buyer' });
      const { user: seller, token: sellerToken } = await createUser({ tradingRole: 'seller' });
      const { token: adminToken } = await createUser({ role: 'admin' });

      const inv = await Inventory.create({
        seller: seller._id,
        productName: 'HDPE Drums',
        description: 'Unused 200L blue plastic drums',
        category: 'Containers',
        availableQuantity: 100,
        unit: 'drums',
        originalPrice: 1200,
        sellingPrice: 800,
        condition: 'New',
        pickupLocation: 'Pune',
      });

      const pr1 = await PurchaseRequest.create({
        buyer: buyer._id,
        seller: seller._id,
        inventory: inv._id,
        requestedQuantity: 20,
        proposedPrice: 800,
        totalProposedAmount: 16000,
        status: 'Buyer Confirmed',
      });

      const txPending = await Transaction.create({
        buyer: buyer._id,
        seller: seller._id,
        purchaseRequest: pr1._id,
        inventory: inv._id,
        quantity: 20,
        agreedUnitPrice: 800,
        totalAmount: 16000,
        status: 'Confirmed',
      });

      // Cannot review non-Completed transaction -> 400
      const earlyReview = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ transactionId: txPending._id, rating: 5, comment: 'Too early!' });
      expect(earlyReview.status).toBe(400);

      // Complete transaction
      await Transaction.findByIdAndUpdate(txPending._id, {
        $set: { status: 'Completed', stockSettled: true, completedAt: new Date() },
      });

      // Other buyer cannot review someone else's transaction -> 403
      const intruderReview = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${otherBuyerToken}`)
        .send({ transactionId: txPending._id, rating: 1, comment: 'Fake review' });
      expect(intruderReview.status).toBe(403);

      // Invalid rating (>5) rejected -> 400
      const invalidRating = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ transactionId: txPending._id, rating: 7, comment: 'Invalid score' });
      expect(invalidRating.status).toBe(400);

      // Valid review creation
      const createReviewRes = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          transactionId: txPending._id,
          rating: 5,
          comment: 'Fast pickup coordination and exact quantity delivered.',
        });
      expect(createReviewRes.status).toBe(201);
      expect(createReviewRes.body.data.sellerRatingSummary.averageRating).toBe(5);
      expect(createReviewRes.body.data.sellerRatingSummary.totalReviews).toBe(1);
      const reviewId = createReviewRes.body.data.review._id;

      // Duplicate review for same transaction rejected -> 409
      const dupReview = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ transactionId: txPending._id, rating: 4, comment: 'Second review attempt' });
      expect(dupReview.status).toBe(409);

      // Public business reviews endpoint shows review & ratingBreakdown
      const publicReviews = await request(app).get(`/api/reviews/business/${seller._id}`);
      expect(publicReviews.status).toBe(200);
      expect(publicReviews.body.data.items).toHaveLength(1);
      expect(publicReviews.body.data.ratingBreakdown['5']).toBe(1);

      // Member cannot moderate reviews -> 403
      expect(
        (
          await request(app)
            .patch(`/api/admin/reviews/${reviewId}/moderate`)
            .set('Authorization', `Bearer ${sellerToken}`)
            .send({ isHidden: true })
        ).status
      ).toBe(403);

      // Admin hides inappropriate review -> seller rating recalculates to 0
      const modRes = await request(app)
        .patch(`/api/admin/reviews/${reviewId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isHidden: true, moderationNote: 'Flagged for inspection' });
      expect(modRes.status).toBe(200);
      expect(modRes.body.data.sellerRatingSummary.averageRating).toBe(0);
      expect(modRes.body.data.sellerRatingSummary.totalReviews).toBe(0);

      const publicAfterHide = await request(app).get(`/api/reviews/business/${seller._id}`);
      expect(publicAfterHide.body.data.items).toHaveLength(0);

      // Seller notification recorded
      const reviewNote = await Notification.findOne({ recipient: seller._id, type: 'NEW_REVIEW' });
      expect(reviewNote).not.toBeNull();
    });
  });

  describe('Expiry & Overstock Alerts and Scheduler', () => {
    test('detects expired, expiring-soon, and overstock listings without mutating stock, deduplicates alerts, and manages scheduler lifecycle', async () => {
      const { user: seller } = await createUser({ tradingRole: 'seller' });
      const { token: buyerToken } = await createUser({ tradingRole: 'buyer' });

      const expiredInv = await Inventory.create({
        seller: seller._id,
        productName: 'Expired Adhesives',
        description: 'Industrial glue batch past expiry date',
        category: 'Chemicals',
        availableQuantity: 30,
        unit: 'cans',
        originalPrice: 500,
        sellingPrice: 200,
        condition: 'Near Expiry',
        pickupLocation: 'Mumbai',
        expiryDate: pastDate(2),
      });

      const expiringSoonInv = await Inventory.create({
        seller: seller._id,
        productName: 'Near Expiry Sealant',
        description: 'Silicone sealant tubes expiring soon',
        category: 'Chemicals',
        availableQuantity: 25,
        unit: 'tubes',
        originalPrice: 300,
        sellingPrice: 150,
        condition: 'Near Expiry',
        pickupLocation: 'Mumbai',
        expiryDate: futureDate(3),
      });

      const overstockInv = await Inventory.create({
        seller: seller._id,
        productName: 'Overstock Packaging Film',
        description: 'Large excess batch of wrapping film',
        category: 'Packaging',
        availableQuantity: 250,
        unit: 'rolls',
        originalPrice: 400,
        sellingPrice: 250,
        condition: 'New',
        pickupLocation: 'Mumbai',
      });

      // Run sweep #1 -> generates 3 deduplicated alerts & marks expiredInv status = 'Expired'
      const sweep1 = await runInventoryAlertSweep();
      expect(sweep1.expired).toBe(1);
      expect(sweep1.expiringSoon).toBe(1);
      expect(sweep1.overstock).toBe(1);
      expect(sweep1.newAlertsSent).toBe(3);

      // Verify stock quantities were NOT modified by alert generation
      const [freshExpired, freshSoon, freshOverstock] = await Promise.all([
        Inventory.findById(expiredInv._id),
        Inventory.findById(expiringSoonInv._id),
        Inventory.findById(overstockInv._id),
      ]);
      expect(freshExpired.status).toBe('Expired');
      expect(freshExpired.availableQuantity).toBe(30);
      expect(freshSoon.availableQuantity).toBe(25);
      expect(freshOverstock.availableQuantity).toBe(250);

      // Expired inventory cannot be requested/purchased by buyers
      const buyExpired = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ inventoryId: expiredInv._id, requestedQuantity: 5, proposedPrice: 200 });
      expect(buyExpired.status).toBe(400);

      // Run sweep #2 -> 0 duplicate notifications created
      const sweep2 = await runInventoryAlertSweep();
      expect(sweep2.newAlertsSent).toBe(0);
      const totalAlertNotifs = await Notification.countDocuments({
        recipient: seller._id,
        type: 'INVENTORY_ALERT',
      });
      expect(totalAlertNotifs).toBe(3);

      // Scheduler start/stop prevents duplicate timers
      const h1 = startInventoryAlertJob(60000);
      const h2 = startInventoryAlertJob(60000);
      expect(h1).toBe(h2);
      expect(isInventoryAlertJobRunning()).toBe(true);
      stopInventoryAlertJob();
      expect(isInventoryAlertJobRunning()).toBe(false);
    });
  });

  describe('Buyer & Seller Dashboards, Analytics, and Admin Management (/api/dashboard, /api/admin)', () => {
    test('computes scoped buyer/seller dashboard totals and enforces dashboard data isolation', async () => {
      const { user: buyer1, token: buyer1Token } = await createUser({ tradingRole: 'buyer' });
      const { token: buyer2Token } = await createUser({ tradingRole: 'buyer' });
      const { user: seller, token: sellerToken } = await createUser({ tradingRole: 'seller' });

      const reqDoc = await BuyerRequirement.create({
        buyer: buyer1._id,
        productName: 'Steel Rods',
        category: 'Metals',
        description: 'Need 100 steel rods for construction',
        requiredQuantity: 100,
        unit: 'rods',
        targetPrice: 200,
        maximumBudget: 20000,
        preferredLocation: 'Bengaluru',
        requiredByDate: futureDate(30),
      });

      const inv = await Inventory.create({
        seller: seller._id,
        productName: 'Steel Rods',
        description: 'Unused steel rods batch',
        category: 'Metals',
        availableQuantity: 120,
        reservedQuantity: 10,
        unit: 'rods',
        originalPrice: 250,
        sellingPrice: 180,
        condition: 'New',
        pickupLocation: 'Bengaluru',
      });

      const pr = await PurchaseRequest.create({
        buyer: buyer1._id,
        seller: seller._id,
        inventory: inv._id,
        requirement: reqDoc._id,
        requestedQuantity: 40,
        proposedPrice: 180,
        totalProposedAmount: 7200,
        status: 'Completed',
      });

      await Transaction.create({
        buyer: buyer1._id,
        seller: seller._id,
        purchaseRequest: pr._id,
        requirement: reqDoc._id,
        inventory: inv._id,
        quantity: 40,
        agreedUnitPrice: 180,
        totalAmount: 7200,
        status: 'Completed',
        stockSettled: true,
        completedAt: new Date(),
      });

      // Buyer 1 dashboard reflects Buyer 1's exact totals
      const b1Dash = await request(app)
        .get('/api/dashboard/buyer')
        .set('Authorization', `Bearer ${buyer1Token}`);
      expect(b1Dash.status).toBe(200);
      expect(b1Dash.body.data.activeRequirementsCount).toBe(1);
      expect(b1Dash.body.data.purchases.completedPurchasesCount).toBe(1);
      expect(b1Dash.body.data.purchases.totalPurchasedQuantity).toBe(40);
      expect(b1Dash.body.data.purchases.totalSpending).toBe(7200);

      // Buyer 2 dashboard is completely isolated (zeros)
      const b2Dash = await request(app)
        .get('/api/dashboard/buyer')
        .set('Authorization', `Bearer ${buyer2Token}`);
      expect(b2Dash.status).toBe(200);
      expect(b2Dash.body.data.activeRequirementsCount).toBe(0);
      expect(b2Dash.body.data.purchases.totalSpending).toBe(0);

      // Seller dashboard reflects Seller's inventory, alerts, and revenue
      const sDash = await request(app)
        .get('/api/dashboard/seller')
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(sDash.status).toBe(200);
      expect(sDash.body.data.inventory.totalListings).toBe(1);
      expect(sDash.body.data.inventory.totalAvailableQuantity).toBe(120);
      expect(sDash.body.data.inventory.totalReservedQuantity).toBe(10);
      expect(sDash.body.data.sales.completedTransactionsCount).toBe(1);
      expect(sDash.body.data.sales.totalRevenue).toBe(7200);
      expect(sDash.body.data.alerts.overstockListings).toHaveLength(1);

      // Analytics scoped to business for member
      const memberAnalytics = await request(app)
        .get('/api/dashboard/analytics?days=30')
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(memberAnalytics.status).toBe(200);
      expect(memberAnalytics.body.data.scope).toBe('business');
    });

    test('enforces admin-only RBAC, protects against self-lockout, hides passwords, and manages users/inventory/transactions', async () => {
      const { user: member, token: memberToken } = await createUser({
        businessName: 'Member Metals',
        tradingRole: 'seller',
      });
      const { user: admin, token: adminToken } = await createUser({
        businessName: 'Platform Admin',
        role: 'admin',
      });

      const inv = await Inventory.create({
        seller: member._id,
        productName: 'Member Copper Wire',
        description: 'Copper wire spools in storage',
        category: 'Electrical',
        availableQuantity: 50,
        unit: 'spools',
        originalPrice: 1000,
        sellingPrice: 700,
        condition: 'New',
        pickupLocation: 'Delhi',
      });

      // Member blocked from admin routes & admin dashboard -> 403
      expect(
        (await request(app).get('/api/dashboard/admin').set('Authorization', `Bearer ${memberToken}`)).status
      ).toBe(403);
      expect(
        (await request(app).get('/api/admin/users').set('Authorization', `Bearer ${memberToken}`)).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .put(`/api/admin/users/${member._id}/status`)
            .set('Authorization', `Bearer ${memberToken}`)
            .send({ isActive: false })
        ).status
      ).toBe(403);

      // Admin overview & analytics
      const overviewRes = await request(app)
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overviewRes.status).toBe(200);
      expect(overviewRes.body.data.users.totalBusinesses).toBe(2);
      expect(overviewRes.body.data.inventory.totalInventory).toBe(1);

      // Admin lists users (never exposes password hashes)
      const usersRes = await request(app)
        .get('/api/admin/users?search=Member&page=1&limit=10')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(usersRes.status).toBe(200);
      expect(usersRes.body.data.items).toHaveLength(1);
      expect(usersRes.body.data.items[0].password).toBeUndefined();

      // Admin cannot deactivate own account -> 400 self-lockout protection
      const selfDeactivate = await request(app)
        .put(`/api/admin/users/${admin._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false });
      expect(selfDeactivate.status).toBe(400);

      // Admin deactivates member -> pauses active listings & creates notification + activity
      const deactivateMember = await request(app)
        .put(`/api/admin/users/${member._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false, reason: 'Verification pending' });
      expect(deactivateMember.status).toBe(200);
      expect(deactivateMember.body.data.user.isActive).toBe(false);

      const pausedListing = await Inventory.findById(inv._id);
      expect(pausedListing.status).toBe('Inactive');

      // Deactivated member can no longer access protected routes
      const blockedMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${memberToken}`);
      expect(blockedMe.status).toBe(403);

      // Admin reactivates member & deletes obsolete inventory listing
      const reactivateMember = await request(app)
        .patch(`/api/admin/users/${member._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true });
      expect(reactivateMember.status).toBe(200);
      expect(reactivateMember.body.data.user.isActive).toBe(true);

      const adminInvList = await request(app)
        .get('/api/admin/inventory')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminInvList.status).toBe(200);
      expect(adminInvList.body.data.items).toHaveLength(1);

      const adminDelInv = await request(app)
        .delete(`/api/admin/inventory/${inv._id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDelInv.status).toBe(200);

      const adminTxList = await request(app)
        .get('/api/admin/transactions')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminTxList.status).toBe(200);

      const adminActs = await request(app)
        .get('/api/admin/activities')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminActs.status).toBe(200);
      expect(adminActs.body.data.items.length).toBeGreaterThanOrEqual(1);
    });
  });
});

