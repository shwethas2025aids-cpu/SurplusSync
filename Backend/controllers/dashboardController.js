const mongoose = require('mongoose');
const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { BuyerRequirement } = require('../models/BuyerRequirement');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { Transaction } = require('../models/Transaction');
const { Notification } = require('../models/Notification');
const { Activity } = require('../models/Activity');
const asyncHandler = require('../utils/asyncHandler');
const { getSellerInventoryAlerts } = require('../services/alertService');

/**
 * Shared platform overview builder used by both /api/dashboard/admin and /api/admin/overview.
 */
async function buildPlatformOverview() {
  const [
    totalBusinesses,
    activeBusinesses,
    totalMembers,
    totalAdmins,
    totalInventory,
    activeListings,
    totalTransactions,
    completedTxAgg,
    categoryBreakdown,
    recentActivities,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'member' }),
    User.countDocuments({ role: 'admin' }),
    Inventory.countDocuments({}),
    Inventory.countDocuments({ status: { $in: ['Available', 'Partially Reserved'] } }),
    Transaction.countDocuments({}),
    Transaction.aggregate([
      { $match: { status: 'Completed' } },
      {
        $group: {
          _id: null,
          completedCount: { $sum: 1 },
          totalVolumeAmount: { $sum: '$totalAmount' },
          totalUnitsTraded: { $sum: '$quantity' },
        },
      },
    ]),
    Inventory.aggregate([
      {
        $group: {
          _id: '$category',
          listingsCount: { $sum: 1 },
          totalAvailableQuantity: { $sum: '$availableQuantity' },
          totalReservedQuantity: { $sum: '$reservedQuantity' },
        },
      },
      { $sort: { listingsCount: -1 } },
    ]),
    Activity.find({})
      .populate('actor', 'businessName ownerName role')
      .sort({ createdAt: -1 })
      .limit(15),
  ]);

  const txStats = completedTxAgg[0] || {
    completedCount: 0,
    totalVolumeAmount: 0,
    totalUnitsTraded: 0,
  };

  return {
    users: {
      totalBusinesses,
      activeBusinesses,
      totalMembers,
      totalAdmins,
    },
    inventory: {
      totalInventory,
      activeListings,
      categoryStatistics: categoryBreakdown.map((c) => ({
        category: c._id,
        listingsCount: c.listingsCount,
        totalAvailableQuantity: c.totalAvailableQuantity,
        totalReservedQuantity: c.totalReservedQuantity,
      })),
    },
    transactions: {
      totalTransactions,
      completedTransactions: txStats.completedCount,
      totalVolumeAmount: Number((txStats.totalVolumeAmount || 0).toFixed(2)),
      totalUnitsTraded: txStats.totalUnitsTraded || 0,
    },
    recentPlatformActivity: recentActivities,
  };
}

/**
 * @desc    Get buyer dashboard metrics scoped strictly to the authenticated buyer
 * @route   GET /api/dashboard/buyer
 * @access  Private (Member with buyer or both capability)
 */
