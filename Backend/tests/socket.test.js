process.env.NODE_ENV = 'test';

const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const request = require('supertest');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { connectDB, disconnectDB } = require('../config/db');
const { app, io } = require('../server');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { Message } = require('../models/Message');
const { Notification } = require('../models/Notification');
const { Activity } = require('../models/Activity');
const { authenticateSocket, setIO, getUserRoom } = require('../sockets/socketManager');
const { registerChatSocket } = require('../sockets/chatSocket');
const { registerNotificationSocket } = require('../sockets/notificationSocket');
const { createNotification } = require('../services/notificationService');
const { generateToken } = require('../utils/generateToken');

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || 'mongodb://localhost:27017/surplussync_test';

async function createMember(overrides = {}) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    businessName: `Socket Biz ${unique}`,
    ownerName: 'Owner',
    email: `sock_${unique}@example.com`,
    password: 'Password123!',
    phone: '+91-9876543210',
    businessCategory: 'Packaging',
    location: 'Bengaluru',
    address: 'Plot 25, Industrial Area, Bengaluru',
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
 * Create a lightweight mock Socket.IO client socket + room event recorder for unit/integration assertions.
 */
function createMockSocketSystem() {
  const emittedEvents = [];
  const mockIO = {
    to: (room) => ({
      emit: (eventName, payload) => {
        emittedEvents.push({ room, eventName, payload });
      },
    }),
  };

  function makeSocket(user, handshakeOverrides = {}) {
    const handlers = {};
    return {
      user,
      userId: String(user._id),
      handshake: {
        headers: {},
        auth: {},
        ...handshakeOverrides,
      },
      rooms: new Set(),
      join(room) {
        this.rooms.add(room);
      },
      on(event, fn) {
        handlers[event] = fn;
      },
      async trigger(event, ...args) {
        if (handlers[event]) {
          return handlers[event](...args);
        }
        return undefined;
      },
    };
  }

  return { mockIO, emittedEvents, makeSocket };
}

