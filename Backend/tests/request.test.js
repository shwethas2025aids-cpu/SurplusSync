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
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

const futureDate = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

async function createMember(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Biz ${unique}`,
    ownerName: 'Owner',
    email: `req_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 5, Industrial Estate, Bengaluru',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  return {
    user,
    token: generateToken(user._id, user.role),
  };
}

async function createListing(sellerId, overrides = {}) {
  return Inventory.create({
    seller: sellerId,
    productName: 'Corrugated Shipping Boxes',
    description: 'Heavy-duty 5-ply corrugated boxes unused warehouse surplus',
    category: 'Packaging',
    availableQuantity: 100,
    reservedQuantity: 0,
    unit: 'boxes',
    originalPrice: 50,
    sellingPrice: 30,
    condition: 'New',
    pickupLocation: 'Bengaluru',
    ...overrides,
  });
}

async function createRequirement(buyerId, overrides = {}) {
  return BuyerRequirement.create({
    buyer: buyerId,
    productName: 'Corrugated Shipping Boxes',
    category: 'Packaging',
    description: 'Need heavy-duty corrugated boxes for factory dispatch',
    requiredQuantity: 200,
    unit: 'boxes',
    targetPrice: 30,
    maximumBudget: 6000,
    preferredLocation: 'Bengaluru',
    requiredByDate: futureDate(30),
    ...overrides,
  });
}