const getBuyerDashboard = asyncHandler(async (req, res) => {
  const userId = new mongoose.Types.ObjectId(String(req.user._id));

  const [
    activeRequirementsCount,
    requirementStatusAgg,
    sentRequestsCount,
    pendingRequestsCount,
    acceptedRequestsCount,
    confirmedRequestsCount,
    rejectedRequestsCount,
    completedTxAgg,
    unreadNotificationsCount,
    recentNotifications,
    recentActivities,
  ] = await Promise.all([
    BuyerRequirement.countDocuments({
      buyer: userId,
      status: { $in: ['Open', 'Partially Fulfilled'] },
    }),
    BuyerRequirement.aggregate([
      { $match: { buyer: userId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    PurchaseRequest.countDocuments({ buyer: userId }),
    PurchaseRequest.countDocuments({ buyer: userId, status: 'Pending' }),
    PurchaseRequest.countDocuments({ buyer: userId, status: 'Accepted' }),
    PurchaseRequest.countDocuments({ buyer: userId, status: 'Buyer Confirmed' }),
    PurchaseRequest.countDocuments({ buyer: userId, status: 'Rejected' }),
    Transaction.aggregate([
      { $match: { buyer: userId, status: 'Completed' } },
      {
        $group: {
          _id: null,
          completedPurchasesCount: { $sum: 1 },
          totalPurchasedQuantity: { $sum: '$quantity' },
          totalSpending: { $sum: '$totalAmount' },
        },
      },
    ]),
    Notification.countDocuments({ recipient: userId, isRead: false }),
    Notification.find({ recipient: userId }).sort({ createdAt: -1 }).limit(5),
    Activity.find({ user: userId }).sort({ createdAt: -1 }).limit(10),
  ]);

  const txTotals = completedTxAgg[0] || {
    completedPurchasesCount: 0,
    totalPurchasedQuantity: 0,
    totalSpending: 0,
  };

  res.status(200).json({
    success: true,
    message: 'Buyer dashboard metrics fetched successfully',
    data: {
      activeRequirementsCount,
      requirementsByStatus: Object.fromEntries(
        requirementStatusAgg.map((row) => [row._id, row.count])
      ),
      requests: {
        sentRequestsCount,
        pendingRequestsCount,
        acceptedRequestsCount,
        confirmedRequestsCount,
        acceptedAndConfirmedCount: acceptedRequestsCount + confirmedRequestsCount,
        rejectedRequestsCount,
      },
      purchases: {
        completedPurchasesCount: txTotals.completedPurchasesCount,
        totalPurchasedQuantity: txTotals.totalPurchasedQuantity,
        totalSpending: Number((txTotals.totalSpending || 0).toFixed(2)),
      },
      savedListingsCount: (req.user.watchlist || []).length,
      unreadNotificationsCount,
      recentNotifications,
      recentActivities,
    },
  });
});

/**
 * @desc    Get seller dashboard metrics scoped strictly to the authenticated seller
 * @route   GET /api/dashboard/seller
 * @access  Private (Member with seller or both capability)
 */
const getSellerDashboard = asyncHandler(async (req, res) => {
  const userId = new mongoose.Types.ObjectId(String(req.user._id));

  const [
    inventoryTotalsAgg,
    categoryBreakdownAgg,
    pendingIncomingRequests,
    acceptedOffersCount,
    confirmedReservationsCount,
    completedTxAgg,
    alerts,
    unreadNotificationsCount,
    recentNotifications,
    recentActivities,
  ] = await Promise.all([
    Inventory.aggregate([
      { $match: { seller: userId } },
      {
        $group: {
          _id: null,
          totalListings: { $sum: 1 },
          activeListings: {
            $sum: {
              $cond: [{ $in: ['$status', ['Available', 'Partially Reserved']] }, 1, 0],
            },
          },
          totalAvailableQuantity: { $sum: '$availableQuantity' },
          totalReservedQuantity: { $sum: '$reservedQuantity' },
        },
      },
    ]),
    Inventory.aggregate([
      { $match: { seller: userId } },
      {
        $group: {
          _id: '$category',
          listingsCount: { $sum: 1 },
          availableQuantity: { $sum: '$availableQuantity' },
          reservedQuantity: { $sum: '$reservedQuantity' },
        },
      },
      { $sort: { listingsCount: -1 } },
    ]),
    PurchaseRequest.countDocuments({ seller: userId, status: 'Pending' }),
    PurchaseRequest.countDocuments({ seller: userId, status: 'Accepted' }),
    PurchaseRequest.countDocuments({ seller: userId, status: 'Buyer Confirmed' }),
    Transaction.aggregate([
      { $match: { seller: userId, status: 'Completed' } },
      {
        $group: {
          _id: null,
          completedTransactionsCount: { $sum: 1 },
          totalSoldQuantity: { $sum: '$quantity' },
          totalRevenue: { $sum: '$totalAmount' },
        },
      },
    ]),
    getSellerInventoryAlerts(userId),
    Notification.countDocuments({ recipient: userId, isRead: false }),
    Notification.find({ recipient: userId }).sort({ createdAt: -1 }).limit(5),
    Activity.find({ user: userId }).sort({ createdAt: -1 }).limit(10),
  ]);

  const invTotals = inventoryTotalsAgg[0] || {
    totalListings: 0,
    activeListings: 0,
    totalAvailableQuantity: 0,
    totalReservedQuantity: 0,
  };
  const salesTotals = completedTxAgg[0] || {
    completedTransactionsCount: 0,
    totalSoldQuantity: 0,
    totalRevenue: 0,
  };

  res.status(200).json({
    success: true,
    message: 'Seller dashboard metrics fetched successfully',
    data: {
      inventory: {
        totalListings: invTotals.totalListings,
        activeListings: invTotals.activeListings,
        totalAvailableQuantity: invTotals.totalAvailableQuantity,
        totalReservedQuantity: invTotals.totalReservedQuantity,
        totalUnreservedQuantity: Math.max(
          0,
          invTotals.totalAvailableQuantity - invTotals.totalReservedQuantity
        ),
        categoryBreakdown: categoryBreakdownAgg.map((row) => ({
          category: row._id,
          listingsCount: row.listingsCount,
          availableQuantity: row.availableQuantity,
          reservedQuantity: row.reservedQuantity,
        })),
      },
      requests: {
        pendingIncomingRequests,
        acceptedOffersCount,
        confirmedReservationsCount,
        acceptedOffersAndReservations: acceptedOffersCount + confirmedReservationsCount,
      },
      sales: {
        completedTransactionsCount: salesTotals.completedTransactionsCount,
        totalSoldQuantity: salesTotals.totalSoldQuantity,
        totalRevenue: Number((salesTotals.totalRevenue || 0).toFixed(2)),
      },
      alerts,
      ratingSummary: {
        averageRating: req.user.averageRating || 0,
        totalReviews: req.user.totalReviews || 0,
      },
      unreadNotificationsCount,
      recentNotifications,
      recentActivities,
    },
  });
});

/**
 * @desc    Get platform-wide admin dashboard overview
 * @route   GET /api/dashboard/admin
 * @access  Private (Admin only)
 */
const getAdminDashboard = asyncHandler(async (req, res) => {
  const overview = await buildPlatformOverview();

  res.status(200).json({
    success: true,
    message: 'Admin dashboard metrics fetched successfully',
    data: overview,
  });
});

/**
 * @desc    Get date-based trade trends and category analytics (scoped by role)
 * @route   GET /api/dashboard/analytics
 * @access  Private
 */
const getAnalytics = asyncHandler(async (req, res) => {
  const days = req.query.days || 30;
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const userId = new mongoose.Types.ObjectId(String(req.user._id));

  const txMatch = { createdAt: { $gte: startDate } };
  const invMatch = {};

  if (req.user.role !== 'admin') {
    txMatch.$or = [{ buyer: userId }, { seller: userId }];
    invMatch.seller = userId;
  }

  const [dailyTrends, statusSummary, inventoryByCategory] = await Promise.all([
    Transaction.aggregate([
      { $match: txMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          transactionsCount: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          totalAmount: { $sum: '$totalAmount' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Transaction.aggregate([
      { $match: txMatch },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
        },
      },
    ]),
    Inventory.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: '$category',
          listingsCount: { $sum: 1 },
          totalAvailableQuantity: { $sum: '$availableQuantity' },
        },
      },
      { $sort: { listingsCount: -1 } },
    ]),
  ]);

  res.status(200).json({
    success: true,
    message: 'Analytics fetched successfully',
    data: {
      scope: req.user.role === 'admin' ? 'platform' : 'business',
      periodDays: days,
      dailyTrends: dailyTrends.map((row) => ({
        date: row._id,
        transactionsCount: row.transactionsCount,
        totalQuantity: row.totalQuantity,
        totalAmount: Number((row.totalAmount || 0).toFixed(2)),
      })),
      transactionsByStatus: statusSummary.map((row) => ({
        status: row._id,
        count: row.count,
        totalAmount: Number((row.totalAmount || 0).toFixed(2)),
      })),
      inventoryByCategory: inventoryByCategory.map((row) => ({
        category: row._id,
        listingsCount: row.listingsCount,
        totalAvailableQuantity: row.totalAvailableQuantity,
      })),
    },
  });
});

module.exports = {
  buildPlatformOverview,
  getBuyerDashboard,
  getSellerDashboard,
  getAdminDashboard,
  getAnalytics,
};

