const { Server } = require('socket.io');
const User = require('../models/User');
const { COOKIE_NAME, verifyToken } = require('../utils/generateToken');
const { registerNotificationSocket } = require('./notificationSocket');
const { registerChatSocket } = require('./chatSocket');

let ioInstance = null;

/**
 * Parse allowed Socket.IO origins from SOCKET_CORS_ORIGIN or CLIENT_URL.
 */
function getSocketAllowedOrigins() {
  const raw = process.env.SOCKET_CORS_ORIGIN || process.env.CLIENT_URL || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Parse raw Cookie header string into key-value map.
 */
function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return cookies;
  }

  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch (error) {
        cookies[key] = val;
      }
    }
  }

  return cookies;
}

/**
 * Extract JWT from HttpOnly cookie, handshake auth, or Authorization Bearer header.
 */
function extractSocketToken(socket) {
  const cookies = parseCookies(socket.handshake?.headers?.cookie || '');
  if (cookies[COOKIE_NAME]) {
    return cookies[COOKIE_NAME];
  }

  if (socket.handshake?.auth?.token) {
    const rawAuthToken = String(socket.handshake.auth.token).trim();
    return rawAuthToken.startsWith('Bearer ') ? rawAuthToken.slice(7).trim() : rawAuthToken;
  }

  const authHeader = socket.handshake?.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
}

/**
 * Socket.IO authentication middleware using the same JWT + live User checks as HTTP routes.
 */
async function authenticateSocket(socket, next) {
  try {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error('Authentication required.'));
    }

    const decoded = verifyToken(token);
    const user = await User.findById(decoded.id);

    if (!user) {
      return next(new Error('User account no longer exists.'));
    }

    if (!user.isActive) {
      return next(new Error('Account is deactivated.'));
    }

    socket.user = user;
    socket.userId = String(user._id);
    return next();
  } catch (error) {
    return next(new Error('Invalid or expired authentication token.'));
  }
}

/**
 * Build private Socket.IO room name for a user.
 */
function getUserRoom(userId) {
  return `user:${String(userId)}`;
}

/**
 * Initialize Socket.IO on the shared HTTP server with JWT authentication and room isolation.
 */
function initSocketServer(httpServer) {
  if (ioInstance) {
    return ioInstance;
  }

  const allowedOrigins = getSocketAllowedOrigins();

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by Socket.IO CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    // Always join strictly the authenticated user's own private room
    const privateRoom = getUserRoom(socket.userId);
    socket.join(privateRoom);

    socket.emit('connection:ready', {
      userId: socket.userId,
      room: privateRoom,
    });

    registerNotificationSocket(io, socket);
    registerChatSocket(io, socket);

    socket.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.error(`Socket error (${socket.userId}):`, err.message);
      }
    });

    socket.on('disconnect', () => {
      // Room memberships are cleaned up automatically by Socket.IO on disconnect
    });
  });

  ioInstance = io;
  return io;
}

/**
 * Return the active Socket.IO server instance (or null if not initialized).
 */
function getIO() {
  return ioInstance;
}

/**
 * Set or clear the Socket.IO instance (primarily for clean test isolation).
 */
function setIO(io) {
  ioInstance = io;
}

/**
 * Emit an event strictly to a single authenticated user's private room.
 */
function emitToUser(userId, eventName, payload) {
  if (!ioInstance || !userId) {
    return false;
  }
  ioInstance.to(getUserRoom(userId)).emit(eventName, payload);
  return true;
}

module.exports = {
  parseCookies,
  extractSocketToken,
  authenticateSocket,
  getUserRoom,
  initSocketServer,
  getIO,
  setIO,
  emitToUser,
};