describe('Phase 5: Multiple Seller Requests, Negotiation, and Atomic Reservation', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
      PurchaseRequest.deleteMany({}),
    ]);
    await disconnectDB();
  });

  test('handles requests to 3 sellers independently: one rejects, two accept for partial fulfillment, and buyer compares offers', async () => {
    const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: sellerA, token: sellerAToken } = await createMember({
      businessName: 'Seller A',
      tradingRole: 'seller',
    });
    const { user: sellerB, token: sellerBToken } = await createMember({
      businessName: 'Seller B',
      tradingRole: 'seller',
    });
    const { user: sellerC, token: sellerCToken } = await createMember({
      businessName: 'Seller C',
      tradingRole: 'seller',
    });

    const requirement = await createRequirement(buyer._id, { requiredQuantity: 200 });
    const invA = await createListing(sellerA._id, { availableQuantity: 120, sellingPrice: 28 });
    const invB = await createListing(sellerB._id, { availableQuantity: 80, sellingPrice: 29 });
    const invC = await createListing(sellerC._id, { availableQuantity: 150, sellingPrice: 30 });

    // Buyer sends 3 independent requests for the same requirement
    const reqARes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: invA._id,
        requirementId: requirement._id,
        requestedQuantity: 120,
        proposedPrice: 27,
        message: 'Offer to Seller A',
      });
    const reqBRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: invB._id,
        requirementId: requirement._id,
        requestedQuantity: 80,
        proposedPrice: 28,
        message: 'Offer to Seller B',
      });
    const reqCRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: invC._id,
        requirementId: requirement._id,
        requestedQuantity: 150,
        proposedPrice: 26,
        message: 'Offer to Seller C',
      });

    expect(reqARes.status).toBe(201);
    expect(reqBRes.status).toBe(201);
    expect(reqCRes.status).toBe(201);

    const reqAId = reqARes.body.data.request._id;
    const reqBId = reqBRes.body.data.request._id;
    const reqCId = reqCRes.body.data.request._id;

    // Duplicate active request for same buyer + inventory + requirement must fail with 409
    const duplicateRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: invA._id,
        requirementId: requirement._id,
        requestedQuantity: 50,
        proposedPrice: 27,
      });
    expect(duplicateRes.status).toBe(409);

    // Sending requests must NEVER reserve stock
    const [freshA0, freshB0, freshC0] = await Promise.all([
      Inventory.findById(invA._id),
      Inventory.findById(invB._id),
      Inventory.findById(invC._id),
    ]);
    expect(freshA0.reservedQuantity).toBe(0);
    expect(freshB0.reservedQuantity).toBe(0);
    expect(freshC0.reservedQuantity).toBe(0);

    // Seller C rejects -> only Seller C's request becomes Rejected; A and B stay Pending
    const rejectC = await request(app)
      .patch(`/api/requests/${reqCId}/reject`)
      .set('Authorization', `Bearer ${sellerCToken}`)
      .send({ message: 'Price too low' });
    expect(rejectC.status).toBe(200);
    expect(rejectC.body.data.request.status).toBe('Rejected');

    const sentCheck = await request(app)
      .get('/api/requests/sent')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(sentCheck.body.data.items).toHaveLength(3);
    const statusesById = Object.fromEntries(
      sentCheck.body.data.items.map((r) => [r._id, r.status])
    );
    expect(statusesById[reqAId]).toBe('Pending');
    expect(statusesById[reqBId]).toBe('Pending');
    expect(statusesById[reqCId]).toBe('Rejected');

    // Seller A accepts (reserves 120) and Seller B accepts (reserves 80) -> partial fulfillment 120 + 80 = 200
    const acceptA = await request(app)
      .patch(`/api/requests/${reqAId}/accept`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ message: 'Deal confirmed by Seller A' });
    expect(acceptA.status).toBe(200);
    expect(acceptA.body.data.request.status).toBe('Accepted');
    expect(acceptA.body.data.request.reservedStockQuantity).toBe(120);
    expect(acceptA.body.data.request.reservationExpiresAt).toBeTruthy();

    const acceptB = await request(app)
      .patch(`/api/requests/${reqBId}/accept`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ message: 'Deal confirmed by Seller B' });
    expect(acceptB.status).toBe(200);
    expect(acceptB.body.data.request.status).toBe('Accepted');
    expect(acceptB.body.data.request.reservedStockQuantity).toBe(80);

    const [freshA1, freshB1] = await Promise.all([
      Inventory.findById(invA._id),
      Inventory.findById(invB._id),
    ]);
    expect(freshA1.reservedQuantity).toBe(120);
    expect(freshA1.status).toBe('Reserved');
    expect(freshB1.reservedQuantity).toBe(80);
    expect(freshB1.status).toBe('Reserved');

    // Buyer compares all offers for the requirement
    const compareRes = await request(app)
      .get(`/api/requests/requirement/${requirement._id}/offers`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(compareRes.status).toBe(200);
    const { comparisonSummary, offers } = compareRes.body.data;
    expect(offers).toHaveLength(3);
    expect(comparisonSummary.acceptedCount).toBe(2);
    expect(comparisonSummary.rejectedCount).toBe(1);
    expect(comparisonSummary.acceptedTotalQuantity).toBe(200);
    expect(comparisonSummary.remainingNeededAfterAccepted).toBe(0);
    expect(comparisonSummary.bestAcceptedOfferPrice).toBe(27);
  });

  test('supports seller counteroffer, negotiation history, buyer acceptance/rejection, and cancellation stock release', async () => {
    const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });
    const inv1 = await createListing(seller._id, { availableQuantity: 100 });
    const inv2 = await createListing(seller._id, {
      productName: 'Packaging Tape',
      availableQuantity: 50,
    });

    // Flow 1: Counteroffer -> Buyer accepts counteroffer -> Buyer later cancels & releases stock
    const create1 = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: inv1._id,
        requestedQuantity: 80,
        proposedPrice: 24,
        message: 'Initial offer',
      });
    const req1Id = create1.body.data.request._id;

    const counterRes = await request(app)
      .patch(`/api/requests/${req1Id}/counteroffer`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        counterOfferPrice: 28,
        counterOfferQuantity: 60,
        message: 'Can supply 60 boxes at 28 each',
      });
    expect(counterRes.status).toBe(200);
    expect(counterRes.body.data.request.status).toBe('Counter Offered');
    expect(counterRes.body.data.request.counterOfferPrice).toBe(28);
    expect(counterRes.body.data.request.counterOfferQuantity).toBe(60);

    // Submitting a counteroffer must NOT reserve stock
    let freshInv1 = await Inventory.findById(inv1._id);
    expect(freshInv1.reservedQuantity).toBe(0);

    // Buyer accepts counteroffer -> stock reserved for 60 units
    const acceptCounter = await request(app)
      .patch(`/api/requests/${req1Id}/accept-counteroffer`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ message: 'Accepted your counteroffer' });
    expect(acceptCounter.status).toBe(200);
    expect(acceptCounter.body.data.request.status).toBe('Accepted');
    expect(acceptCounter.body.data.request.agreedQuantity).toBe(60);
    expect(acceptCounter.body.data.request.agreedUnitPrice).toBe(28);
    expect(acceptCounter.body.data.request.negotiationHistory).toHaveLength(3);
    expect(acceptCounter.body.data.request.negotiationHistory.map((h) => h.action)).toEqual([
      'Created',
      'Counter Offered',
      'Counter Offer Accepted',
    ]);

    freshInv1 = await Inventory.findById(inv1._id);
    expect(freshInv1.reservedQuantity).toBe(60);
    expect(freshInv1.status).toBe('Partially Reserved');

    // Buyer cancels accepted request -> reserved stock released back to 0
    const cancelRes = await request(app)
      .patch(`/api/requests/${req1Id}/cancel`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ message: 'No longer needed' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.request.status).toBe('Cancelled');
    expect(cancelRes.body.data.request.reservedStockQuantity).toBe(0);

    freshInv1 = await Inventory.findById(inv1._id);
    expect(freshInv1.reservedQuantity).toBe(0);
    expect(freshInv1.status).toBe('Available');

    // Flow 2: Counteroffer -> Buyer rejects counteroffer
    const create2 = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: inv2._id,
        requestedQuantity: 30,
        proposedPrice: 20,
      });
    const req2Id = create2.body.data.request._id;

    await request(app)
      .patch(`/api/requests/${req2Id}/counteroffer`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ counterOfferPrice: 35 });

    const rejectCounter = await request(app)
      .patch(`/api/requests/${req2Id}/reject-counteroffer`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ message: 'Too expensive' });
    expect(rejectCounter.status).toBe(200);
    expect(rejectCounter.body.data.request.status).toBe('Rejected');

    const freshInv2 = await Inventory.findById(inv2._id);
    expect(freshInv2.reservedQuantity).toBe(0);
  });

  test('prevents overselling under simultaneous acceptance attempts, blocks insufficient stock, and prevents repeated acceptance', async () => {
    const { token: buyer1Token } = await createMember({ tradingRole: 'buyer' });
    const { token: buyer2Token } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

    const limitedListing = await createListing(seller._id, { availableQuantity: 100 });

    const req1Res = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({
        inventoryId: limitedListing._id,
        requestedQuantity: 70,
        proposedPrice: 30,
      });
    const req2Res = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({
        inventoryId: limitedListing._id,
        requestedQuantity: 60,
        proposedPrice: 30,
      });

    const req1Id = req1Res.body.data.request._id;
    const req2Id = req2Res.body.data.request._id;

    // Two simultaneous accept calls for 70 + 60 = 130 units against 100 available
    const [res1, res2] = await Promise.all([
      request(app)
        .patch(`/api/requests/${req1Id}/accept`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({}),
      request(app)
        .patch(`/api/requests/${req2Id}/accept`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({}),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const updatedListing = await Inventory.findById(limitedListing._id);
    expect(updatedListing.reservedQuantity).toBeLessThanOrEqual(100);
    expect([60, 70]).toContain(updatedListing.reservedQuantity);

    const winnerId = res1.status === 200 ? req1Id : req2Id;
    const loserId = res1.status === 200 ? req2Id : req1Id;

    // Loser request remains Pending (not accepted) and subsequent accept still fails due to insufficient stock
    const loserDoc = await PurchaseRequest.findById(loserId);
    expect(loserDoc.status).toBe('Pending');

    const retryLoser = await request(app)
      .patch(`/api/requests/${loserId}/accept`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({});
    expect(retryLoser.status).toBe(409);

    // Repeated acceptance on winner request must NEVER reserve stock twice
    const repeatWinner = await request(app)
      .patch(`/api/requests/${winnerId}/accept`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({});
    expect(repeatWinner.status).toBe(409);

    const finalListing = await Inventory.findById(limitedListing._id);
    expect(finalListing.reservedQuantity).toBe(updatedListing.reservedQuantity);
  });

  test('enforces strict participant and role authorization on request endpoints', async () => {
    const { token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { token: otherBuyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });
    const { token: otherSellerToken } = await createMember({ tradingRole: 'seller' });

    const listing = await createListing(seller._id, { availableQuantity: 50 });

    const createRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        inventoryId: listing._id,
        requestedQuantity: 20,
        proposedPrice: 30,
      });
    const reqId = createRes.body.data.request._id;

    // Seller-only cannot view/accept/reject another seller's request
    expect(
      (await request(app).get(`/api/requests/${reqId}`).set('Authorization', `Bearer ${otherSellerToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).patch(`/api/requests/${reqId}/accept`).set('Authorization', `Bearer ${otherSellerToken}`).send({})).status
    ).toBe(403);
    expect(
      (await request(app).patch(`/api/requests/${reqId}/reject`).set('Authorization', `Bearer ${otherSellerToken}`).send({})).status
    ).toBe(403);

    // Buyer cannot accept their own request (also blocked by seller capability or ownership)
    expect(
      (await request(app).patch(`/api/requests/${reqId}/accept`).set('Authorization', `Bearer ${buyerToken}`).send({})).status
    ).toBe(403);

    // Other buyer cannot view or cancel someone else's request
    expect(
      (await request(app).get(`/api/requests/${reqId}`).set('Authorization', `Bearer ${otherBuyerToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).patch(`/api/requests/${reqId}/cancel`).set('Authorization', `Bearer ${otherBuyerToken}`).send({})).status
    ).toBe(403);

    // Seller receives their request in /received
    const receivedRes = await request(app)
      .get('/api/requests/received')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(receivedRes.status).toBe(200);
    expect(receivedRes.body.data.items).toHaveLength(1);
    expect(receivedRes.body.data.items[0]._id).toBe(reqId);
  });
});

