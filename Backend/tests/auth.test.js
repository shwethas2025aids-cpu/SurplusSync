process.env.NODE_ENV = 'test';

const express = require('express');
const cookieParser = require('cookie-parser');
const request = require('supertest');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB } = require('../config/db');
const { app } = require('../server');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { Activity } = require('../models/Activity');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { errorHandler } = require('../middleware/errorMiddleware');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

const sampleMember = {
  businessName: 'Delta Steel Surplus',
  ownerName: 'Rohan Mehta',
  email: 'rohan@deltasteel.com',
  password: 'StrongPassword123',
  phone: '+91-9876543210',
  businessCategory: 'Metals & Hardware',
  location: 'Pune',
  address: 'Plot 18, Chakan MIDC, Pune',
  tradingRole: 'both',
};

describe('Phase 2: User Model, Authentication, and RBAC', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      Activity.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      Activity.deleteMany({}),
    ]);
    await disconnectDB();
  });

  describe('POST /api/auth/register', () => {
    test('registers a new member, hashes password, sets HttpOnly cookie, and hides password hash', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...sampleMember, role: 'admin' }); // Attempted privilege escalation must be ignored

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(sampleMember.email);
      expect(res.body.data.user.role).toBe('member');
      expect(res.body.data.user.tradingRole).toBe('both');
      expect(res.body.data.user.password).toBeUndefined();

      // Verify HttpOnly cookie is set
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      expect(cookies.some((c) => c.startsWith('token=') && c.includes('HttpOnly'))).toBe(true);

      // Verify password is stored hashed in MongoDB
      const savedUser = await User.findOne({ email: sampleMember.email }).select('+password');
      expect(savedUser).not.toBeNull();
      expect(savedUser.password).not.toBe(sampleMember.password);
      expect(savedUser.password.startsWith('$2')).toBe(true);
    });

    test('rejects duplicate email registration with 409', async () => {
      await request(app).post('/api/auth/register').send(sampleMember);

      const res = await request(app).post('/api/auth/register').send(sampleMember);
      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    test('rejects invalid input data with 400 and validation errors', async () => {
      const res = await request(app).post('/api/auth/register').send({
        businessName: 'A',
        email: 'not-an-email',
        password: '123',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/auth/login & POST /api/auth/logout & GET /api/auth/me', () => {
    test('logs in with valid credentials using cookie agent, fetches /me, and logs out cleanly', async () => {
      await request(app).post('/api/auth/register').send(sampleMember);

      const agent = request.agent(app);

      const loginRes = await agent.post('/api/auth/login').send({
        email: sampleMember.email,
        password: sampleMember.password,
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.success).toBe(true);
      expect(loginRes.body.data.user.email).toBe(sampleMember.email);
      expect(loginRes.body.data.user.password).toBeUndefined();

      const meRes = await agent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe(sampleMember.email);

      const logoutRes = await agent.post('/api/auth/logout');
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      const meAfterLogout = await agent.get('/api/auth/me');
      expect(meAfterLogout.status).toBe(401);
    });

    test('accepts Bearer token on protected route', async () => {
      const regRes = await request(app).post('/api/auth/register').send(sampleMember);
      const userId = regRes.body.data.user._id;
      const token = generateToken(userId, 'member');

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user._id).toBe(userId);
    });

    test('rejects incorrect password and non-existent email with 401', async () => {
      await request(app).post('/api/auth/register').send(sampleMember);

      const wrongPasswordRes = await request(app).post('/api/auth/login').send({
        email: sampleMember.email,
        password: 'WrongPassword999',
      });
      expect(wrongPasswordRes.status).toBe(401);

      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: sampleMember.password,
      });
      expect(unknownEmailRes.status).toBe(401);
    });

    test('rejects deactivated user on login and protected routes with 403', async () => {
      const regRes = await request(app).post('/api/auth/register').send(sampleMember);
      const userId = regRes.body.data.user._id;
      const token = generateToken(userId, 'member');

      await User.findByIdAndUpdate(userId, { isActive: false });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: sampleMember.email,
        password: sampleMember.password,
      });
      expect(loginRes.status).toBe(403);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(403);
    });

    test('rejects unauthenticated or invalid-token requests to /api/auth/me with 401', async () => {
      const noTokenRes = await request(app).get('/api/auth/me');
      expect(noTokenRes.status).toBe(401);

      const badTokenRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badTokenRes.status).toBe(401);
    });
  });

  describe('RBAC Middleware (Admin, Member, and Trading Capabilities)', () => {
    function buildRbacTestApp() {
      const testApp = express();
      testApp.use(express.json());
      testApp.use(cookieParser());

      testApp.get('/admin-only', protect, authorizeRoles('admin'), (req, res) => {
        res.status(200).json({ success: true, role: req.user.role });
      });

      testApp.get('/member-only', protect, authorizeRoles('member'), (req, res) => {
        res.status(200).json({ success: true, role: req.user.role });
      });

      testApp.post(
        '/seller-action',
        protect,
        authorizeRoles('member'),
        authorizeTradingCapability('seller'),
        (req, res) => {
          res.status(200).json({ success: true, tradingRole: req.user.tradingRole });
        }
      );

      testApp.use(errorHandler);
      return testApp;
    }

    test('enforces Admin vs Member authorization and buyer/seller capability restrictions', async () => {
      const rbacApp = buildRbacTestApp();

      const buyerMember = await User.create({
        ...sampleMember,
        email: 'buyer@example.com',
        role: 'member',
        tradingRole: 'buyer',
      });

      const bothMember = await User.create({
        ...sampleMember,
        email: 'both@example.com',
        role: 'member',
        tradingRole: 'both',
      });

      const adminUser = await User.create({
        ...sampleMember,
        businessName: 'SurplusSync Admin',
        email: 'admin@surplussync.com',
        role: 'admin',
      });

      const buyerToken = generateToken(buyerMember._id, buyerMember.role);
      const bothToken = generateToken(bothMember._id, bothMember.role);
      const adminToken = generateToken(adminUser._id, adminUser.role);

      // Member cannot access admin-only route
      const memberOnAdmin = await request(rbacApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(memberOnAdmin.status).toBe(403);

      // Admin can access admin-only route
      const adminOnAdmin = await request(rbacApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminOnAdmin.status).toBe(200);

      // Buyer-only member cannot perform seller-only action
      const buyerOnSeller = await request(rbacApp)
        .post('/seller-action')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(buyerOnSeller.status).toBe(403);

      // Member with tradingRole: 'both' can perform seller action
      const bothOnSeller = await request(rbacApp)
        .post('/seller-action')
        .set('Authorization', `Bearer ${bothToken}`);
      expect(bothOnSeller.status).toBe(200);

      // Unauthenticated request fails with 401
      const unauthRes = await request(rbacApp).get('/admin-only');
      expect(unauthRes.status).toBe(401);
    });

    test('preserves Seller Only (tradingRole: seller) across register, logout, login, /me, and inventory creation', async () => {
      const sellerAgent = request.agent(app);

      const regRes = await sellerAgent.post('/api/auth/register').send({
        businessName: 'Green Valley Traders Regression',
        ownerName: 'Seller One',
        email: 'seller_reg_test@example.com',
        password: 'Seller@12345',
        phone: '9876543210',
        businessCategory: 'Agriculture / Food',
        location: 'Pollachi',
        address: 'Pollachi, Tamil Nadu',
        tradingRole: 'seller',
        description: 'Supplier of fresh vegetables.',
      });

      expect(regRes.status).toBe(201);
      expect(regRes.body.data.user.tradingRole).toBe('seller');

      await sellerAgent.post('/api/auth/logout');

      const loginRes = await sellerAgent.post('/api/auth/login').send({
        email: 'seller_reg_test@example.com',
        password: 'Seller@12345',
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.user.tradingRole).toBe('seller');

      const meRes = await sellerAgent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.tradingRole).toBe('seller');

      // Seller Only can perform seller inventory creation (201) and is blocked from buyer routes (403)
      const invRes = await sellerAgent.post('/api/inventory').send({
        productName: 'Fresh Tomatoes',
        category: 'Vegetables',
        condition: 'New',
        pickupLocation: 'Pollachi, Tamil Nadu',
        description: 'Fresh farm-grown tomatoes available as surplus wholesale stock.',
        availableQuantity: 100,
        unit: 'kg',
        originalPrice: 25,
        sellingPrice: 20,
      });
      expect(invRes.status).toBe(201);

      const buyerOnlyAttempt = await sellerAgent.get('/api/requirements');
      expect(buyerOnlyAttempt.status).toBe(403);
    });
  });
});

