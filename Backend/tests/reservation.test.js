process.env.NODE_ENV = 'test';

const path = require('path');
const dotenv = require('dotenv');
const request = require('supertest');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB } = require('../config/db');
const { app } = require('../server');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { Notification } = require('../models/Notification');
const { Activity } = require('../models/Activity');
const {
  expireSingleReservation,
  processExpiredReservations,
  startReservationExpiryJob,
  stopReservationExpiryJob,
  isReservationExpiryJobRunning,
} = require('../services/reservationService');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

async function createMember(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Biz ${unique}`,
    ownerName: 'Owner',
    email: `res_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 8, Industrial Area, Bengaluru',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  return {
    user,
    token: generateToken(user._id, user.role),
  };
}

async function createAcceptedReservation({
  buyerId,
  sellerId,
  availableQuantity = 100,
  reservedQty = 60,
  expiresInMs = 30 * 60 * 1000,
}) {
  const inventory = await Inventory.create({
    seller: sellerId,
    productName: 'Industrial Stretch Film',
    description: 'High-tensile LLDPE stretch wrap rolls in factory cartons',
    category: 'Packaging',
    availableQuantity,
    reservedQuantity: reservedQty,
    unit: 'rolls',
    originalPrice: 400,
    sellingPrice: 280,
    condition: 'New',
    pickupLocation: 'Bengaluru',
  });

  const purchaseRequest = await PurchaseRequest.create({
    buyer: buyerId,
    seller: sellerId,
    inventory: inventory._id,
    requestedQuantity: reservedQty,
    proposedPrice: 280,
    agreedQuantity: reservedQty,
    agreedUnitPrice: 280,
    totalProposedAmount: reservedQty * 280,
    status: 'Accepted',
    reservedStockQuantity: reservedQty,
    reservationExpiresAt: new Date(Date.now() + expiresInMs),
    negotiationHistory: [
      {
        action: 'Created',
        status: 'Pending',
        actor: buyerId,
        actorRole: 'buyer',
        quantity: reservedQty,
        pricePerUnit: 280,
      },
      {
        action: 'Accepted',
        status: 'Accepted',
        actor: sellerId,
        actorRole: 'seller',
        quantity: reservedQty,
        pricePerUnit: 280,
      },
    ],
  });

  return { inventory, purchaseRequest };
}

