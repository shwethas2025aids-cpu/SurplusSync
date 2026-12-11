process.env.NODE_ENV = 'test';

const path = require('path');
const dotenv = require('dotenv');
const request = require('supertest');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB } = require('../config/db');
const { app } = require('../server');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

async function createUser(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `AI Biz ${unique}`,
    ownerName: 'Test Owner',
    email: `ai_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 21, Industrial Estate, Bengaluru',
    role: 'member',
    tradingRole: 'both',
    ...overrides,
  });

  return {
    user,
    token: generateToken(user._id, user.role),
  };
}

function mockFetchJsonResponse(contentText, status = 200) {
  return jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({
      choices: [{ message: { content: contentText } }],
    }),
  });
}

describe('Phase 8: Optional External AI Proxy Integration', () => {
  const originalEnv = {
    AI_API_KEY: process.env.AI_API_KEY,
    AI_API_URL: process.env.AI_API_URL,
    AI_MODEL: process.env.AI_MODEL,
    AI_RATE_LIMIT_MAX: process.env.AI_RATE_LIMIT_MAX,
  };

  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Inventory.deleteMany({})]);
    process.env.AI_API_KEY = 'test_secret_ai_key_do_not_expose';
    process.env.AI_API_URL = 'https://api.openai.com/v1/chat/completions';
    process.env.AI_MODEL = 'gpt-4o-mini';
    process.env.AI_RATE_LIMIT_MAX = '100';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env.AI_API_KEY = originalEnv.AI_API_KEY;
    process.env.AI_API_URL = originalEnv.AI_API_URL;
    process.env.AI_MODEL = originalEnv.AI_MODEL;
    process.env.AI_RATE_LIMIT_MAX = originalEnv.AI_RATE_LIMIT_MAX;
  });

  afterAll(async () => {
    await Promise.all([User.deleteMany({}), Inventory.deleteMany({})]);
    await disconnectDB();
  });

  test('executes all AI endpoints with valid inputs, mocks provider safely, and never leaks secrets or modifies DB', async () => {
    const { user: bothUser, token } = await createUser({ tradingRole: 'both' });

    const inv = await Inventory.create({
      seller: bothUser._id,
      productName: 'Corrugated Boxes',
      description: 'Unused 5-ply shipping cartons sitting in warehouse',
      category: 'Packaging',
      availableQuantity: 100,
      unit: 'boxes',
      originalPrice: 50,
      sellingPrice: 30,
      condition: 'New',
      pickupLocation: 'Bengaluru',
    });

    // 1. improve-description
    const fetchSpy1 = mockFetchJsonResponse(
      JSON.stringify({
        improvedDescription: 'Heavy-duty unused 5-ply corrugated shipping boxes ready for immediate dispatch.',
        highlights: ['5-ply strength', 'Unused warehouse stock'],
        tips: ['Include box dimensions'],
      })
    );
    const improveRes = await request(app)
      .post('/api/ai/improve-description')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'Corrugated Boxes',
        category: 'Packaging',
        condition: 'New',
        currentDescription: 'Unused 5-ply shipping cartons sitting in warehouse',
      });
    expect(improveRes.status).toBe(200);
    expect(improveRes.body.data.advisoryOnly).toBe(true);
    expect(improveRes.body.data.improvedDescription).toContain('5-ply');
    expect(JSON.stringify(improveRes.body)).not.toContain('test_secret_ai_key_do_not_expose');

    // Verify no private credentials or user password/token sent to AI provider
    const sentPayload = JSON.parse(fetchSpy1.mock.calls[0][1].body);
    expect(JSON.stringify(sentPayload)).not.toContain(token);
    expect(JSON.stringify(sentPayload)).not.toContain('Password123!');

    jest.restoreAllMocks();

    // 2. suggest-category
    mockFetchJsonResponse(
      JSON.stringify({
        primaryCategory: 'Packaging & Containers',
        alternativeCategories: ['Shipping Supplies'],
        reasoning: 'Corrugated boxes are used for industrial shipping and packaging.',
      })
    );
    const catRes = await request(app)
      .post('/api/ai/suggest-category')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'Corrugated Boxes',
        description: 'Unused 5-ply shipping cartons in bulk pallets',
      });
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.primaryCategory).toBe('Packaging & Containers');

    jest.restoreAllMocks();

    // 3. summarize-inventory
    mockFetchJsonResponse(
      JSON.stringify({
        summary: '100 new 5-ply corrugated boxes available in Bengaluru at 30/box.',
        keySpecs: ['100 boxes', 'Condition: New'],
      })
    );
    const sumInvRes = await request(app)
      .post('/api/ai/summarize-inventory')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'Corrugated Boxes',
        description: 'Unused 5-ply shipping cartons sitting in warehouse',
        availableQuantity: 100,
        unit: 'boxes',
        sellingPrice: 30,
      });
    expect(sumInvRes.status).toBe(200);
    expect(sumInvRes.body.data.summary).toContain('100');

    jest.restoreAllMocks();

    // 4. summarize-requirement
    mockFetchJsonResponse(
      JSON.stringify({
        summary: 'Buyer requires 200 corrugated boxes in Bengaluru at up to 30 per unit.',
        keySpecifications: ['200 boxes', 'Max 30/unit'],
        sourcingChecklist: ['Confirm box dimensions'],
      })
    );
    const sumReqRes = await request(app)
      .post('/api/ai/summarize-requirement')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'Corrugated Boxes',
        description: 'Need heavy-duty 5-ply cartons for monthly warehouse dispatch',
        requiredQuantity: 200,
        unit: 'boxes',
        targetPrice: 30,
        preferredLocation: 'Bengaluru',
      });
    expect(sumReqRes.status).toBe(200);
    expect(sumReqRes.body.data.keySpecifications).toHaveLength(2);

    jest.restoreAllMocks();

    // 5. listing-suggestions
    mockFetchJsonResponse(
      JSON.stringify({
        titleSuggestion: 'Bulk Unused 5-Ply Corrugated Shipping Cartons (100 Boxes)',
        improvedDescription: 'Factory-fresh 5-ply corrugated shipping boxes.',
        suggestedTags: ['packaging', 'cartons'],
        pricingGuidance: '40% discount off original price is competitive.',
        packagingAndPickupTips: ['Confirm pallet dimensions for pickup'],
      })
    );
    const suggestRes = await request(app)
      .post('/api/ai/listing-suggestions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'Corrugated Boxes',
        description: 'Unused 5-ply shipping cartons sitting in warehouse',
        availableQuantity: 100,
        sellingPrice: 30,
      });
    expect(suggestRes.status).toBe(200);
    expect(suggestRes.body.data.titleSuggestion).toContain('5-Ply');

    jest.restoreAllMocks();

    // 6. assistant
    mockFetchJsonResponse('You can accept offers from multiple sellers to fulfill one requirement.');
    const assistRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({
        question: 'How does split fulfillment work across multiple sellers?',
      });
    expect(assistRes.status).toBe(200);
    expect(assistRes.body.data.answer).toContain('multiple sellers');

    // Verify AI suggestions never mutated existing inventory prices/quantities
    const unchangedInv = await Inventory.findById(inv._id);
    expect(unchangedInv.sellingPrice).toBe(30);
    expect(unchangedInv.availableQuantity).toBe(100);
    expect(unchangedInv.description).toBe('Unused 5-ply shipping cartons sitting in warehouse');
  });

  test('validates missing prompts, enforces 2000-char limit, and enforces authentication and trading permissions', async () => {
    const { token: buyerOnlyToken } = await createUser({ tradingRole: 'buyer' });
    const { token: sellerOnlyToken } = await createUser({ tradingRole: 'seller' });

    // Unauthenticated access rejected with 401
    const unauthRes = await request(app)
      .post('/api/ai/assistant')
      .send({ question: 'How do reservations work?' });
    expect(unauthRes.status).toBe(401);

    // Role / capability checks
    const buyerOnSellerAi = await request(app)
      .post('/api/ai/suggest-category')
      .set('Authorization', `Bearer ${buyerOnlyToken}`)
      .send({
        productName: 'Steel Rods',
        description: 'Unused industrial steel rods in bundles',
      });
    expect(buyerOnSellerAi.status).toBe(403);

    const sellerOnBuyerAi = await request(app)
      .post('/api/ai/summarize-requirement')
      .set('Authorization', `Bearer ${sellerOnlyToken}`)
      .send({
        productName: 'Steel Rods',
        description: 'Need 100kg of industrial steel rods in Pune',
      });
    expect(sellerOnBuyerAi.status).toBe(403);

    // Missing / short prompt -> 400
    const badPrompt = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${buyerOnlyToken}`)
      .send({ question: 'Hi' });
    expect(badPrompt.status).toBe(400);

    // Exceeding 2000 characters -> 400
    const longPrompt = 'a'.repeat(2005);
    const tooLongRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${buyerOnlyToken}`)
      .send({ question: longPrompt });
    expect(tooLongRes.status).toBe(400);
  });

  test('returns 503 when API key is missing and never breaks core trading endpoints', async () => {
    const { token } = await createUser({ tradingRole: 'both' });
    process.env.AI_API_KEY = '';

    const aiRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'What is SurplusSync?' });

    expect(aiRes.status).toBe(503);
    expect(aiRes.body.success).toBe(false);
    expect(aiRes.body.message).toMatch(/not configured/i);

    // Core APIs remain 100% functional
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);

    const invRes = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'Core Feature Test Item',
        description: 'Verifying inventory still works when AI key is missing',
        category: 'Packaging',
        availableQuantity: 20,
        unit: 'boxes',
        originalPrice: 100,
        sellingPrice: 70,
        condition: 'New',
        pickupLocation: 'Pune',
      });
    expect(invRes.status).toBe(201);
  });

  test('handles AI timeouts (504), quota errors (429), unreachable provider (503), and malformed responses (502)', async () => {
    const { token } = await createUser({ tradingRole: 'both' });

    // Timeout (AbortError) -> 504
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    jest.spyOn(global, 'fetch').mockRejectedValueOnce(abortErr);

    const timeoutRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Test timeout behavior' });
    expect(timeoutRes.status).toBe(504);

    // Provider quota 429 -> 429
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Quota exceeded' } }),
    });
    const quotaRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Test quota limit' });
    expect(quotaRes.status).toBe(429);

    // Unreachable / network error -> 503
    jest.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const netRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Test network error' });
    expect(netRes.status).toBe(503);

    // Malformed / empty AI response -> 502
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '' } }] }),
    });
    const emptyRes = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Test empty content' });
    expect(emptyRes.status).toBe(502);

    // Non-JSON response on structured endpoint -> 502
    mockFetchJsonResponse('Not valid JSON at all');
    const badStructRes = await request(app)
      .post('/api/ai/suggest-category')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productName: 'HDPE Drums',
        description: 'Unused 200L blue plastic drums',
      });
    expect(badStructRes.status).toBe(502);
  });

  test('enforces express-rate-limit protection on AI endpoints', async () => {
    const { token } = await createUser({ tradingRole: 'both' });
    process.env.AI_RATE_LIMIT_MAX = '2';

    mockFetchJsonResponse('Helpful assistant reply');

    // Note: earlier tests in this file already hit /api/ai from the same loopback IP;
    // with AI_RATE_LIMIT_MAX=2, the very next call immediately triggers 429.
    const res = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Check rate limit enforcement' });

    expect(res.status).toBe(429);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Too many AI requests/i);
  });
});

