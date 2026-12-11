const { Inventory } = require('../models/Inventory');
const { Notification } = require('../models/Notification');
const { createNotification } = require('./notificationService');
const { logActivity } = require('./activityService');

let alertIntervalHandle = null;
let isRunningAlertSweep = false;

/**
 * Read alert threshold settings from environment variables with safe defaults.
 */
function getAlertThresholds() {
  const expiryDays = Number(process.env.EXPIRY_ALERT_DAYS);
  const overstockQty = Number(process.env.OVERSTOCK_MIN_QUANTITY);
  const unsoldDays = Number(process.env.OVERSTOCK_UNSOLD_DAYS);
  const lowStockQty = Number(process.env.LOW_STOCK_THRESHOLD);

  return {
    expiryAlertDays: Number.isFinite(expiryDays) && expiryDays > 0 ? expiryDays : 7,
    overstockMinQuantity: Number.isFinite(overstockQty) && overstockQty > 0 ? overstockQty : 100,
    overstockUnsoldDays: Number.isFinite(unsoldDays) && unsoldDays > 0 ? unsoldDays : 30,
    lowStockThreshold: Number.isFinite(lowStockQty) && lowStockQty >= 0 ? lowStockQty : 10,
  };
}

/**
 * Send an inventory alert notification once per dedupeKey and log activity if newly created.
 */
async function sendDeduplicatedAlert({ sellerId, inventoryId, dedupeKey, title, message }) {
  const alreadySent = await Notification.exists({ recipient: sellerId, dedupeKey });
  if (alreadySent) {
    return false;
  }

  await createNotification({
    recipient: sellerId,
    type: 'INVENTORY_ALERT',
    title,
    message,
    relatedEntity: { entityType: 'Inventory', entityId: inventoryId },
    dedupeKey,
  });

  try {
    await logActivity({
      user: sellerId,
      type: 'INVENTORY_ALERT',
      title,
      description: message,
      relatedEntity: { entityType: 'Inventory', entityId: inventoryId },
    });
  } catch (err) {
    // Non-blocking activity log
  }

  return true;
}

/**
 * Detect expired listings, transition unreserved expired listings to 'Expired',
 * and notify sellers without modifying stock quantities.
 */
async function processExpiredInventoryAlerts() {
  const now = new Date();
  const expiredCandidates = await Inventory.find({
    expiryDate: { $lte: now },
    status: { $nin: ['Sold', 'Inactive'] },
  }).select('_id seller productName expiryDate status reservedQuantity');

  // Safely mark unreserved expired listings as Expired so they cannot be purchased or reserved
  const unreservedExpiredIds = expiredCandidates
    .filter((item) => item.status !== 'Expired' && (item.reservedQuantity || 0) === 0)
    .map((item) => item._id);

  if (unreservedExpiredIds.length > 0) {
    await Inventory.updateMany(
      { _id: { $in: unreservedExpiredIds }, reservedQuantity: 0 },
      { $set: { status: 'Expired' } }
    );
  }

  let newAlerts = 0;
  for (const item of expiredCandidates) {
    const created = await sendDeduplicatedAlert({
      sellerId: item.seller,
      inventoryId: item._id,
      dedupeKey: `ALERT_EXPIRED:${item._id}`,
      title: 'Inventory listing expired',
      message: `Your listing "${item.productName}" has passed its expiry date and is no longer purchasable.`,
    });
    if (created) newAlerts += 1;
  }

  return { count: expiredCandidates.length, newAlerts };
}

/**
 * Identify active listings approaching their expiry date and alert sellers (no stock mutation).
 */
async function processExpiringSoonAlerts(thresholds = getAlertThresholds()) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + thresholds.expiryAlertDays * 24 * 60 * 60 * 1000);

  const expiringSoon = await Inventory.find({
    status: { $in: ['Available', 'Partially Reserved'] },
    expiryDate: { $gt: now, $lte: cutoff },
    $expr: { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
  }).select('_id seller productName availableQuantity reservedQuantity unit expiryDate');

  let newAlerts = 0;
  for (const item of expiringSoon) {
    const unreserved = Math.max(0, item.availableQuantity - item.reservedQuantity);
    const created = await sendDeduplicatedAlert({
      sellerId: item.seller,
      inventoryId: item._id,
      dedupeKey: `ALERT_EXPIRING_SOON:${item._id}`,
      title: 'Inventory expiring soon',
      message: `"${item.productName}" (${unreserved} ${item.unit} available) expires within ${thresholds.expiryAlertDays} days.`,
    });
    if (created) newAlerts += 1;
  }

  return { count: expiringSoon.length, newAlerts };
}

/**
 * Identify overstocked or long-unsold listings and alert sellers without changing quantities.
 */
