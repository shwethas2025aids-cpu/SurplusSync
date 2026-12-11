process.env.NODE_ENV = 'test';

const path = require('path');
const dotenv = require('dotenv');
const express = require('express');
const request = require('supertest');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB, supportsTransactions } = require('../config/db');
const { app } = require('../server');
const { errorHandler } = require('../middleware/errorMiddleware');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { BuyerRequirement } = require('../models/BuyerRequirement');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { Transaction } = require('../models/Transaction');
const Review = require('../models/Review');
const { Message } = require('../models/Message');
const { Notification } = require('../models/Notification');
const { Activity } = require('../models/Activity');
const {
  startReservationExpiryJob,
  stopReservationExpiryJob,
  isReservationExpiryJobRunning,
} = require('../services/reservationService');
const {
  startInventoryAlertJob,
  stopInventoryAlertJob,
  isInventoryAlertJobRunning,
} = require('../services/alertService');
const { getCookieOptions, validateJwtConfiguration } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

const futureDate = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

describe('Phase 11: End-to-End Workflows, Stock Safety, Security Matrix & Resilience', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    stopReservationExpiryJob();
    stopInventoryAlertJob();
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Transaction.deleteMany({}),
      Review.deleteMany({}),
      Message.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
  });

  afterEach(() => {
    stopReservationExpiryJob();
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
      Message.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
    await disconnectDB();
  });

  test('executes complete E2E marketplace lifecycle: register -> list -> requirement -> match -> multi-seller requests/counteroffer -> confirm -> split transactions -> complete -> review', async () => {
    const buyerAgent = request.agent(app);
    const sellerAAgent = request.agent(app);
    const sellerBAgent = request.agent(app);
    const sellerCAgent = request.agent(app);

    // 1. Register buyer and 3 sellers via HTTP cookies
    const regBuyer = await buyerAgent.post('/api/auth/register').send({
      businessName: 'E2E Buyer Co',
      ownerName: 'Priya Nair',
      email: 'e2e.buyer@example.com',
      password: 'Password123!',
      phone: '+91-9876543210',
      businessCategory: 'Packaging',
      location: 'Bengaluru',
      address: '100 MG Road, Bengaluru',
      tradingRole: 'buyer',
    });
    expect(regBuyer.status).toBe(201);

    const regSellerA = await sellerAAgent.post('/api/auth/register').send({
      businessName: 'E2E Seller A',
      ownerName: 'Arjun',
      email: 'e2e.sellera@example.com',
      password: 'Password123!',
      phone: '+91-9876543211',
      businessCategory: 'Packaging',
      location: 'Bengaluru',
      address: '12 Peenya, Bengaluru',
      tradingRole: 'seller',
    });
    const regSellerB = await sellerBAgent.post('/api/auth/register').send({
      businessName: 'E2E Seller B',
      ownerName: 'Vikram',
      email: 'e2e.sellerb@example.com',
      password: 'Password123!',
      phone: '+91-9876543212',
      businessCategory: 'Packaging',
      location: 'Bengaluru',
      address: '45 Whitefield, Bengaluru',
      tradingRole: 'seller',
    });
    const regSellerC = await sellerCAgent.post('/api/auth/register').send({
      businessName: 'E2E Seller C',
      ownerName: 'Meera',
      email: 'e2e.sellerc@example.com',
      password: 'Password123!',
      phone: '+91-9876543213',
      businessCategory: 'Packaging',
      location: 'Bengaluru',
      address: '88 Electronic City, Bengaluru',
      tradingRole: 'seller',
    });
    expect(regSellerA.status).toBe(201);
    expect(regSellerB.status).toBe(201);
    expect(regSellerC.status).toBe(201);
    const sellerAId = regSellerA.body.data.user._id;

    // 2. Sellers list surplus inventory
    const invARes = await sellerAAgent.post('/api/inventory').send({
      productName: 'Heavy Duty Corrugated Cartons',
      description: 'Unused 5-ply heavy duty corrugated cartons in warehouse',
      category: 'Packaging',
      availableQuantity: 120,
      unit: 'boxes',
      originalPrice: 60,
      sellingPrice: 35,
      condition: 'New',
      pickupLocation: 'Bengaluru',
    });
    const invBRes = await sellerBAgent.post('/api/inventory').send({
      productName: 'Heavy Duty Corrugated Cartons',
      description: '5-ply corrugated shipping cartons surplus lot',
      category: 'Packaging',
      availableQuantity: 80,
      unit: 'boxes',
      originalPrice: 60,
      sellingPrice: 38,
      condition: 'Like New',
      pickupLocation: 'Bengaluru',
    });
    const invCRes = await sellerCAgent.post('/api/inventory').send({
      productName: 'Heavy Duty Corrugated Cartons',
      description: 'Unused corrugated cartons batch C',
      category: 'Packaging',
      availableQuantity: 100,
      unit: 'boxes',
      originalPrice: 60,
      sellingPrice: 40,
      condition: 'Good',
      pickupLocation: 'Bengaluru',
    });

    const invAId = invARes.body.data.inventory._id;
    const invBId = invBRes.body.data.inventory._id;
    const invCId = invCRes.body.data.inventory._id;

    // 3. Buyer creates a 200-box requirement and runs matching
    const reqCreate = await buyerAgent.post('/api/requirements').send({
      productName: 'Heavy Duty Corrugated Cartons',
      category: 'Packaging',
      description: 'Need 200 heavy duty 5-ply corrugated cartons in Bengaluru',
      requiredQuantity: 200,
      unit: 'boxes',
      targetPrice: 40,
      preferredLocation: 'Bengaluru',
      requiredByDate: futureDate(30),
    });
    expect(reqCreate.status).toBe(201);
    const requirementId = reqCreate.body.data.requirement._id;

    const matchRes = await buyerAgent.get(`/api/matching/requirement/${requirementId}`);
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.matches).toHaveLength(3);
    expect(matchRes.body.data.fulfillmentPlan.isFullySatisfiableBySingleSeller).toBe(false);
    expect(matchRes.body.data.fulfillmentPlan.canFulfillCombined).toBe(true);

    // 4. Buyer sends independent purchase requests to all 3 sellers
    const prA = await buyerAgent.post('/api/requests').send({
      inventoryId: invAId,
      requirementId,
      requestedQuantity: 120,
      proposedPrice: 34,
    });
    const prB = await buyerAgent.post('/api/requests').send({
      inventoryId: invBId,
      requirementId,
      requestedQuantity: 80,
      proposedPrice: 35,
    });
    const prC = await buyerAgent.post('/api/requests').send({
      inventoryId: invCId,
      requirementId,
      requestedQuantity: 100,
      proposedPrice: 33,
    });
    const reqAId = prA.body.data.request._id;
    const reqBId = prB.body.data.request._id;
    const reqCId = prC.body.data.request._id;

    // 5. Seller A accepts, Seller B counteroffers -> buyer accepts counteroffer, Seller C rejects
    expect((await sellerAAgent.patch(`/api/requests/${reqAId}/accept`).send({})).status).toBe(200);
    expect(
      (
        await sellerBAgent
          .patch(`/api/requests/${reqBId}/counteroffer`)
          .send({ counterOfferPrice: 37, message: 'Best offer 37/box' })
      ).status
    ).toBe(200);
    expect((await buyerAgent.patch(`/api/requests/${reqBId}/accept-counteroffer`).send({})).status).toBe(200);
    expect((await sellerCAgent.patch(`/api/requests/${reqCId}/reject`).send({})).status).toBe(200);

    // 6. Buyer compares offers and confirms both Seller A and Seller B reservations
    const offersRes = await buyerAgent.get(`/api/requests/requirement/${requirementId}/offers`);
    expect(offersRes.status).toBe(200);
    expect(offersRes.body.data.comparisonSummary.acceptedCount).toBe(2);
    expect(offersRes.body.data.comparisonSummary.acceptedTotalQuantity).toBe(200);

    expect((await buyerAgent.patch(`/api/requests/${reqAId}/confirm`).send({})).status).toBe(200);
    expect((await buyerAgent.patch(`/api/requests/${reqBId}/confirm`).send({})).status).toBe(200);

    // 7. Create transactions, fulfill, and complete both split orders
    const txARes = await buyerAgent.post('/api/transactions').send({ purchaseRequestId: reqAId });
    const txBRes = await buyerAgent.post('/api/transactions').send({ purchaseRequestId: reqBId });
    expect(txARes.status).toBe(201);
    expect(txBRes.status).toBe(201);
    const txAId = txARes.body.data.transaction._id;
    const txBId = txBRes.body.data.transaction._id;

    await sellerAAgent.put(`/api/transactions/${txAId}/ready`).send({});
    await sellerBAgent.put(`/api/transactions/${txBId}/ready`).send({});

    expect((await buyerAgent.patch(`/api/transactions/${txAId}/confirm-delivery`).send({})).status).toBe(200);
    const midReq = await buyerAgent.get(`/api/requirements/${requirementId}`);
    expect(midReq.body.data.requirement.status).toBe('Partially Fulfilled');
    expect(midReq.body.data.requirement.remainingQuantity).toBe(80);

    expect((await buyerAgent.patch(`/api/transactions/${txBId}/confirm-delivery`).send({})).status).toBe(200);
    const finalReq = await buyerAgent.get(`/api/requirements/${requirementId}`);
    expect(finalReq.body.data.requirement.status).toBe('Fulfilled');
    expect(finalReq.body.data.requirement.fulfilledQuantity).toBe(200);
    expect(finalReq.body.data.requirement.remainingQuantity).toBe(0);

    // Stock settled cleanly: both listings had exact quantities sold -> status 'Sold'
    const invAFinal = await Inventory.findById(invAId);
    const invBFinal = await Inventory.findById(invBId);
    expect(invAFinal.availableQuantity).toBe(0);
    expect(invAFinal.reservedQuantity).toBe(0);
    expect(invAFinal.status).toBe('Sold');
    expect(invBFinal.availableQuantity).toBe(0);
    expect(invBFinal.status).toBe('Sold');

    // 8. Buyer reviews Seller A after completed transaction
    const reviewRes = await buyerAgent.post('/api/reviews').send({
      transactionId: txAId,
      rating: 5,
      comment: 'Excellent packaging quality and timely pickup.',
    });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.data.sellerRatingSummary.averageRating).toBe(5);

    const sellerReviewsRes = await request(app).get(`/api/reviews/business/${sellerAId}`);
    expect(sellerReviewsRes.status).toBe(200);
    expect(sellerReviewsRes.body.data.items).toHaveLength(1);
  });

  test('enforces unauthenticated 401 and invalid ObjectId 400 guards across all protected endpoint groups', async () => {
    const protectedRequests = [
      request(app).get('/api/auth/me'),
      request(app).get('/api/users/profile'),
      request(app).post('/api/inventory').send({}),
      request(app).get('/api/requirements'),
      request(app).get('/api/requests/sent'),
      request(app).get('/api/transactions'),
      request(app).get('/api/notifications'),
      request(app).get('/api/messages/conversations'),
      request(app).get('/api/activities'),
      request(app).get('/api/watchlist'),
      request(app).post('/api/reviews').send({}),
      request(app).get('/api/dashboard/buyer'),
      request(app).get('/api/dashboard/seller'),
      request(app).get('/api/dashboard/admin'),
      request(app).get('/api/admin/overview'),
      request(app).post('/api/ai/assistant').send({ question: 'hello' }),
    ];

    const responses = await Promise.all(protectedRequests);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }

    // Invalid ObjectId parameters return 400 cleanly
    const badIdResponses = await Promise.all([
      request(app).get('/api/users/not-an-id'),
      request(app).get('/api/inventory/not-an-id'),
      request(app).get('/api/reviews/business/not-an-id'),
    ]);
    for (const res of badIdResponses) {
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    }
  });

  test('manages both background schedulers cleanly, hides stack traces in production, and handles DB failures cleanly', async () => {
    // 1. Both scheduled jobs start idempotently and stop cleanly
    const resJob1 = startReservationExpiryJob(60000);
    const resJob2 = startReservationExpiryJob(60000);
    expect(resJob1).toBe(resJob2);
    expect(isReservationExpiryJobRunning()).toBe(true);

    const alertJob1 = startInventoryAlertJob(60000);
    const alertJob2 = startInventoryAlertJob(60000);
    expect(alertJob1).toBe(alertJob2);
    expect(isInventoryAlertJobRunning()).toBe(true);

    stopReservationExpiryJob();
    stopInventoryAlertJob();
    expect(isReservationExpiryJobRunning()).toBe(false);
    expect(isInventoryAlertJobRunning()).toBe(false);

    // 2. Production error middleware never exposes stack traces or internal DB details
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const prodApp = express();
      prodApp.get('/boom', (req, res, next) => {
        next(new Error('Sensitive internal DB connection string error'));
      });
      prodApp.use(errorHandler);

      const errRes = await request(prodApp).get('/boom');
      expect(errRes.status).toBe(500);
      expect(errRes.body.message).toBe('Internal server error');
      expect(errRes.body.stack).toBeUndefined();
    } finally {
      process.env.NODE_ENV = prevEnv;
    }

    // 3. Replica-set transaction capability check returns explicit boolean (false on standalone)
    const txSupported = await supportsTransactions();
    expect(typeof txSupported).toBe('boolean');

    // 4. connectDB fails explicitly if MONGO_URI is missing
    const savedUri = process.env.MONGO_URI;
    process.env.MONGO_URI = '';
    await expect(connectDB('')).rejects.toThrow(/MONGO_URI is not defined/i);
    process.env.MONGO_URI = savedUri;
  });

  test('enforces Phase 12 security audit controls: prod cookie/JWT hardening, NoSQL injection rejection, mass-assignment protection, and expired-listing confirm guard', async () => {
    // 1. Production cookie always enforces secure: true even if COOKIE_SECURE=false
    const prevNodeEnv = process.env.NODE_ENV;
    const prevCookieSecure = process.env.COOKIE_SECURE;
    const prevJwtSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      process.env.COOKIE_SECURE = 'false';
      expect(getCookieOptions().secure).toBe(true);

      process.env.JWT_SECRET = 'replace_with_secure_secret';
      expect(() => validateJwtConfiguration()).toThrow(/at least 32 characters/i);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.COOKIE_SECURE = prevCookieSecure;
      process.env.JWT_SECRET = prevJwtSecret;
    }

    // 2. NoSQL operator injection payloads rejected by Zod (400)
    const nosqlLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: '' }, password: { $ne: '' } });
    expect(nosqlLogin.status).toBe(400);

    const nosqlSearch = await request(app).get('/api/inventory?search[$gt]=');
    expect(nosqlSearch.status).toBe(400);

    // 3. Mass assignment on profile & inventory update cannot mutate protected fields
    const buyerAgent = request.agent(app);
    const sellerAgent = request.agent(app);

    const buyerReg = await buyerAgent.post('/api/auth/register').send({
      businessName: 'Sec Buyer',
      ownerName: 'Buyer',
      email: 'sec.buyer@example.com',
      password: 'Password123!',
      phone: '+91-9876543210',
      businessCategory: 'Packaging',
      location: 'Pune',
      address: 'Plot 1, Pune',
      tradingRole: 'buyer',
    });
    const sellerReg = await sellerAgent.post('/api/auth/register').send({
      businessName: 'Sec Seller',
      ownerName: 'Seller',
      email: 'sec.seller@example.com',
      password: 'Password123!',
      phone: '+91-9876543211',
      businessCategory: 'Packaging',
      location: 'Pune',
      address: 'Plot 2, Pune',
      tradingRole: 'seller',
    });
    const buyerId = buyerReg.body.data.user._id;
    const sellerId = sellerReg.body.data.user._id;

    // Strict updateProfileSchema rejects protected fields like role or averageRating
    const massAssignProfile = await buyerAgent
      .put('/api/users/profile')
      .send({ role: 'admin', averageRating: 5 });
    expect(massAssignProfile.status).toBe(400);
    const dbBuyer = await User.findById(buyerId);
    expect(dbBuyer.role).toBe('member');
    expect(dbBuyer.averageRating).toBe(0);

    // 4. Confirming an accepted reservation fails (409) & releases stock if the listing expired after acceptance
    const invRes = await sellerAgent.post('/api/inventory').send({
      productName: 'Near Expiry Adhesive',
      description: 'Adhesive batch expiring soon',
      category: 'Chemicals',
      availableQuantity: 50,
      unit: 'cans',
      originalPrice: 200,
      sellingPrice: 120,
      condition: 'Near Expiry',
      pickupLocation: 'Pune',
      expiryDate: futureDate(5),
    });
    const invId = invRes.body.data.inventory._id;

    const reqRes = await buyerAgent.post('/api/requests').send({
      inventoryId: invId,
      requestedQuantity: 20,
      proposedPrice: 120,
    });
    const reqId = reqRes.body.data.request._id;

    await sellerAgent.patch(`/api/requests/${reqId}/accept`).send({});

    // Simulate listing passing its expiry date before buyer confirms
    await Inventory.updateOne(
      { _id: invId },
      { $set: { expiryDate: new Date(Date.now() - 1000) } }
    );

    const lateConfirm = await buyerAgent.patch(`/api/requests/${reqId}/confirm`).send({});
    expect(lateConfirm.status).toBe(409);

    const expiredReq = await PurchaseRequest.findById(reqId);
    const updatedInv = await Inventory.findById(invId);
    expect(expiredReq.status).toBe('Expired');
    expect(expiredReq.reservedStockQuantity).toBe(0);
    expect(updatedInv.reservedQuantity).toBe(0);
    expect(sellerId).toBeTruthy();
  });
});

