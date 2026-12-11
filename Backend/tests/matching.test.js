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
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

const DAYS_MS = 24 * 60 * 60 * 1000;
const futureDate = (days) => new Date(Date.now() + days * DAYS_MS).toISOString();

async function createMember(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Biz ${unique}`,
    ownerName: 'Owner Name',
    email: `user_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 10, Industrial Layout, Bengaluru',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  return {
    user,
    token: generateToken(user._id, user.role),
  };
}

describe('Phase 4: Buyer Requirements & Rule-Based Matching', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      BuyerRequirement.deleteMany({}),
    ]);
    await disconnectDB();
  });

  describe('Buyer Requirement CRUD & Ownership Restrictions (/api/requirements)', () => {
    test('creates, lists, views, updates, closes, and deletes own buyer requirement', async () => {
      const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
      const { token: otherBuyerToken } = await createMember({ tradingRole: 'buyer' });
      const { token: sellerOnlyToken } = await createMember({ tradingRole: 'seller' });

      // Seller-only account cannot create buyer requirement
      const sellerAttempt = await request(app)
        .post('/api/requirements')
        .set('Authorization', `Bearer ${sellerOnlyToken}`)
        .send({
          productName: 'Corrugated Boxes',
          category: 'Packaging',
          description: 'Need heavy-duty corrugated boxes for shipping',
          requiredQuantity: 100,
          unit: 'boxes',
          targetPrice: 30,
          preferredLocation: 'Bengaluru',
          requiredByDate: futureDate(30),
        });
      expect(sellerAttempt.status).toBe(403);

      // Buyer creates requirement (maximumBudget auto-computed)
      const createRes = await request(app)
        .post('/api/requirements')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          productName: 'Corrugated Shipping Boxes',
          category: 'Packaging',
          description: 'Need 5-ply corrugated shipping boxes for warehouse dispatch',
          requiredQuantity: 200,
          unit: 'boxes',
          targetPrice: 30,
          preferredLocation: 'Bengaluru',
          maxDistanceKm: 100,
          minimumCondition: 'Good',
          requiredByDate: futureDate(30),
        });

      expect(createRes.status).toBe(201);
      const reqDoc = createRes.body.data.requirement;
      expect(reqDoc.buyer).toBe(buyer._id.toString());
      expect(reqDoc.maximumBudget).toBe(6000);
      expect(reqDoc.remainingQuantity).toBe(200);
      expect(reqDoc.status).toBe('Open');

      // Other buyer's GET /api/requirements never leaks this requirement
      const otherListRes = await request(app)
        .get('/api/requirements')
        .set('Authorization', `Bearer ${otherBuyerToken}`);
      expect(otherListRes.status).toBe(200);
      expect(otherListRes.body.data.items).toHaveLength(0);

      // Other buyer cannot view, update, or delete this private requirement
      const otherGet = await request(app)
        .get(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${otherBuyerToken}`);
      expect(otherGet.status).toBe(403);

      const otherPut = await request(app)
        .put(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${otherBuyerToken}`)
        .send({ targetPrice: 10 });
      expect(otherPut.status).toBe(403);

      const otherDelete = await request(app)
        .delete(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${otherBuyerToken}`);
      expect(otherDelete.status).toBe(403);

      // Owner views, updates, and closes requirement
      const ownList = await request(app)
        .get('/api/requirements/my-requirements')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(ownList.status).toBe(200);
      expect(ownList.body.data.items).toHaveLength(1);

      const updateRes = await request(app)
        .put(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ targetPrice: 35, status: 'Closed' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.requirement.status).toBe('Closed');
      expect(updateRes.body.data.requirement.maximumBudget).toBe(7000);

      // Owner deletes unfulfilled requirement
      const deleteRes = await request(app)
        .delete(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(deleteRes.status).toBe(200);
    });

    test('blocks lowering requiredQuantity below fulfilledQuantity and deleting fulfilled requirement', async () => {
      const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });

      const reqDoc = await BuyerRequirement.create({
        buyer: buyer._id,
        productName: 'HDPE Drums',
        category: 'Containers',
        description: 'Need 200L blue HDPE drums for chemical storage',
        requiredQuantity: 100,
        fulfilledQuantity: 40,
        unit: 'drums',
        targetPrice: 900,
        maximumBudget: 90000,
        preferredLocation: 'Pune',
        requiredByDate: futureDate(30),
      });

      expect(reqDoc.status).toBe('Partially Fulfilled');
      expect(reqDoc.remainingQuantity).toBe(60);

      const badResize = await request(app)
        .put(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ requiredQuantity: 30 });
      expect(badResize.status).toBe(400);

      const badDelete = await request(app)
        .delete(`/api/requirements/${reqDoc._id}`)
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(badDelete.status).toBe(400);
    });
  });

  describe('Rule-Based Matching Engine (/api/matching)', () => {
    test('scores matches transparently across product, category, quantity, price, location, condition, and expiry without reserving stock', async () => {
      const { user: buyer, token: buyerToken } = await createMember({
        businessName: 'Buyer Corp',
        tradingRole: 'both',
      });
      const { user: seller1 } = await createMember({
        businessName: 'Best Match Packaging',
        location: 'Bengaluru',
        tradingRole: 'seller',
      });
      const { user: seller2 } = await createMember({
        businessName: 'Remote Expensive Seller',
        location: 'Jaipur',
        tradingRole: 'seller',
      });

      const requirement = await BuyerRequirement.create({
        buyer: buyer._id,
        productName: 'Corrugated Shipping Boxes',
        category: 'Packaging',
        description: 'Heavy-duty 5-ply corrugated shipping boxes for warehouse dispatch',
        requiredQuantity: 100,
        unit: 'boxes',
        targetPrice: 30,
        maximumBudget: 3000,
        preferredLocation: 'Bengaluru',
        maxDistanceKm: 50,
        minimumCondition: 'Good',
        requiredByDate: futureDate(30),
      });

      // Perfect match from seller1
      const bestInv = await Inventory.create({
        seller: seller1._id,
        productName: 'Corrugated Shipping Boxes 5-Ply',
        description: 'Heavy-duty corrugated shipping boxes unused warehouse surplus',
        category: 'Packaging',
        availableQuantity: 150,
        reservedQuantity: 0,
        unit: 'boxes',
        originalPrice: 50,
        sellingPrice: 25,
        condition: 'New',
        pickupLocation: 'Bengaluru',
        expiryDate: futureDate(120),
      });

      // Lower-scoring match (different location, higher price, partial qty, near expiry before requiredByDate)
      await Inventory.create({
        seller: seller2._id,
        productName: 'Corrugated Boxes',
        description: 'Standard shipping cartons',
        category: 'Packaging',
        availableQuantity: 40,
        reservedQuantity: 0,
        unit: 'boxes',
        originalPrice: 60,
        sellingPrice: 45,
        condition: 'Near Expiry',
        pickupLocation: 'Jaipur',
        expiryDate: futureDate(10),
      });

      // Unrelated product (should be excluded / 0 score)
      await Inventory.create({
        seller: seller2._id,
        productName: 'Industrial Copper Cable',
        description: '4mm insulated electrical copper spools',
        category: 'Electrical',
        availableQuantity: 200,
        unit: 'spools',
        originalPrice: 1200,
        sellingPrice: 800,
        condition: 'New',
        pickupLocation: 'Bengaluru',
      });

      // Unavailable / Sold / Inactive / Buyer's own inventory (all must be excluded)
      await Inventory.create({
        seller: seller1._id,
        productName: 'Corrugated Shipping Boxes Sold',
        description: 'Already sold batch of corrugated shipping boxes',
        category: 'Packaging',
        availableQuantity: 0,
        unit: 'boxes',
        originalPrice: 40,
        sellingPrice: 20,
        condition: 'New',
        pickupLocation: 'Bengaluru',
      });
      await Inventory.create({
        seller: seller1._id,
        productName: 'Corrugated Shipping Boxes Inactive',
        description: 'Paused listing of corrugated shipping boxes',
        category: 'Packaging',
        availableQuantity: 100,
        unit: 'boxes',
        originalPrice: 40,
        sellingPrice: 20,
        condition: 'New',
        pickupLocation: 'Bengaluru',
        status: 'Inactive',
      });
      await Inventory.create({
        seller: buyer._id,
        productName: 'Corrugated Shipping Boxes Own',
        description: 'Buyer own listing should never match against itself',
        category: 'Packaging',
        availableQuantity: 100,
        unit: 'boxes',
        originalPrice: 40,
        sellingPrice: 20,
        condition: 'New',
        pickupLocation: 'Bengaluru',
      });

      const matchRes = await request(app)
        .get(`/api/matching/requirement/${requirement._id}`)
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(matchRes.status).toBe(200);
      const { matches, fulfillmentPlan } = matchRes.body.data;

      // Only the 2 valid Packaging matches appear (unrelated, sold, inactive, and own excluded)
      expect(matches).toHaveLength(2);
      expect(matches[0].inventory._id).toBe(bestInv._id.toString());
      expect(matches[0].matchScore).toBeGreaterThanOrEqual(85);
      expect(matches[0].matchScore).toBeGreaterThan(matches[1].matchScore);
      expect(matches[0].fulfillmentType).toBe('Full');
      expect(matches[0].scoreBreakdown).toEqual(
        expect.objectContaining({
          category: 15,
          quantity: 20,
          price: 20,
          location: 10,
          condition: 5,
          expiry: 5,
        })
      );
      expect(Array.isArray(matches[0].explanation)).toBe(true);
      expect(matches[0].explanation.length).toBeGreaterThan(0);

      expect(matches[1].fulfillmentType).toBe('Partial');
      expect(matches[1].scoreBreakdown.expiry).toBe(0);
      expect(fulfillmentPlan.isFullySatisfiableBySingleSeller).toBe(true);

      // Verify stock was NOT reserved or modified
      const freshInv = await Inventory.findById(bestInv._id);
      expect(freshInv.availableQuantity).toBe(150);
      expect(freshInv.reservedQuantity).toBe(0);
      expect(freshInv.status).toBe('Available');
    });

    test('builds multi-seller partial fulfillment plan and identifies alternative sellers', async () => {
      const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
      const { user: sellerA } = await createMember({
        businessName: 'Seller A Packaging',
        location: 'Chennai',
        tradingRole: 'seller',
      });
      const { user: sellerB } = await createMember({
        businessName: 'Seller B Packaging',
        location: 'Chennai',
        tradingRole: 'seller',
      });

      const requirement = await BuyerRequirement.create({
        buyer: buyer._id,
        productName: 'Kraft Paper Rolls',
        category: 'Packaging',
        description: 'Virgin kraft paper rolls 120 GSM for wrapping',
        requiredQuantity: 200,
        unit: 'rolls',
        targetPrice: 500,
        maximumBudget: 100000,
        preferredLocation: 'Chennai',
        minimumCondition: 'Good',
        requiredByDate: futureDate(45),
      });

      await Inventory.create({
        seller: sellerA._id,
        productName: 'Kraft Paper Rolls 120 GSM',
        description: 'Unused virgin kraft paper rolls from surplus stock',
        category: 'Packaging',
        availableQuantity: 120,
        unit: 'rolls',
        originalPrice: 700,
        sellingPrice: 480,
        condition: 'New',
        pickupLocation: 'Chennai',
      });

      await Inventory.create({
        seller: sellerB._id,
        productName: 'Kraft Paper Rolls',
        description: 'Virgin kraft paper rolls in factory packaging',
        category: 'Packaging',
        availableQuantity: 80,
        unit: 'rolls',
        originalPrice: 650,
        sellingPrice: 495,
        condition: 'Like New',
        pickupLocation: 'Chennai',
      });

      const res = await request(app)
        .get(`/api/matching/${requirement._id}?sortBy=price_asc&page=1&limit=10`)
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(res.status).toBe(200);
      const { fulfillmentPlan, matches } = res.body.data;
      expect(matches).toHaveLength(2);
      expect(fulfillmentPlan.isFullySatisfiableBySingleSeller).toBe(false);
      expect(fulfillmentPlan.canFulfillCombined).toBe(true);
      expect(fulfillmentPlan.totalAvailableAcrossMatches).toBe(200);
      expect(fulfillmentPlan.unfulfilledGap).toBe(0);
      expect(fulfillmentPlan.alternativeSellersCount).toBe(1);
      expect(fulfillmentPlan.suggestedSplit).toHaveLength(2);
      expect(fulfillmentPlan.suggestedSplit[0].allocatedQuantity).toBe(120);
      expect(fulfillmentPlan.suggestedSplit[1].allocatedQuantity).toBe(80);
    });

    test('enforces ownership on matching routes and supports filtering, pagination, and seller reverse matching', async () => {
      const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
      const { token: otherBuyerToken } = await createMember({ tradingRole: 'buyer' });
      const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

      const reqDoc = await BuyerRequirement.create({
        buyer: buyer._id,
        productName: 'Polypropylene Granules',
        category: 'Raw Materials',
        description: 'Injection molding grade polypropylene granules',
        requiredQuantity: 100,
        unit: 'kg',
        targetPrice: 120,
        maximumBudget: 12000,
        preferredLocation: 'Mumbai',
        requiredByDate: futureDate(30),
      });

      const invDoc = await Inventory.create({
        seller: seller._id,
        productName: 'Polypropylene Granules',
        description: 'Virgin polypropylene granules surplus bags',
        category: 'Raw Materials',
        availableQuantity: 100,
        unit: 'kg',
        originalPrice: 150,
        sellingPrice: 110,
        condition: 'New',
        pickupLocation: 'Mumbai',
      });

      // Another buyer cannot access matching for someone else's requirement
      const unauthorizedMatch = await request(app)
        .get(`/api/matching/requirement/${reqDoc._id}`)
        .set('Authorization', `Bearer ${otherBuyerToken}`);
      expect(unauthorizedMatch.status).toBe(403);

      // Filtering by maxPrice excludes listings above maxPrice
      const filteredOut = await request(app)
        .get(`/api/matching/requirement/${reqDoc._id}?maxPrice=100`)
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(filteredOut.status).toBe(200);
      expect(filteredOut.body.data.matches).toHaveLength(0);

      // Seller reverse-matching finds the open requirement
      const sellerMatchRes = await request(app)
        .get(`/api/matching/inventory/${invDoc._id}`)
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(sellerMatchRes.status).toBe(200);
      expect(sellerMatchRes.body.data.matches).toHaveLength(1);
      expect(sellerMatchRes.body.data.matches[0].requirement._id).toBe(reqDoc._id.toString());

      // Non-owner cannot inspect reverse matching for another seller's inventory
      const nonOwnerSellerRes = await request(app)
        .get(`/api/matching/inventory/${invDoc._id}`)
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(nonOwnerSellerRes.status).toBe(403);
    });
  });
});

