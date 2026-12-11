const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');

dotenv.config({ path: path.join(__dirname, '.env'), quiet: true });

const { connectDB, disconnectDB, getDatabaseStatus } = require('./config/db');
const { AppError, notFound, errorHandler } = require('./middleware/errorMiddleware');
const { rejectMongoOperators } = require('./middleware/validateMiddleware');
const { validateJwtConfiguration } = require('./utils/generateToken');
const {
  startReservationExpiryJob,
  stopReservationExpiryJob,
} = require('./services/reservationService');
const {
  startInventoryAlertJob,
  stopInventoryAlertJob,
} = require('./services/alertService');
const { initSocketServer } = require('./sockets/socketManager');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const requirementRoutes = require('./routes/requirementRoutes');
const matchingRoutes = require('./routes/matchingRoutes');
const requestRoutes = require('./routes/requestRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const aiRoutes = require('./routes/aiRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const messageRoutes = require('./routes/messageRoutes');
const activityRoutes = require('./routes/activityRoutes');
const watchlistRoutes = require('./routes/watchlistRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const server = http.createServer(app);
const io = initSocketServer(server);

/**
 * Parse allowed frontend origins from CLIENT_URL (comma-separated supported).
 */
function getAllowedOrigins() {
  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

// Security HTTP headers
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}
app.use(helmet());

// Restricted CORS for configured frontend origins
const allowedOrigins = getAllowedOrigins();
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser tools (curl, Postman, Supertest) with no Origin header
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origin not allowed by CORS policy', 403));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Request body, cookie parsers, and NoSQL operator injection guard
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(rejectMongoOperators);

// General rate limiter for API routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 200,
  standardHeaders: true,
  legacyHeaders: false,

  // Health checks should not consume the general API request limit
  skip: (req) => req.originalUrl.split('?')[0] === '/api/health',

  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
  },
});

app.use('/api', apiLimiter);

// Health check endpoint to verify server and MongoDB status
app.get('/api/health', (req, res) => {
  const dbStatus = getDatabaseStatus();
  const isDbConnected = dbStatus === 'connected';

  res.status(isDbConnected ? 200 : 503).json({
    success: isDbConnected,
    message: isDbConnected
      ? 'SurplusSync API is running and connected to MongoDB'
      : 'SurplusSync API is running, but MongoDB is not connected',
    data: {
      service: 'surplussync-backend',
      environment: process.env.NODE_ENV || 'development',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/requirements', requirementRoutes);
app.use('/api/matching', matchingRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);

// 404 and centralized error handlers
app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 3000;

/**
 * Connect to MongoDB and start listening on the configured HTTP port.
 */
async function startServer() {
  try {
    validateJwtConfiguration();
    await connectDB();
    startReservationExpiryJob();
    startInventoryAlertJob();
    server.listen(PORT, () => {
      console.log(`SurplusSync server listening on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
    });
  } catch (error) {
    console.error('Failed to start SurplusSync server:', error.message);
    process.exit(1);
  }
}

/**
 * Gracefully stop scheduled jobs, Socket.IO, HTTP server, and MongoDB connection.
 */
async function closeServer() {
  stopReservationExpiryJob();
  stopInventoryAlertJob();
  if (io) {
    io.close();
  }
  if (server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
}

// Graceful shutdown handling
async function shutdown(signal) {
  console.log(`\n${signal} received. Closing server and database connections...`);
  await closeServer();
  process.exit(0);
}

if (require.main === module) {
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Promise Rejection:', reason);
    shutdown('unhandledRejection');
  });

  startServer();
}

module.exports = { app, server, io, closeServer };