describe('Phase 6: Reservation Expiration, Confirmation, Cancellation & Concurrency', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    stopReservationExpiryJob();
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
  });

  afterEach(() => {
    stopReservationExpiryJob();
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      PurchaseRequest.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
    await disconnectDB();
  });

  test('seller acceptance sets reservationExpiresAt from env, buyer confirms idempotently, and confirmed reservations never expire', async () => {
    process.env.RESERVATION_EXPIRY_MINUTES = '45';

    const { token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

    const inv = await Inventory.create({
      seller: seller._id,
      productName: 'HDPE Jerry Cans',
      description: '20L heavy-duty HDPE jerry cans unused batch',
      category: 'Containers',
      availableQuantity: 100,
      unit: 'cans',
      originalPrice: 200,
      sellingPrice: 140,
      condition: 'New',
      pickupLocation: 'Pune',
    });

    const createRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ inventoryId: inv._id, requestedQuantity: 40, proposedPrice: 140 });
    const reqId = createRes.body.data.request._id;

    const beforeAccept = Date.now();
    const acceptRes = await request(app)
      .patch(`/api/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({});
    expect(acceptRes.status).toBe(200);

    const expiresAt = new Date(acceptRes.body.data.request.reservationExpiresAt).getTime();
    // Should be ~45 minutes from now
    expect(expiresAt - beforeAccept).toBeGreaterThan(44 * 60 * 1000);
    expect(expiresAt - beforeAccept).toBeLessThan(46 * 60 * 1000);

    // Check reservation-status endpoint
    const statusRes = await request(app)
      .get(`/api/requests/${reqId}/reservation-status`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.isReserved).toBe(true);
    expect(statusRes.body.data.remainingSeconds).toBeGreaterThan(2600);

    // Buyer confirms before expiry
    const confirmRes = await request(app)
      .patch(`/api/requests/${reqId}/confirm`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ message: 'Confirmed for pickup' });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.request.status).toBe('Buyer Confirmed');
    expect(confirmRes.body.data.request.confirmedAt).toBeTruthy();

    // Repeated confirm is idempotent and never doubles reserved stock
    const repeatConfirmRes = await request(app)
      .patch(`/api/requests/${reqId}/confirm`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({});
    expect(repeatConfirmRes.status).toBe(200);
    expect(repeatConfirmRes.body.data.request.status).toBe('Buyer Confirmed');

    const freshInv = await Inventory.findById(inv._id);
    expect(freshInv.reservedQuantity).toBe(40);
    expect(freshInv.availableQuantity).toBe(100);

    // Notifications and activities recorded for confirmation
    const confirmNotes = await Notification.find({ type: 'RESERVATION_CONFIRMED' });
    const confirmActivities = await Activity.find({ type: 'RESERVATION_CONFIRMED' });
    expect(confirmNotes.length).toBeGreaterThanOrEqual(2);
    expect(confirmActivities.length).toBeGreaterThanOrEqual(2);

    // Even if reservationExpiresAt is now in the past, Buyer Confirmed requests MUST NOT expire
    await PurchaseRequest.updateOne(
      { _id: reqId },
      { $set: { reservationExpiresAt: new Date(Date.now() - 60000) } }
    );
    const sweepResult = await processExpiredReservations();
    expect(sweepResult.processedCount).toBe(0);

    const stillConfirmed = await PurchaseRequest.findById(reqId);
    expect(stillConfirmed.status).toBe('Buyer Confirmed');

    process.env.RESERVATION_EXPIRY_MINUTES = '30';
  });

  test('expires overdue reservations, blocks post-expiry confirmation, notifies watchers, and prevents double stock release', async () => {
    const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller } = await createMember({ tradingRole: 'seller' });
    const { user: watcher } = await createMember({ tradingRole: 'buyer' });

    const { inventory, purchaseRequest } = await createAcceptedReservation({
      buyerId: buyer._id,
      sellerId: seller._id,
      availableQuantity: 100,
      reservedQty: 60,
      expiresInMs: -5000, // Already expired 5 seconds ago
    });

    // Add second active reservation (25 units) that has NOT expired, and attach watcher
    await Inventory.updateOne({ _id: inventory._id }, { $set: { reservedQuantity: 85 } });
    await User.updateOne({ _id: watcher._id }, { $addToSet: { watchlist: inventory._id } });

    // Confirming an overdue reservation must fail (409) and release only its 60 units
    const lateConfirm = await request(app)
      .patch(`/api/requests/${purchaseRequest._id}/confirm`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({});
    expect(lateConfirm.status).toBe(409);

    let updatedInv = await Inventory.findById(inventory._id);
    expect(updatedInv.reservedQuantity).toBe(25); // 85 - 60 = 25 (other reservation preserved!)
    expect(updatedInv.status).toBe('Partially Reserved');

    // Repeated expiry processing must NOT release stock again
    const [sweep1, sweep2] = await Promise.all([
      processExpiredReservations(),
      processExpiredReservations(),
    ]);
    expect(sweep1.processedCount).toBe(0);
    expect(sweep2.processedCount).toBe(0);

    updatedInv = await Inventory.findById(inventory._id);
    expect(updatedInv.reservedQuantity).toBe(25);

    // Watcher notified of released stock & buyer/seller notified of expiry
    const expiryNotes = await Notification.find({ type: 'RESERVATION_EXPIRED' });
    const watcherNotes = await Notification.find({
      recipient: watcher._id,
      type: 'STOCK_AVAILABLE',
    });
    expect(expiryNotes).toHaveLength(2);
    expect(watcherNotes).toHaveLength(1);
  });

  test('handles concurrent confirmation vs expiry and concurrent cancellation vs expiry safely', async () => {
    const { user: buyer1, token: buyer1Token } = await createMember({ tradingRole: 'buyer' });
    const { user: buyer2, token: buyer2Token } = await createMember({ tradingRole: 'buyer' });
    const { user: seller } = await createMember({ tradingRole: 'seller' });

    // Case 1: Concurrent confirmation vs expiry
    const { inventory: inv1, purchaseRequest: req1 } = await createAcceptedReservation({
      buyerId: buyer1._id,
      sellerId: seller._id,
      availableQuantity: 100,
      reservedQty: 50,
      expiresInMs: -100, // At boundary where expiry job can claim it while buyer confirms
    });

    // Note: confirmRequest checks reservationExpiresAt <= now before atomic update; test racing atomic paths
    // by setting expiresInMs slightly positive for confirm query vs direct expiry, OR racing two expire calls & cancel
    await PurchaseRequest.updateOne(
      { _id: req1._id },
      { $set: { reservationExpiresAt: new Date(Date.now() + 2000) } }
    );
    const [confirmRace, expireRace] = await Promise.all([
      request(app)
        .patch(`/api/requests/${req1._id}/confirm`)
        .set('Authorization', `Bearer ${buyer1Token}`)
        .send({}),
      expireSingleReservation(req1._id),
    ]);

    expect(confirmRace.status).toBe(200);
    expect(expireRace).toBeNull(); // Expiry did not touch confirmed request
    const freshInv1 = await Inventory.findById(inv1._id);
    expect(freshInv1.reservedQuantity).toBe(50);

    // Case 2: Concurrent cancellation vs expiry on an overdue Accepted request
    const { inventory: inv2, purchaseRequest: req2 } = await createAcceptedReservation({
      buyerId: buyer2._id,
      sellerId: seller._id,
      availableQuantity: 100,
      reservedQty: 70,
      expiresInMs: -2000,
    });

    const [cancelRes, expireRes] = await Promise.all([
      request(app)
        .patch(`/api/requests/${req2._id}/cancel`)
        .set('Authorization', `Bearer ${buyer2Token}`)
        .send({}),
      expireSingleReservation(req2._id),
    ]);

    // Exactly one of cancel or expire wins and releases 70 units ONCE (reservedQuantity = 0, never negative)
    const cancelWon = cancelRes.status === 200;
    const expireWon = expireRes !== null;
    expect(cancelWon !== expireWon).toBe(true);
    if (!cancelWon) {
      expect(cancelRes.status).toBe(409);
    }

    const freshInv2 = await Inventory.findById(inv2._id);
    expect(freshInv2.reservedQuantity).toBe(0);
    expect(freshInv2.status).toBe('Available');

    // Subsequent cancel on already-cancelled/expired request cannot release stock again
    const secondCancel = await request(app)
      .patch(`/api/requests/${req2._id}/cancel`)
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({});
    expect([400, 409]).toContain(secondCancel.status);

    const finalInv2 = await Inventory.findById(inv2._id);
    expect(finalInv2.reservedQuantity).toBe(0);
  });

  test('server restart catch-up scheduler processes expired reservations and prevents duplicate timers', async () => {
    const { user: buyer } = await createMember({ tradingRole: 'buyer' });
    const { user: seller } = await createMember({ tradingRole: 'seller' });

    const { inventory, purchaseRequest } = await createAcceptedReservation({
      buyerId: buyer._id,
      sellerId: seller._id,
      availableQuantity: 80,
      reservedQty: 80,
      expiresInMs: -10000, // Expired while server was offline
    });

    const handle1 = startReservationExpiryJob(60000);
    const handle2 = startReservationExpiryJob(60000);
    expect(handle1).toBe(handle2);
    expect(isReservationExpiryJobRunning()).toBe(true);

    // Wait briefly for the immediate startup sweep promise to settle
    await new Promise((resolve) => setTimeout(resolve, 250));

    const freshReq = await PurchaseRequest.findById(purchaseRequest._id);
    const freshInv = await Inventory.findById(inventory._id);
    expect(freshReq.status).toBe('Expired');
    expect(freshReq.reservedStockQuantity).toBe(0);
    expect(freshInv.reservedQuantity).toBe(0);
    expect(freshInv.status).toBe('Available');

    stopReservationExpiryJob();
    expect(isReservationExpiryJobRunning()).toBe(false);
  });

  test('rejects unauthorized confirmation, cancellation, and reservation-status checks', async () => {
    const { user: buyer } = await createMember({ tradingRole: 'buyer' });
    const { token: otherBuyerToken } = await createMember({ tradingRole: 'buyer' });
    const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'seller' });

    const { purchaseRequest } = await createAcceptedReservation({
      buyerId: buyer._id,
      sellerId: seller._id,
      availableQuantity: 50,
      reservedQty: 20,
      expiresInMs: 600000,
    });

    // Other buyer cannot confirm, cancel, or check reservation status
    expect(
      (await request(app).patch(`/api/requests/${purchaseRequest._id}/confirm`).set('Authorization', `Bearer ${otherBuyerToken}`).send({})).status
    ).toBe(403);
    expect(
      (await request(app).patch(`/api/requests/${purchaseRequest._id}/cancel`).set('Authorization', `Bearer ${otherBuyerToken}`).send({})).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/requests/${purchaseRequest._id}/reservation-status`).set('Authorization', `Bearer ${otherBuyerToken}`)).status
    ).toBe(403);

    // Seller cannot confirm buyer's reservation
    expect(
      (await request(app).patch(`/api/requests/${purchaseRequest._id}/confirm`).set('Authorization', `Bearer ${sellerToken}`).send({})).status
    ).toBe(403);
  });
});