describe('Phase 9: Real-Time Socket.IO, Messaging, Notifications & Activity Feed', () => {
  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI);
  });

  beforeEach(async () => {
    setIO(io);
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      Message.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    setIO(io);
    await Promise.all([
      User.deleteMany({}),
      Inventory.deleteMany({}),
      Message.deleteMany({}),
      Notification.deleteMany({}),
      Activity.deleteMany({}),
    ]);
    await disconnectDB();
  });

  describe('Socket.IO Authentication & Room Isolation', () => {
    test('authenticates sockets via HttpOnly cookie or Bearer token and rejects unauthenticated, invalid, or deactivated sockets', async () => {
      const { user, token } = await createMember();
      const { user: deactivatedUser, token: deactivatedToken } = await createMember({
        isActive: false,
      });

      // 1. Valid HttpOnly cookie handshake succeeds
      const cookieSocket = {
        handshake: { headers: { cookie: `token=${token}` }, auth: {} },
      };
      const cookieNext = jest.fn();
      await authenticateSocket(cookieSocket, cookieNext);
      expect(cookieNext).toHaveBeenCalledWith();
      expect(cookieSocket.userId).toBe(user._id.toString());

      // 2. Valid auth.token handshake succeeds
      const authSocket = {
        handshake: { headers: {}, auth: { token } },
      };
      const authNext = jest.fn();
      await authenticateSocket(authSocket, authNext);
      expect(authNext).toHaveBeenCalledWith();
      expect(authSocket.userId).toBe(user._id.toString());

      // 3. Missing token rejected
      const noTokenSocket = { handshake: { headers: {}, auth: {} } };
      const noTokenNext = jest.fn();
      await authenticateSocket(noTokenSocket, noTokenNext);
      expect(noTokenNext.mock.calls[0][0]).toBeInstanceOf(Error);

      // 4. Invalid token rejected
      const badTokenSocket = {
        handshake: { headers: { authorization: 'Bearer bad.jwt.token' }, auth: {} },
      };
      const badTokenNext = jest.fn();
      await authenticateSocket(badTokenSocket, badTokenNext);
      expect(badTokenNext.mock.calls[0][0]).toBeInstanceOf(Error);

      // 5. Deactivated user rejected
      const deactivatedSocket = {
        handshake: { headers: { cookie: `token=${deactivatedToken}` }, auth: {} },
      };
      const deactivatedNext = jest.fn();
      await authenticateSocket(deactivatedSocket, deactivatedNext);
      expect(deactivatedNext.mock.calls[0][0]).toBeInstanceOf(Error);
      expect(deactivatedNext.mock.calls[0][0].message).toMatch(/deactivated/i);
      expect(deactivatedUser.isActive).toBe(false);
    });

    test('real Socket.IO HTTP handshake enforces JWT auth over live transport', async () => {
      const { token } = await createMember();
      const liveServer = http.createServer(app);
      const { Server } = require('socket.io');
      const liveIo = new Server(liveServer);
      liveIo.use(authenticateSocket);

      await new Promise((resolve) => liveServer.listen(0, '127.0.0.1', resolve));
      const { port } = liveServer.address();

      try {
        // Unauthenticated Engine.IO polling connect packet fails auth middleware
        const pollingRes = await fetch(`http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling`);
        const openBody = await pollingRes.text();
        const sidMatch = openBody.match(/"sid":"([^"]+)"/);
        expect(sidMatch).not.toBeNull();
        const sid = sidMatch[1];

        const connectAttempt = await fetch(
          `http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling&sid=${sid}`,
          { method: 'POST', body: '40' }
        );
        expect(connectAttempt.status).toBe(200);

        const pollErrorRes = await fetch(
          `http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling&sid=${sid}`
        );
        const errorPacket = await pollErrorRes.text();
        // Socket.IO error packet starts with 44 (ERROR) containing Authentication required
        expect(errorPacket).toContain('44');
        expect(errorPacket).toContain('Authentication required');

        // Authenticated Engine.IO polling connect with HttpOnly cookie on initial handshake succeeds (40{sid})
        const authPolling = await fetch(`http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling`, {
          headers: { Cookie: `token=${token}` },
        });
        const authOpen = await authPolling.text();
        const authSid = authOpen.match(/"sid":"([^"]+)"/)[1];

        await fetch(`http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling&sid=${authSid}`, {
          method: 'POST',
          headers: { Cookie: `token=${token}` },
          body: '40',
        });

        const authConnectPoll = await fetch(
          `http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling&sid=${authSid}`,
          { headers: { Cookie: `token=${token}` } }
        );
        const authConnectPacket = await authConnectPoll.text();
        expect(authConnectPacket).toContain('40{');
      } finally {
        liveIo.close();
        await new Promise((resolve) => liveServer.close(resolve));
      }
    });
  });

  describe('Private Messaging & Socket Chat Delivery', () => {
    test('sends, persists, delivers in real time, lists conversations, marks read, and enforces privacy & deactivation rules', async () => {
      const { user: alice, token: aliceToken } = await createMember({ businessName: 'Alice Corp' });
      const { user: bob, token: bobToken } = await createMember({ businessName: 'Bob Supplies' });
      const { token: charlieToken } = await createMember({ businessName: 'Charlie Outsider' });
      const { user: inactiveUser } = await createMember({ isActive: false });

      const { mockIO, emittedEvents, makeSocket } = createMockSocketSystem();
      setIO(mockIO);

      // 1. Alice sends message to Bob via REST
      const sendRes = await request(app)
        .post('/api/messages')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          receiverId: bob._id,
          content: 'Hello Bob, are your steel pallets still in stock?',
        });
      expect(sendRes.status).toBe(201);
      expect(sendRes.body.data.message.content).toContain('steel pallets');

      // Real-time emits went ONLY to Bob and Alice's private rooms
      expect(emittedEvents).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            room: getUserRoom(bob._id),
            eventName: 'message:new',
          }),
          expect.objectContaining({
            room: getUserRoom(alice._id),
            eventName: 'message:sent',
          }),
          expect.objectContaining({
            room: getUserRoom(bob._id),
            eventName: 'notification:new',
          }),
        ])
      );
      expect(emittedEvents.some((e) => e.room === getUserRoom(charlieToken))).toBe(false);

      // 2. Bob replies via Socket.IO chat handler (spoofed senderId must be ignored!)
      const bobSocket = makeSocket(bob);
      registerChatSocket(mockIO, bobSocket);

      const ackResult = await new Promise((resolve) => {
        bobSocket.trigger(
          'message:send',
          {
            senderId: alice._id.toString(), // Attempted impersonation must be ignored
            receiverId: alice._id.toString(),
            content: 'Yes Alice, 100 pallets are ready!',
          },
          resolve
        );
      });
      expect(ackResult.success).toBe(true);
      expect(ackResult.message.sender._id.toString()).toBe(bob._id.toString());

      // 3. Unrelated user Charlie cannot access Alice <-> Bob messages
      const charlieAttempt = await request(app)
        .get(`/api/messages/${bob._id}`)
        .set('Authorization', `Bearer ${charlieToken}`);
      expect(charlieAttempt.status).toBe(200);
      expect(charlieAttempt.body.data.items).toHaveLength(0);

      // 4. Alice lists conversations (shows unreadCount: 1 from Bob) and reads history (marks read)
      const convRes = await request(app)
        .get('/api/messages/conversations')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(convRes.status).toBe(200);
      expect(convRes.body.data.conversations).toHaveLength(1);
      expect(convRes.body.data.conversations[0].unreadCount).toBe(1);

      const historyRes = await request(app)
        .get(`/api/messages/${bob._id}?page=1&limit=10`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.data.items).toHaveLength(2);

      // Unread count should now be 0 after reading
      const convAfterRead = await request(app)
        .get('/api/messages/conversations')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(convAfterRead.body.data.conversations[0].unreadCount).toBe(0);

      // 5. Validation & restriction guards
      expect(
        (
          await request(app)
            .post('/api/messages')
            .set('Authorization', `Bearer ${aliceToken}`)
            .send({ receiverId: alice._id, content: 'Self message' })
        ).status
      ).toBe(400);

      expect(
        (
          await request(app)
            .post('/api/messages')
            .set('Authorization', `Bearer ${aliceToken}`)
            .send({ receiverId: inactiveUser._id, content: 'Hello inactive' })
        ).status
      ).toBe(403);

      expect(
        (
          await request(app)
            .post('/api/messages')
            .set('Authorization', `Bearer ${aliceToken}`)
            .send({ receiverId: bob._id, content: 'x'.repeat(2005) })
        ).status
      ).toBe(400);
    });
  });

  describe('Notifications & Activity Feed APIs, Deduplication, and Live Business Hooks', () => {
    test('paginates notifications, enforces ownership on mark-read, prevents duplicate dedupeKey, and exposes private activity feed', async () => {
      const { user: buyer, token: buyerToken } = await createMember({ tradingRole: 'both' });
      const { user: seller, token: sellerToken } = await createMember({ tradingRole: 'both' });

      const { mockIO, emittedEvents, makeSocket } = createMockSocketSystem();
      setIO(mockIO);

      // Seller creates inventory -> logs INVENTORY_CREATED activity & emits activity:new
      const invRes = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          productName: 'Surplus Aluminum Sheets',
          description: 'Unused 2mm aluminum sheets stacked in pallets',
          category: 'Metals',
          availableQuantity: 80,
          unit: 'sheets',
          originalPrice: 1000,
          sellingPrice: 700,
          condition: 'New',
          pickupLocation: 'Pune',
        });
      expect(invRes.status).toBe(201);
      const invId = invRes.body.data.inventory._id;

      // Buyer sends request -> seller receives REQUEST_RECEIVED notification in real time
      const reqRes = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ inventoryId: invId, requestedQuantity: 20, proposedPrice: 700 });
      expect(reqRes.status).toBe(201);
      const reqId = reqRes.body.data.request._id;

      // Seller accepts -> buyer receives REQUEST_ACCEPTED notification
      const acceptRes = await request(app)
        .patch(`/api/requests/${reqId}/accept`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({});
      expect(acceptRes.status).toBe(200);

      expect(
        emittedEvents.some(
          (e) => e.room === getUserRoom(buyer._id) && e.eventName === 'notification:new'
        )
      ).toBe(true);

      // Deduplication check: repeated notification with same dedupeKey creates only 1 doc
      await createNotification({
        recipient: buyer._id,
        type: 'REQUEST_ACCEPTED',
        title: 'Duplicate check',
        message: 'Should only persist once',
        dedupeKey: `TEST_DEDUPE:${reqId}`,
      });
      await createNotification({
        recipient: buyer._id,
        type: 'REQUEST_ACCEPTED',
        title: 'Duplicate check',
        message: 'Should only persist once',
        dedupeKey: `TEST_DEDUPE:${reqId}`,
      });
      const dedupedCount = await Notification.countDocuments({
        recipient: buyer._id,
        dedupeKey: `TEST_DEDUPE:${reqId}`,
      });
      expect(dedupedCount).toBe(1);

      // Buyer retrieves paginated notifications
      const notifListRes = await request(app)
        .get('/api/notifications?page=1&limit=10')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(notifListRes.status).toBe(200);
      expect(notifListRes.body.data.items.length).toBeGreaterThanOrEqual(2);
      expect(notifListRes.body.data.unreadCount).toBeGreaterThanOrEqual(2);

      const firstNotifId = notifListRes.body.data.items[0]._id;

      // Seller cannot mark buyer's notification as read -> 403
      const forbiddenRead = await request(app)
        .put(`/api/notifications/${firstNotifId}/read`)
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(forbiddenRead.status).toBe(403);

      // Buyer marks one notification as read via REST, and another via socket handler
      const markOneRes = await request(app)
        .put(`/api/notifications/${firstNotifId}/read`)
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(markOneRes.status).toBe(200);
      expect(markOneRes.body.data.notification.isRead).toBe(true);

      const buyerSocket = makeSocket(buyer);
      registerNotificationSocket(mockIO, buyerSocket);
      const secondNotifId = notifListRes.body.data.items[1]._id;
      const socketReadAck = await new Promise((resolve) => {
        buyerSocket.trigger('notification:mark_read', { notificationId: secondNotifId }, resolve);
      });
      expect(socketReadAck.success).toBe(true);

      // Mark all remaining notifications read
      const markAllRes = await request(app)
        .put('/api/notifications/read-all')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(markAllRes.status).toBe(200);

      const afterAllRes = await request(app)
        .get('/api/notifications?isRead=false')
        .set('Authorization', `Bearer ${buyerToken}`);
      expect(afterAllRes.body.data.unreadCount).toBe(0);

      // Activity feed scoping & pagination
      const sellerActRes = await request(app)
        .get('/api/activities?page=1&limit=10')
        .set('Authorization', `Bearer ${sellerToken}`);
      expect(sellerActRes.status).toBe(200);
      expect(sellerActRes.body.data.items.some((a) => a.type === 'INVENTORY_CREATED')).toBe(true);
      expect(
        sellerActRes.body.data.items.every((a) => a.user.toString() === seller._id.toString())
      ).toBe(true);
    });
  });
});

