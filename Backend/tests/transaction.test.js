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
const { Notification } = require('../models/Notification');
const { Activity } = require('../models/Activity');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

const futureDate = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

async function createMember(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Biz ${unique}`,
    ownerName: 'Owner',
    email: `tx_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 14, Industrial Estate, Bengaluru',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  return {
    user,
    token: generateToken(user._id, user.role),
  };
}

/**
 * Helper: runs full Phase 5-6 happy path up to Buyer Confirmed for a seller's inventory.
 */
async function createConfirmedRequest({
  buyerToken,
  sellerToken,
  inventoryId,
  requirementId = null,
  quantity,
  price,
}) {
  const reqRes = await request(app)
    .post('/api/requests')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({
      inventoryId,
      requirementId,
      requestedQuantity: quantity,
      proposedPrice: price,
    });
  const requestId = reqRes.body.data.request._id;

  await request(app)
    .patch(`/api/requests/${requestId}/accept`)
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({});

  await request(app)
    .patch(`/api/requests/${requestId}/confirm`)
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({});

  return requestId;
}

describe('Phase 7: Transaction Management, Split Fulfillment & Completion', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Transaction.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Transaction.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
    await disconnectDB();
  });

  test('creates transaction only from Buyer Confirmed requests and prevents duplicates (including concurrent attempts)', async () => {
    const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

    const inv = await Inventory.create({
      seller: seller._id,
      productName: 'Industrial Pallets',
      description: 'Heat-treated wooden pallets surplus stock',
      category: 'Logistics',
      availableQuantity: 100,
      unit: 'pallets',
      originalPrice: 600,
      sellingPrice: 400,
      condition: 'New',
      pickupLocation: 'Chennai',
    });

    // Reject creation from Pending, Accepted, Expired, and Cancelled requests
    for (const badStatus of ['Pending', 'Accepted', 'Expired', 'Cancelled']) {
      const badReq = await PurchaseRequest.create({
        buyer: buyer._id,
        seller: seller._id,
        inventory: inv._id,
        requestedQuantity: 10,
        proposedPrice: 400,
        totalProposedAmount: 4000,
        status: badStatus,
      });

      const badTxRes = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ purchaseRequestId: badReq._id });
      expect(badTxRes.status).toBe(400);
      await PurchaseRequest.deleteOne({ _id: badReq._id });
    }

    // Create a valid Buyer Confirmed request for 30 units
    const confirmedReqId = await createConfirmedRequest({
      buyerToken,
      sellerToken,
      inventoryId: inv._id,
      quantity: 30,
      price: 400,
    });

    // Concurrent duplicate transaction creation attempts -> exactly 1 succeeds (201), 1 fails (409)
    const [txRes1, txRes2] = await Promise.all([
      request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          purchaseRequestId: confirmedReqId,
          pickupDetails: { location: 'Chennai Port Gate 2' },
        }),
      request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ purchaseRequestId: confirmedReqId }),
    ]);

    expect([txRes1.status, txRes2.status].sort()).toEqual([201, 409]);
    const totalCount = await Transaction.countDocuments({ purchaseRequest: confirmedReqId });
    expect(totalCount).toBe(1);

    // Sequential duplicate attempt also rejected with 409
    const dupRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ purchaseRequestId: confirmedReqId });
    expect(dupRes.status).toBe(409);

    // Reserved stock remains intact at 30 until completion
    const freshInv = await Inventory.findById(inv._id);
    expect(freshInv.availableQuantity).toBe(100);
    expect(freshInv.reservedQuantity).toBe(30);
  });

  test('supports split fulfillment across multiple sellers with independent completion, stock settlement, and requirement updates', async () => {
    const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: sellerA, token: sellerAToken } = await createMember({
      businessName: 'Seller A',
      tradingRole: 'seller',
    });
    const { user: sellerB, token: sellerBToken } = await createMember({
      businessName: 'Seller B',
      tradingRole: 'seller',
    });
    const { user: sellerC } = await createMember({
      businessName: 'Seller C',
      tradingRole: 'seller',
    });

    const requirement = await BuyerRequirement.create({
      buyer: buyer._id,
      productName: 'Kraft Paper Rolls',
      category: 'Packaging',
      description: 'Need 200 rolls of virgin kraft paper',
      requiredQuantity: 200,
      unit: 'rolls',
      targetPrice: 500,
      maximumBudget: 100000,
      preferredLocation: 'Mumbai',
      requiredByDate: futureDate(30),
    });

    const invA = await Inventory.create({
      seller: sellerA._id,
      productName: 'Kraft Paper Rolls A',
      description: 'Virgin kraft paper rolls batch A',
      category: 'Packaging',
      availableQuantity: 150,
      unit: 'rolls',
      originalPrice: 650,
      sellingPrice: 480,
      condition: 'New',
      pickupLocation: 'Mumbai',
    });
    const invB = await Inventory.create({
      seller: sellerB._id,
      productName: 'Kraft Paper Rolls B',
      description: 'Virgin kraft paper rolls batch B',
      category: 'Packaging',
      availableQuantity: 80,
      unit: 'rolls',
      originalPrice: 650,
      sellingPrice: 495,
      condition: 'New',
      pickupLocation: 'Mumbai',
    });
    const invC = await Inventory.create({
      seller: sellerC._id,
      productName: 'Kraft Paper Rolls C',
      description: 'Virgin kraft paper rolls batch C',
      category: 'Packaging',
      availableQuantity: 100,
      unit: 'rolls',
      originalPrice: 650,
      sellingPrice: 500,
      condition: 'New',
      pickupLocation: 'Mumbai',
    });

    // Send competing unreserved Pending request to Seller C
    const pendingReqC = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: invC._id,
        requirementId: requirement._id,
        requestedQuantity: 100,
        proposedPrice: 490,
      });
    const reqCId = pendingReqC.body.data.request._id;

    // Confirm requests from Seller A (120) and Seller B (80)
    const reqAId = await createConfirmedRequest({
      buyerToken,
      sellerToken: sellerAToken,
      inventoryId: invA._id,
      requirementId: requirement._id,
      quantity: 120,
      price: 480,
    });
    const reqBId = await createConfirmedRequest({
      buyerToken,
      sellerToken: sellerBToken,
      inventoryId: invB._id,
      requirementId: requirement._id,
      quantity: 80,
      price: 495,
    });

    // Create independent transactions for Seller A and Seller B
    const createTxA = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ purchaseRequestId: reqAId });
    const createTxB = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ purchaseRequestId: reqBId });

    expect(createTxA.status).toBe(201);
    expect(createTxB.status).toBe(201);
    const txAId = createTxA.body.data.transaction._id;
    const txBId = createTxB.body.data.transaction._id;

    // Seller A transitions through Preparing -> Ready for Pickup -> Dispatched -> Delivered
    for (const nextStatus of ['Preparing', 'Ready for Pickup', 'Dispatched', 'Delivered']) {
      const stepRes = await request(app)
        .patch(`/api/transactions/${txAId}/status`)
        .set('Authorization', `Bearer ${sellerAToken}`)
        .send({ status: nextStatus, note: `Step ${nextStatus}` });
      expect(stepRes.status).toBe(200);
      expect(stepRes.body.data.transaction.status).toBe(nextStatus);
    }

    // Buyer confirms delivery on Seller A's transaction -> idempotent completion
    const completeARes = await request(app)
      .patch(`/api/transactions/${txAId}/confirm-delivery`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ note: 'Batch A received' });
    expect(completeARes.status).toBe(200);
    expect(completeARes.body.data.transaction.status).toBe('Completed');
    expect(completeARes.body.data.transaction.statusHistory).toHaveLength(6);

    // Repeat completion call -> idempotent, must NOT deduct stock or credit requirement twice!
    const repeatCompleteA = await request(app)
      .put(`/api/transactions/${txAId}/complete`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({});
    expect(repeatCompleteA.status).toBe(200);

    // Check stock accounting on invA: 150 available - 120 sold = 30 available, 0 reserved
    const freshInvA = await Inventory.findById(invA._id);
    expect(freshInvA.availableQuantity).toBe(30);
    expect(freshInvA.reservedQuantity).toBe(0);
    expect(freshInvA.status).toBe('Available');

    // Seller B's transaction remains independent in 'Confirmed' until Seller B fulfills it
    const freshTxB = await Transaction.findById(txBId);
    expect(freshTxB.status).toBe('Confirmed');

    // Requirement is now Partially Fulfilled (120 / 200, 80 remaining)
    let freshReq = await BuyerRequirement.findById(requirement._id);
    expect(freshReq.fulfilledQuantity).toBe(120);
    expect(freshReq.remainingQuantity).toBe(80);
    expect(freshReq.status).toBe('Partially Fulfilled');
    expect(freshReq.sellerContributions).toHaveLength(1);

    // Seller B marks Ready for Pickup and Buyer confirms delivery
    const readyB = await request(app)
      .put(`/api/transactions/${txBId}/ready`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({});
    expect(readyB.status).toBe(200);
    expect(readyB.body.data.transaction.status).toBe('Ready for Pickup');

    const completeBRes = await request(app)
      .patch(`/api/transactions/${txBId}/confirm-delivery`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({});
    expect(completeBRes.status).toBe(200);

    // invB: 80 - 80 = 0 -> status 'Sold'
    const freshInvB = await Inventory.findById(invB._id);
    expect(freshInvB.availableQuantity).toBe(0);
    expect(freshInvB.reservedQuantity).toBe(0);
    expect(freshInvB.status).toBe('Sold');

    // Requirement is now Fulfilled (200 / 200, 0 remaining), and unreserved Pending request C is closed
    freshReq = await BuyerRequirement.findById(requirement._id);
    expect(freshReq.fulfilledQuantity).toBe(200);
    expect(freshReq.remainingQuantity).toBe(0);
    expect(freshReq.status).toBe('Fulfilled');
    expect(freshReq.sellerContributions).toHaveLength(2);

    const freshReqC = await PurchaseRequest.findById(reqCId);
    expect(freshReqC.status).toBe('Cancelled');

    // Requirement transactions endpoint & buyer/seller listing endpoints
    const reqTxList = await request(app)
      .get(`/api/transactions/requirement/${requirement._id}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(reqTxList.status).toBe(200);
    expect(reqTxList.body.data.transactions).toHaveLength(2);
    expect(reqTxList.body.data.summary.completedTransactions).toBe(2);

    const sellerATxList = await request(app)
      .get('/api/transactions/seller')
      .set('Authorization', `Bearer ${sellerAToken}`);
    expect(sellerATxList.status).toBe(200);
    expect(sellerATxList.body.data.items).toHaveLength(1);

    // Completed trade stats and notifications/activities recorded
    const updatedBuyer = await User.findById(buyer._id);
    const updatedSellerA = await User.findById(sellerA._id);
    expect(updatedBuyer.completedTradesCount).toBe(2);
    expect(updatedSellerA.completedTradesCount).toBe(1);

    const txNotes = await Notification.find({ type: 'TRANSACTION_UPDATE' });
    const txCompletedActs = await Activity.find({ type: 'TRANSACTION_COMPLETED' });
    expect(txNotes.length).toBeGreaterThanOrEqual(4);
    expect(txCompletedActs.length).toBeGreaterThanOrEqual(4);
  });

  test('enforces valid/invalid status transitions, authorization, and eligible transaction cancellation stock release', async () => {
    const { token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { token: otherUserToken } = await createMember({ tradingRole: 'both' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

    const inv = await Inventory.create({
      seller: seller._id,
      productName: 'Steel Pipes',
      description: 'Galvanized steel pipes unused stock',
      category: 'Metals',
      availableQuantity: 50,
      unit: 'pipes',
      originalPrice: 800,
      sellingPrice: 600,
      condition: 'New',
      pickupLocation: 'Pune',
    });

    const confirmedReqId = await createConfirmedRequest({
      buyerToken,
      sellerToken,
      inventoryId: inv._id,
      quantity: 20,
      price: 600,
    });

    const txRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ purchaseRequestId: confirmedReqId });
    const txId = txRes.body.data.transaction._id;

    // Invalid status jump: Confirmed -> Delivered must be rejected (400)
    const invalidJump = await request(app)
      .patch(`/api/transactions/${txId}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'Delivered' });
    expect(invalidJump.status).toBe(400);

    // Buyer cannot confirm delivery while transaction is still Confirmed (400)
    const earlyConfirm = await request(app)
      .patch(`/api/transactions/${txId}/confirm-delivery`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({});
    expect(earlyConfirm.status).toBe(400);

    // Authorization checks: buyer cannot update seller status, seller cannot confirm delivery, stranger cannot view
    expect(
      (await request(app).patch(`/api/transactions/${txId}/status`).set('Authorization', `Bearer ${buyerToken}`).send({ status: 'Preparing' })).status
    ).toBe(403);
    expect(
      (await request(app).patch(`/api/transactions/${txId}/confirm-delivery`).set('Authorization', `Bearer ${sellerToken}`).send({})).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/transactions/${txId}`).set('Authorization', `Bearer ${otherUserToken}`)).status
    ).toBe(403);

    // Seller moves to Preparing, then Buyer cancels eligible transaction -> reserved stock released once
    await request(app)
      .patch(`/api/transactions/${txId}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'Preparing' });

    const cancelRes = await request(app)
      .patch(`/api/transactions/${txId}/cancel`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ reason: 'Schedule changed' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.transaction.status).toBe('Cancelled');

    // Repeated cancellation rejected without double-releasing stock
    const repeatCancel = await request(app)
      .patch(`/api/transactions/${txId}/cancel`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({});
    expect(repeatCancel.status).toBe(409);

    const freshInv = await Inventory.findById(inv._id);
    expect(freshInv.availableQuantity).toBe(50);
    expect(freshInv.reservedQuantity).toBe(0);
    expect(freshInv.status).toBe('Available');
  });

  test('preserves reserved stock and requirement state if transaction creation fails', async () => {
    const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

    const requirement = await BuyerRequirement.create({
      buyer: buyer._id,
      productName: 'Aluminum Sheets',
      category: 'Metals',
      description: '2mm aluminum sheets needed for fabrication',
      requiredQuantity: 50,
      unit: 'sheets',
      targetPrice: 900,
      maximumBudget: 45000,
      preferredLocation: 'Delhi',
      requiredByDate: futureDate(30),
    });

    const inv = await Inventory.create({
      seller: seller._id,
      productName: 'Aluminum Sheets 2mm',
      description: 'Surplus 2mm aluminum sheets',
      category: 'Metals',
      availableQuantity: 50,
      unit: 'sheets',
      originalPrice: 1100,
      sellingPrice: 850,
      condition: 'New',
      pickupLocation: 'Delhi',
    });

    const confirmedReqId = await createConfirmedRequest({
      buyerToken,
      sellerToken,
      inventoryId: inv._id,
      requirementId: requirement._id,
      quantity: 25,
      price: 850,
    });

    // Simulate unexpected DB error during Transaction.create
    jest.spyOn(Transaction, 'create').mockRejectedValueOnce(new Error('Simulated DB write error'));

    const failedCreate = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ purchaseRequestId: confirmedReqId });
    expect(failedCreate.status).toBe(500);

    // Reserved stock, Buyer Confirmed request, and BuyerRequirement remain intact
    const freshInv = await Inventory.findById(inv._id);
    const freshReq = await PurchaseRequest.findById(confirmedReqId);
    const freshBuyerReq = await BuyerRequirement.findById(requirement._id);
    expect(freshInv.availableQuantity).toBe(50);
    expect(freshInv.reservedQuantity).toBe(25);
    expect(freshReq.status).toBe('Buyer Confirmed');
    expect(freshBuyerReq.fulfilledQuantity).toBe(0);
    expect(freshBuyerReq.remainingQuantity).toBe(50);
  });
});

