const os = require('os');
const mongoose = require('mongoose');

let listenersAttached = false;

/**
 * Connect to MongoDB using the configured connection string.
 * @param {string} [uri] - Optional MongoDB URI override (used in tests).
 * @returns {Promise<mongoose.Connection>}
 */
async function connectDB(uri, extraOptions = {}) {
  const mongoUri = uri || process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }

  if (!listenersAttached) {
    mongoose.connection.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.error('MongoDB connection error:', err.message);
      }
    });

    mongoose.connection.on('disconnected', () => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('MongoDB disconnected.');
      }
    });

    listenersAttached = true;
  }

  const connection = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000,
    family: 4,
    // Supply Node's os module directly so MongoDB driver works inside Jest VM contexts
    runtimeAdapters: { os },
    ...extraOptions,
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(`MongoDB connected: ${connection.connection.host}/${connection.connection.name}`);
  }

  return connection.connection;
}

/**
 * Close the active MongoDB connection cleanly.
 * @returns {Promise<void>}
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

/**
 * Check whether the current MongoDB deployment supports multi-document transactions.
 * Standalone MongoDB instances do not support sessions/transactions; replica sets and sharded clusters do.
 * @returns {Promise<boolean>}
 */
async function supportsTransactions() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }

  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch (error) {
    return false;
  }
}

/**
 * Return a human-readable connection state label for health checks.
 * @returns {string}
 */
function getDatabaseStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = {
  connectDB,
  disconnectDB,
  supportsTransactions,
  getDatabaseStatus,
};

