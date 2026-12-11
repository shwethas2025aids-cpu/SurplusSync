process.env.NODE_ENV = 'test';

const path = require('path');
const { Writable } = require('stream');
const dotenv = require('dotenv');
const request = require('supertest');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB } = require('../config/db');
const { cloudinary } = require('../config/cloudinary');
const { app } = require('../server');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

// Valid minimal image buffers matching magic-byte signatures
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
]);

const INVALID_TEXT_BUFFER = Buffer.from('This is plain text pretending to be an image file!');

const FUTURE_EXPIRY = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
const PAST_MFG = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

async function createTestUser(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Business ${unique}`,
    ownerName: 'Test Owner',
    email: `owner_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9988776655',
    businessCategory: 'Packaging',
    location: 'Mumbai',
    address: 'Unit 12, Industrial Estate, Mumbai',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  const token = generateToken(user._id, user.role);
  return { user, token };
}

describe('Phase 3: Business Profiles, Inventory CRUD, Multer, and Cloudinary', () => {
  let uploadCounter = 0;
  let uploadStreamSpy;
  let destroySpy;

  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Inventory.deleteMany({})]);

    // Ensure Cloudinary configuration check passes in tests without needing real secrets
    process.env.CLOUDINARY_CLOUD_NAME = 'test_cloud';
    process.env.CLOUDINARY_API_KEY = 'test_key';
    process.env.CLOUDINARY_API_SECRET = 'test_secret';

    uploadCounter = 0;
    uploadStreamSpy = jest
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((options, callback) => {
        uploadCounter += 1;
        const currentId = `${options.folder || 'surplussync'}/img_${uploadCounter}`;
        return new Writable({
          write(chunk, encoding, next) {
            next();
          },
          final(next) {
            callback(null, {
              secure_url: `https://res.cloudinary.com/test_cloud/image/upload/${currentId}.png`,
              public_id: currentId,
            });
            next();
          },
        });
      });

    destroySpy = jest
      .spyOn(cloudinary.uploader, 'destroy')
      .mockResolvedValue({ result: 'ok' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await Promise.all([User.deleteMany({}), Inventory.deleteMany({})]);
    await disconnectDB();
  });

  describe('Business Profile CRUD (/api/users)', () => {
    test('fetches own profile with stats, updates profile & logo, replaces old logo, and views public profile', async () => {
      const { user, token } = await createTestUser({
        businessName: 'Alpha Plastics',
        location: 'Chennai',
      });

      // 1. View own profile
      const ownRes = await request(app)
        .get('/api/users/profile')
        .set('Authorization', `Bearer ${token}`);
      expect(ownRes.status).toBe(200);
      expect(ownRes.body.data.user.businessName).toBe('Alpha Plastics');
      expect(ownRes.body.data.stats.activeListingsCount).toBe(0);

      // 2. Update profile with logo upload
      const updateRes1 = await request(app)
        .put('/api/users/profile')
        .set('Authorization', `Bearer ${token}`)
        .field('businessName', 'Alpha Plastics India')
        .field('description', 'Surplus HDPE and PET packaging supplier')
        .attach('logo', VALID_PNG_BUFFER, { filename: 'logo.png', contentType: 'image/png' });

      expect(updateRes1.status).toBe(200);
      expect(updateRes1.body.data.user.businessName).toBe('Alpha Plastics India');
      expect(updateRes1.body.data.user.logo.url).toMatch(/^https:\/\/res\.cloudinary\.com\//);
      const firstLogoPublicId = updateRes1.body.data.user.logo.publicId;
      expect(firstLogoPublicId).toBeTruthy();

      // 3. Replace logo -> old logo must be deleted from Cloudinary
      const updateRes2 = await request(app)
        .put('/api/users/profile')
        .set('Authorization', `Bearer ${token}`)
        .attach('logo', VALID_JPEG_BUFFER, { filename: 'logo2.jpg', contentType: 'image/jpeg' });

      expect(updateRes2.status).toBe(200);
      expect(destroySpy).toHaveBeenCalledWith(firstLogoPublicId, { resource_type: 'image' });

      // 4. View public profile (sensitive fields like email/watchlist omitted)
      const publicRes = await request(app).get(`/api/users/${user._id}`);
      expect(publicRes.status).toBe(200);
      expect(publicRes.body.data.business.businessName).toBe('Alpha Plastics India');
      expect(publicRes.body.data.business.email).toBeUndefined();
      expect(publicRes.body.data.business.password).toBeUndefined();
    });

    test('deactivates own business profile and marks available listings inactive', async () => {
      const { user, token } = await createTestUser({ tradingRole: 'seller' });
      await Inventory.create({
        seller: user._id,
        productName: 'Surplus Steel Sheets',
        description: 'Cold-rolled steel sheets in unused factory bundles',
        category: 'Metals',
        availableQuantity: 50,
        unit: 'sheets',
        originalPrice: 500,
        sellingPrice: 350,
        condition: 'New',
        pickupLocation: 'Pune',
      });

      const deleteRes = await request(app)
        .delete('/api/users/profile')
        .set('Authorization', `Bearer ${token}`);
      expect(deleteRes.status).toBe(200);

      const updatedUser = await User.findById(user._id);
      expect(updatedUser.isActive).toBe(false);

      const listings = await Inventory.find({ seller: user._id });
      expect(listings[0].status).toBe('Inactive');

      // Public profile should now return 404
      const publicRes = await request(app).get(`/api/users/${user._id}`);
      expect(publicRes.status).toBe(404);
    });
  });

  describe('Inventory CRUD, Filtering, Pagination, and Ownership', () => {
    test('seller creates, views, searches, filters, sorts, updates, and deletes inventory', async () => {
      const { user: seller, token: sellerToken } = await createTestUser({ tradingRole: 'seller' });
      const { token: buyerToken } = await createTestUser({ tradingRole: 'buyer' });

      // Create listing 1 with image
      const createRes1 = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .field('productName', 'Corrugated Shipping Boxes')
        .field('description', 'Heavy-duty 5-ply corrugated boxes unused in pallets')
        .field('category', 'Packaging')
        .field('availableQuantity', '200')
        .field('unit', 'boxes')
        .field('originalPrice', '45')
        .field('sellingPrice', '25')
        .field('condition', 'New')
        .field('pickupLocation', 'Bengaluru')
        .field('manufacturingDate', PAST_MFG)
        .field('expiryDate', FUTURE_EXPIRY)
        .attach('images', VALID_PNG_BUFFER, { filename: 'box.png', contentType: 'image/png' });

      expect(createRes1.status).toBe(201);
      expect(createRes1.body.data.inventory.status).toBe('Available');
      expect(createRes1.body.data.inventory.unreservedQuantity).toBe(200);
      expect(createRes1.body.data.inventory.images).toHaveLength(1);
      expect(createRes1.body.data.inventory.images[0].url).toMatch(/^https:\/\//);

      const listing1Id = createRes1.body.data.inventory._id;

      // Create listing 2 (higher price, different category/location)
      await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          productName: 'Industrial Copper Cable',
          description: 'Unused 4mm copper cable spools from completed plant project',
          category: 'Electrical',
          availableQuantity: 40,
          unit: 'spools',
          originalPrice: 1200,
          sellingPrice: 850,
          condition: 'Like New',
          pickupLocation: 'Delhi',
        });

      // Buyer searches & filters available inventory
      const searchRes = await request(app)
        .get('/api/inventory?search=Corrugated&location=Bengaluru&minPrice=10&maxPrice=50&minQuantity=100&sortBy=price_asc&page=1&limit=5')
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.items).toHaveLength(1);
      expect(searchRes.body.data.items[0]._id).toBe(listing1Id);
      expect(searchRes.body.data.pagination.total).toBe(1);

      // Pagination & sorting check across all listings
      const allSortedRes = await request(app).get('/api/inventory?sortBy=price_desc&page=1&limit=1');
      expect(allSortedRes.status).toBe(200);
      expect(allSortedRes.body.data.items).toHaveLength(1);
      expect(allSortedRes.body.data.items[0].productName).toBe('Industrial Copper Cable');
      expect(allSortedRes.body.data.pagination.totalPages).toBe(2);

      // Seller updates listing & removes old image
      const oldPublicId = createRes1.body.data.inventory.images[0].publicId;
      const updateRes = await request(app)
        .put(`/api/inventory/${listing1Id}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          sellingPrice: 22,
          availableQuantity: 150,
          removeImagePublicIds: [oldPublicId],
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.inventory.sellingPrice).toBe(22);
      expect(updateRes.body.data.inventory.images).toHaveLength(0);
      expect(destroySpy).toHaveBeenCalledWith(oldPublicId, { resource_type: 'image' });

      // Seller views own listings
      const myListingsRes = await request(app)
        .get('/api/inventory/my-listings')
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(myListingsRes.status).toBe(200);
      expect(myListingsRes.body.data.items).toHaveLength(2);
      expect(myListingsRes.body.data.items[0].seller.toString()).toBe(seller._id.toString());

      // Seller deletes listing
      const deleteRes = await request(app)
        .delete(`/api/inventory/${listing1Id}`)
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(deleteRes.status).toBe(200);

      const getDeletedRes = await request(app).get(`/api/inventory/${listing1Id}`);
      expect(getDeletedRes.status).toBe(404);
    });

    test('enforces seller ownership and buyer trading-role restrictions', async () => {
      const { token: sellerAToken } = await createTestUser({ tradingRole: 'seller' });
      const { token: sellerBToken } = await createTestUser({ tradingRole: 'seller' });
      const { token: buyerToken } = await createTestUser({ tradingRole: 'buyer' });

      const createRes = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerAToken}`)
        .send({
          productName: 'Stainless Steel Bolts',
          description: 'M10 stainless steel bolts surplus batch from assembly',
          category: 'Hardware',
          availableQuantity: 500,
          unit: 'pieces',
          originalPrice: 12,
          sellingPrice: 7,
          condition: 'New',
          pickupLocation: 'Hyderabad',
        });

      const listingId = createRes.body.data.inventory._id;

      // Buyer-only account cannot create, update, delete, or view seller my-listings
      const buyerCreate = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          productName: 'Blocked Buyer Item',
          description: 'Should be rejected for buyer-only account',
          category: 'Hardware',
          availableQuantity: 10,
          unit: 'units',
          originalPrice: 10,
          sellingPrice: 8,
          condition: 'New',
          pickupLocation: 'Hyderabad',
        });
      expect(buyerCreate.status).toBe(403);

      const buyerMyListings = await request(app)
        .get('/api/inventory/my-listings')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(buyerMyListings.status).toBe(403);

      // Seller B cannot modify or delete Seller A's inventory
      const sellerBUpdate = await request(app)
        .put(`/api/inventory/${listingId}`)
        .set('Authorization', `Bearer ${sellerBToken}`)
        .send({ sellingPrice: 1 });
      expect(sellerBUpdate.status).toBe(403);

      const sellerBDelete = await request(app)
        .delete(`/api/inventory/${listingId}`)
        .set('Authorization', `Bearer ${sellerBToken}`);
      expect(sellerBDelete.status).toBe(403);

      // Unauthenticated request fails with 401
      const unauthCreate = await request(app).post('/api/inventory').send({});
      expect(unauthCreate.status).toBe(401);
    });

    test('prevents availableQuantity from dropping below reservedQuantity and rejects invalid numbers', async () => {
      const { user: seller, token: sellerToken } = await createTestUser({ tradingRole: 'seller' });

      const listing = await Inventory.create({
        seller: seller._id,
        productName: 'Food Grade HDPE Drums',
        description: 'Unused 200L blue HDPE drums in warehouse storage',
        category: 'Containers',
        availableQuantity: 100,
        reservedQuantity: 60,
        unit: 'drums',
        originalPrice: 1500,
        sellingPrice: 1000,
        condition: 'New',
        pickupLocation: 'Ahmedabad',
      });

      expect(listing.status).toBe('Partially Reserved');

      // Cannot lower availableQuantity below reservedQuantity (60)
      const invalidQtyUpdate = await request(app)
        .put(`/api/inventory/${listing._id}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ availableQuantity: 40 });
      expect(invalidQtyUpdate.status).toBe(400);

      // Cannot delete listing with reserved stock
      const deleteReserved = await request(app)
        .delete(`/api/inventory/${listing._id}`)
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(deleteReserved.status).toBe(400);

      // Negative quantity / price rejected by Zod
      const negativeCreate = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          productName: 'Invalid Batch',
          description: 'Negative quantity test description',
          category: 'Containers',
          availableQuantity: -5,
          unit: 'units',
          originalPrice: 100,
          sellingPrice: -10,
          condition: 'New',
          pickupLocation: 'Surat',
        });
      expect(negativeCreate.status).toBe(400);
    });
  });

  describe('Multer File Validation & Cloudinary Upload Failures', () => {
    test('rejects non-image files disguised with .jpg extension and files larger than 5 MB', async () => {
      const { token: sellerToken } = await createTestUser({ tradingRole: 'seller' });

      // Fake .jpg with plain text bytes
      const fakeImageRes = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .field('productName', 'Valid Product Name')
        .field('description', 'Valid description with more than ten characters')
        .field('category', 'Packaging')
        .field('availableQuantity', '10')
        .field('unit', 'boxes')
        .field('originalPrice', '100')
        .field('sellingPrice', '80')
        .field('condition', 'New')
        .field('pickupLocation', 'Kochi')
        .attach('images', INVALID_TEXT_BUFFER, { filename: 'fake.jpg', contentType: 'image/jpeg' });

      expect(fakeImageRes.status).toBe(400);
      expect(fakeImageRes.body.message).toMatch(/Invalid image file/i);
      expect(uploadStreamSpy).not.toHaveBeenCalled();

      // Oversized > 5 MB buffer
      const oversizedBuffer = Buffer.concat([
        VALID_PNG_BUFFER,
        Buffer.alloc(5 * 1024 * 1024 + 64),
      ]);

      const oversizedRes = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .field('productName', 'Oversized Image Product')
        .field('description', 'Valid description with more than ten characters')
        .field('category', 'Packaging')
        .field('availableQuantity', '10')
        .field('unit', 'boxes')
        .field('originalPrice', '100')
        .field('sellingPrice', '80')
        .field('condition', 'New')
        .field('pickupLocation', 'Kochi')
        .attach('images', oversizedBuffer, { filename: 'huge.png', contentType: 'image/png' });

      expect(oversizedRes.status).toBe(400);
      expect(oversizedRes.body.message).toMatch(/5 MB/i);
      expect(uploadStreamSpy).not.toHaveBeenCalled();
    });

    test('handles Cloudinary upload failure and cleans up partial uploads without creating DB record', async () => {
      const { token: sellerToken } = await createTestUser({ tradingRole: 'seller' });

      let callCount = 0;
      uploadStreamSpy.mockImplementation((options, callback) => {
        callCount += 1;
        return new Writable({
          write(chunk, encoding, next) {
            next();
          },
          final(next) {
            if (callCount === 1) {
              callback(null, {
                secure_url: 'https://res.cloudinary.com/test_cloud/image/upload/partial_1.png',
                public_id: 'surplussync/inventory/partial_1',
              });
            } else {
              callback(new Error('Cloudinary network timeout'));
            }
            next();
          },
        });
      });

      const failRes = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .field('productName', 'Rollback Test Product')
        .field('description', 'Testing partial Cloudinary upload rollback on failure')
        .field('category', 'Packaging')
        .field('availableQuantity', '25')
        .field('unit', 'units')
        .field('originalPrice', '100')
        .field('sellingPrice', '75')
        .field('condition', 'New')
        .field('pickupLocation', 'Jaipur')
        .attach('images', VALID_PNG_BUFFER, { filename: 'img1.png', contentType: 'image/png' })
        .attach('images', VALID_JPEG_BUFFER, { filename: 'img2.jpg', contentType: 'image/jpeg' });

      expect(failRes.status).toBe(502);
      expect(failRes.body.success).toBe(false);
      // Partial first image must be cleaned up
      expect(destroySpy).toHaveBeenCalledWith('surplussync/inventory/partial_1', {
        resource_type: 'image',
      });
      // No orphan inventory record should be saved
      const count = await Inventory.countDocuments({});
      expect(count).toBe(0);
    });
  });
});