async function processOverstockAlerts(thresholds = getAlertThresholds()) {
  const now = new Date();
  const unsoldCutoff = new Date(
    now.getTime() - thresholds.overstockUnsoldDays * 24 * 60 * 60 * 1000
  );

  const overstockItems = await Inventory.find({
    status: { $in: ['Available', 'Partially Reserved'] },
    $expr: { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
    $or: [
      {
        $expr: {
          $gte: [
            { $subtract: ['$availableQuantity', '$reservedQuantity'] },
            thresholds.overstockMinQuantity,
          ],
        },
      },
      { createdAt: { $lte: unsoldCutoff } },
    ],
  }).select('_id seller productName availableQuantity reservedQuantity unit createdAt');

  let newAlerts = 0;
  for (const item of overstockItems) {
    const unreserved = Math.max(0, item.availableQuantity - item.reservedQuantity);
    const created = await sendDeduplicatedAlert({
      sellerId: item.seller,
      inventoryId: item._id,
      dedupeKey: `ALERT_OVERSTOCK:${item._id}`,
      title: 'Overstock / unsold inventory alert',
      message: `"${item.productName}" still has ${unreserved} ${item.unit} unsold. Consider updating pricing or reviewing matching buyer requirements.`,
    });
    if (created) newAlerts += 1;
  }

  return { count: overstockItems.length, newAlerts };
}

/**
 * Execute one full inventory alert sweep safely with overlap protection.
 */
async function runInventoryAlertSweep() {
  if (isRunningAlertSweep) {
    return { skipped: true, expired: 0, expiringSoon: 0, overstock: 0, newAlertsSent: 0 };
  }

  isRunningAlertSweep = true;
  try {
    const thresholds = getAlertThresholds();
    const [expiredRes, expiringSoonRes, overstockRes] = await Promise.all([
      processExpiredInventoryAlerts(),
      processExpiringSoonAlerts(thresholds),
      processOverstockAlerts(thresholds),
    ]);

    return {
      skipped: false,
      expired: expiredRes.count,
      expiringSoon: expiringSoonRes.count,
      overstock: overstockRes.count,
      newAlertsSent: expiredRes.newAlerts + expiringSoonRes.newAlerts + overstockRes.newAlerts,
    };
  } finally {
    isRunningAlertSweep = false;
  }
}

/**
 * Query live expiry, overstock, and low-stock alerts scoped strictly to a seller's inventory.
 */
async function getSellerInventoryAlerts(sellerId) {
  const thresholds = getAlertThresholds();
  const now = new Date();
  const expiryCutoff = new Date(now.getTime() + thresholds.expiryAlertDays * 24 * 60 * 60 * 1000);
  const unsoldCutoff = new Date(
    now.getTime() - thresholds.overstockUnsoldDays * 24 * 60 * 60 * 1000
  );

  const [expiredListings, expiringSoonListings, overstockListings, lowStockListings] =
    await Promise.all([
      Inventory.find({
        seller: sellerId,
        $or: [{ status: 'Expired' }, { expiryDate: { $lte: now }, status: { $ne: 'Sold' } }],
      }).select('productName availableQuantity reservedQuantity unit expiryDate status'),
      Inventory.find({
        seller: sellerId,
        status: { $in: ['Available', 'Partially Reserved'] },
        expiryDate: { $gt: now, $lte: expiryCutoff },
        $expr: { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
      }).select('productName availableQuantity reservedQuantity unit expiryDate status'),
      Inventory.find({
        seller: sellerId,
        status: { $in: ['Available', 'Partially Reserved'] },
        $expr: { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
        $or: [
          {
            $expr: {
              $gte: [
                { $subtract: ['$availableQuantity', '$reservedQuantity'] },
                thresholds.overstockMinQuantity,
              ],
            },
          },
          { createdAt: { $lte: unsoldCutoff } },
        ],
      }).select('productName availableQuantity reservedQuantity unit createdAt status'),
      Inventory.find({
        seller: sellerId,
        status: { $in: ['Available', 'Partially Reserved'] },
        $expr: {
          $and: [
            { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
            { $lte: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, thresholds.lowStockThreshold] },
          ],
        },
      }).select('productName availableQuantity reservedQuantity unit status'),
    ]);

  return {
    thresholds,
    expiredListings,
    expiringSoonListings,
    overstockListings,
    lowStockListings,
  };
}

/**
 * Start the periodic inventory alert check using Node's native setInterval.
 */
function startInventoryAlertJob(intervalMs) {
  if (alertIntervalHandle) {
    return alertIntervalHandle;
  }

  const configuredMs = Number(intervalMs ?? process.env.ALERT_CHECK_INTERVAL_MS);
  const checkInterval = Number.isFinite(configuredMs) && configuredMs >= 1000 ? configuredMs : 3600000;

  runInventoryAlertSweep().catch((err) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Initial inventory alert sweep failed:', err.message);
    }
  });

  alertIntervalHandle = setInterval(() => {
    runInventoryAlertSweep().catch((err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.error('Periodic inventory alert sweep failed:', err.message);
      }
    });
  }, checkInterval);

  if (typeof alertIntervalHandle.unref === 'function') {
    alertIntervalHandle.unref();
  }

  return alertIntervalHandle;
}

/**
 * Stop the periodic inventory alert scheduler cleanly.
 */
function stopInventoryAlertJob() {
  if (alertIntervalHandle) {
    clearInterval(alertIntervalHandle);
    alertIntervalHandle = null;
  }
}

function isInventoryAlertJobRunning() {
  return alertIntervalHandle !== null;
}

module.exports = {
  getAlertThresholds,
  processExpiredInventoryAlerts,
  processExpiringSoonAlerts,
  processOverstockAlerts,
  runInventoryAlertSweep,
  getSellerInventoryAlerts,
  startInventoryAlertJob,
  stopInventoryAlertJob,
  isInventoryAlertJobRunning,
};

