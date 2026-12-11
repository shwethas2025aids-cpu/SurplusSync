const { Inventory } = require('../models/Inventory');
const { BuyerRequirement } = require('../models/BuyerRequirement');
const { AppError } = require('../middleware/errorMiddleware');

// Configurable rule-based scoring weights (total = 100 points)
const MATCHING_WEIGHTS = {
  productSimilarity: 25,
  category: 15,
  quantity: 20,
  price: 20,
  location: 10,
  condition: 5,
  expiry: 5,
};

const CONDITION_RANK = {
  'Near Expiry': 0,
  Fair: 1,
  Refurbished: 2,
  Good: 3,
  'Like New': 4,
  New: 5,
};

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'are',
  'was',
  'lot',
  'surplus',
  'bulk',
  'new',
]);

const SELLER_MATCH_FIELDS =
  'businessName ownerName businessCategory location logo averageRating totalReviews completedTradesCount isActive';

/**
 * Extract normalized lowercase alphanumeric tokens for transparent text comparison.
 */
function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

/**
 * Compute token overlap ratio against the reference token set (0 to 1).
 */
function computeTokenOverlap(sourceTokens, targetTokens) {
  if (sourceTokens.length === 0 || targetTokens.length === 0) {
    return 0;
  }
  const targetSet = new Set(targetTokens);
  const uniqueSource = [...new Set(sourceTokens)];
  const hits = uniqueSource.filter((token) => targetSet.has(token)).length;
  return hits / uniqueSource.length;
}

/**
 * Score a single inventory listing against a buyer requirement using explicit rules (0 to 100).
 */
function scoreInventoryAgainstRequirement(listing, requirement, weights = MATCHING_WEIGHTS) {
  const explanations = [];
  const breakdown = {
    productSimilarity: 0,
    category: 0,
    quantity: 0,
    price: 0,
    location: 0,
    condition: 0,
    expiry: 0,
  };

  // 1. Product name & description similarity
  const reqName = (requirement.productName || '').trim().toLowerCase();
  const invName = (listing.productName || '').trim().toLowerCase();
  const reqNameTokens = tokenize(requirement.productName);
  const invNameTokens = tokenize(listing.productName);
  const reqDescTokens = tokenize(requirement.description);
  const invDescTokens = tokenize(listing.description);

  let nameScore = 0;
  if (reqName && invName && (invName.includes(reqName) || reqName.includes(invName))) {
    nameScore = Math.round(weights.productSimilarity * 0.72);
    explanations.push(`Product name closely matches "${requirement.productName}"`);
  } else {
    const nameOverlap = computeTokenOverlap(reqNameTokens, invNameTokens);
    nameScore = Math.round(weights.productSimilarity * 0.72 * nameOverlap);
    if (nameOverlap > 0) {
      explanations.push(
        `Product name shares ${Math.round(nameOverlap * 100)}% keyword overlap`
      );
    }
  }

  const descOverlap = computeTokenOverlap(reqDescTokens, [...invNameTokens, ...invDescTokens]);
  const descScore = Math.round(weights.productSimilarity * 0.28 * descOverlap);
  breakdown.productSimilarity = Math.min(weights.productSimilarity, nameScore + descScore);

  // 2. Category compatibility
  const reqCat = (requirement.category || '').trim().toLowerCase();
  const invCat = (listing.category || '').trim().toLowerCase();
  if (reqCat && invCat && reqCat === invCat) {
    breakdown.category = weights.category;
    explanations.push(`Exact category match (${listing.category})`);
  } else if (reqCat && invCat && (invCat.includes(reqCat) || reqCat.includes(invCat))) {
    breakdown.category = Math.round(weights.category * 0.6);
    explanations.push(`Related category match (${listing.category})`);
  } else if (computeTokenOverlap(tokenize(reqCat), tokenize(invCat)) > 0) {
    breakdown.category = Math.round(weights.category * 0.5);
    explanations.push(`Partial category keyword overlap (${listing.category})`);
  }

  // Guardrail: never rank completely unrelated products with zero name/category overlap as matches
  if (breakdown.productSimilarity === 0 && breakdown.category === 0) {
    return {
      matchScore: 0,
      matchPercentage: 0,
      scoreBreakdown: breakdown,
      explanation: ['Unrelated product name and category'],
      matchSummary: 'Unrelated product (0% match)',
      availableForPurchase: Math.max(
        0,
        (listing.availableQuantity || 0) - (listing.reservedQuantity || 0)
      ),
      canFulfillFull: false,
      fulfillableQuantity: 0,
      shortfallQuantity: requirement.remainingQuantity || requirement.requiredQuantity,
      fulfillmentType: 'Partial',
    };
  }

  // 3. Quantity & partial fulfillment compatibility
  const neededQty =
    requirement.remainingQuantity > 0
      ? requirement.remainingQuantity
      : requirement.requiredQuantity;
  const availableForPurchase = Math.max(
    0,
    (listing.availableQuantity || 0) - (listing.reservedQuantity || 0)
  );
  const fulfillableQuantity = Math.min(availableForPurchase, neededQty);
  const shortfallQuantity = Math.max(0, neededQty - availableForPurchase);
  const canFulfillFull = availableForPurchase >= neededQty;
  const fulfillmentType = canFulfillFull ? 'Full' : 'Partial';

  if (canFulfillFull) {
    breakdown.quantity = weights.quantity;
    explanations.push(
      `Can fulfill 100% of required quantity (${availableForPurchase} ${listing.unit} available vs ${neededQty} needed)`
    );
  } else if (availableForPurchase > 0) {
    const ratio = availableForPurchase / neededQty;
    breakdown.quantity = Math.max(3, Math.round(weights.quantity * ratio));
    explanations.push(
      `Supports partial fulfillment: ${availableForPurchase} of ${neededQty} ${listing.unit} available (${shortfallQuantity} shortfall)`
    );
  }

  if (
    requirement.unit &&
    listing.unit &&
    requirement.unit.trim().toLowerCase() !== listing.unit.trim().toLowerCase()
  ) {
    explanations.push(
      `Unit difference noted: listing uses "${listing.unit}", requirement specifies "${requirement.unit}"`
    );
  }

  // 4. Price compatibility
  const targetPrice = requirement.targetPrice;
  const sellingPrice = listing.sellingPrice;
  if (sellingPrice <= targetPrice) {
    breakdown.price = weights.price;
    const savingsPct =
      targetPrice > 0 ? Math.round(((targetPrice - sellingPrice) / targetPrice) * 100) : 0;
    explanations.push(
      savingsPct > 0
        ? `Within target price (${sellingPrice} vs target ${targetPrice}, ${savingsPct}% below target)`
        : `Matches exact target price (${sellingPrice})`
    );
  } else if (targetPrice > 0 && sellingPrice <= targetPrice * 1.15) {
    breakdown.price = Math.round(weights.price * 0.7);
    explanations.push(`Slightly above target price (${sellingPrice} vs target ${targetPrice})`);
  } else if (targetPrice > 0 && sellingPrice <= targetPrice * 1.35) {
    breakdown.price = Math.round(weights.price * 0.35);
    explanations.push(`Moderately above target price (${sellingPrice} vs target ${targetPrice})`);
  } else {
    explanations.push(`Price exceeds target (${sellingPrice} vs target ${targetPrice})`);
  }

  // 5. Location compatibility
  const reqLoc = (requirement.preferredLocation || '').trim().toLowerCase();
  const invLoc = (listing.pickupLocation || '').trim().toLowerCase();
  if (reqLoc && invLoc && reqLoc === invLoc) {
    breakdown.location = weights.location;
    explanations.push(`Exact pickup location match (${listing.pickupLocation})`);
  } else if (reqLoc && invLoc && (invLoc.includes(reqLoc) || reqLoc.includes(invLoc))) {
    breakdown.location = Math.round(weights.location * 0.8);
    explanations.push(`Same city/region (${listing.pickupLocation})`);
  } else if ((requirement.maxDistanceKm || 0) >= 200) {
    breakdown.location = Math.round(weights.location * 0.4);
    explanations.push(
      `Different location (${listing.pickupLocation}), within flexible distance tolerance (${requirement.maxDistanceKm} km)`
    );
  } else {
    explanations.push(
      `Location differs (${listing.pickupLocation} vs preferred ${requirement.preferredLocation})`
    );
  }

  // 6. Condition suitability
  const minCondRank = CONDITION_RANK[requirement.minimumCondition] ?? CONDITION_RANK.Fair;
  const invCondRank = CONDITION_RANK[listing.condition] ?? CONDITION_RANK.Fair;
  if (invCondRank >= minCondRank) {
    breakdown.condition = weights.condition;
    explanations.push(
      `Condition "${listing.condition}" meets minimum "${requirement.minimumCondition}"`
    );
  } else if (invCondRank === minCondRank - 1) {
    breakdown.condition = Math.round(weights.condition * 0.4);
    explanations.push(
      `Condition "${listing.condition}" is one tier below minimum "${requirement.minimumCondition}"`
    );
  } else {
    explanations.push(
      `Condition "${listing.condition}" is below minimum "${requirement.minimumCondition}"`
    );
  }

  // 7. Expiry date suitability
  if (!listing.expiryDate) {
    breakdown.expiry = weights.expiry;
    explanations.push('No expiry limit on this inventory');
  } else {
    const expiryTime = new Date(listing.expiryDate).getTime();
    const requiredByTime = new Date(requirement.requiredByDate).getTime();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    if (expiryTime >= requiredByTime + thirtyDaysMs) {
      breakdown.expiry = weights.expiry;
      explanations.push('Expiry date provides >30 days buffer past required-by date');
    } else if (expiryTime > requiredByTime) {
      breakdown.expiry = Math.round(weights.expiry * 0.6);
      explanations.push('Expires after required-by date with a short shelf-life buffer');
    } else {
      breakdown.expiry = 0;
      explanations.push('Warning: product expires on or before the required-by date');
    }
  }

  const rawScore = Object.values(breakdown).reduce((sum, val) => sum + val, 0);
  const matchScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    matchScore,
    matchPercentage: matchScore,
    scoreBreakdown: breakdown,
    explanation: explanations,
    matchSummary: `${matchScore}% rule-based match (${fulfillmentType} fulfillment: ${fulfillableQuantity}/${neededQty} ${listing.unit})`,
    availableForPurchase,
    canFulfillFull,
    fulfillableQuantity,
    shortfallQuantity,
    fulfillmentType,
  };
}

/**
 * Build a multi-seller split fulfillment plan when individual sellers cannot cover the full quantity.
 */
function buildFulfillmentPlan(matches, neededQuantity) {
  let remainingToAllocate = neededQuantity;
  const suggestedSplit = [];

  for (const match of matches) {
    if (remainingToAllocate <= 0) {
      break;
    }
    if (match.availableForPurchase <= 0) {
      continue;
    }

    const allocatedQuantity = Math.min(match.availableForPurchase, remainingToAllocate);
    suggestedSplit.push({
      inventoryId: match.inventory._id,
      productName: match.inventory.productName,
      sellerId: match.seller._id,
      sellerName: match.seller.businessName,
      allocatedQuantity,
      sellingPrice: match.sellingPrice,
      estimatedSubtotal: Number((allocatedQuantity * match.sellingPrice).toFixed(2)),
      matchScore: match.matchScore,
    });
    remainingToAllocate -= allocatedQuantity;
  }

  const totalAvailableAcrossMatches = matches.reduce(
    (sum, item) => sum + item.availableForPurchase,
    0
  );

  return {
    requiredQuantity: neededQuantity,
    isFullySatisfiableBySingleSeller: matches.some((item) => item.canFulfillFull),
    canFulfillCombined: totalAvailableAcrossMatches >= neededQuantity,
    totalAvailableAcrossMatches,
    unfulfilledGap: Math.max(0, neededQuantity - totalAvailableAcrossMatches),
    suggestedSplit,
    alternativeSellersCount: Math.max(0, matches.length - 1),
  };
}

/**
 * Find, score, filter, sort, and paginate matching inventory listings for a buyer requirement.
 * Read-only: never reserves or modifies stock.
 */
async function findMatchesForRequirement(requirementId, buyerId, queryParams = {}) {
  const requirement = await BuyerRequirement.findById(requirementId);
  if (!requirement) {
    throw new AppError('Buyer requirement not found', 404);
  }

  if (requirement.buyer.toString() !== buyerId.toString()) {
    throw new AppError(
      'You are not authorized to run matching for another buyer’s private requirement.',
      403
    );
  }

  const {
    minScore = 15,
    location,
    maxPrice,
    fulfillmentType = 'all',
    sortBy = 'score_desc',
    page = 1,
    limit = 10,
  } = queryParams;

  // Query only available / partially reserved, non-expired inventory from other businesses
  const dbFilter = {
    seller: { $ne: requirement.buyer },
    status: { $in: ['Available', 'Partially Reserved'] },
    $expr: { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
    $or: [{ expiryDate: { $exists: false } }, { expiryDate: null }, { expiryDate: { $gt: new Date() } }],
  };

  if (maxPrice !== undefined) {
    dbFilter.sellingPrice = { $lte: maxPrice };
  }

  const candidates = await Inventory.find(dbFilter).populate('seller', SELLER_MATCH_FIELDS);

  const scoredMatches = [];
  for (const listing of candidates) {
    // Skip inactive seller accounts
    if (!listing.seller || listing.seller.isActive === false) {
      continue;
    }

    if (
      location &&
      !listing.pickupLocation.toLowerCase().includes(location.trim().toLowerCase())
    ) {
      continue;
    }

    const evaluation = scoreInventoryAgainstRequirement(listing, requirement);

    if (evaluation.matchScore < minScore) {
      continue;
    }

    if (fulfillmentType !== 'all' && evaluation.fulfillmentType !== fulfillmentType) {
      continue;
    }

    const sellerInfo = listing.seller.toObject ? listing.seller.toObject() : listing.seller;
    delete sellerInfo.isActive;

    scoredMatches.push({
      inventory: listing,
      seller: sellerInfo,
      availableQuantity: evaluation.availableForPurchase,
      availableForPurchase: evaluation.availableForPurchase,
      sellingPrice: listing.sellingPrice,
      location: listing.pickupLocation,
      ...evaluation,
    });
  }

  // Sort results
  scoredMatches.sort((a, b) => {
    if (sortBy === 'price_asc') return a.sellingPrice - b.sellingPrice || b.matchScore - a.matchScore;
    if (sortBy === 'price_desc') return b.sellingPrice - a.sellingPrice || b.matchScore - a.matchScore;
    if (sortBy === 'quantity_desc')
      return b.availableForPurchase - a.availableForPurchase || b.matchScore - a.matchScore;
    // Default: highest matchScore, then lowest price
    return b.matchScore - a.matchScore || a.sellingPrice - b.sellingPrice;
  });

  const neededQuantity =
    requirement.remainingQuantity > 0
      ? requirement.remainingQuantity
      : requirement.requiredQuantity;

  const fulfillmentPlan = buildFulfillmentPlan(scoredMatches, neededQuantity);

  const total = scoredMatches.length;
  const skip = (page - 1) * limit;
  const paginatedMatches = scoredMatches.slice(skip, skip + limit);

  return {
    requirement: {
      _id: requirement._id,
      productName: requirement.productName,
      category: requirement.category,
      requiredQuantity: requirement.requiredQuantity,
      fulfilledQuantity: requirement.fulfilledQuantity,
      remainingQuantity: requirement.remainingQuantity,
      unit: requirement.unit,
      targetPrice: requirement.targetPrice,
      preferredLocation: requirement.preferredLocation,
      status: requirement.status,
    },
    weights: MATCHING_WEIGHTS,
    fulfillmentPlan,
    matches: paginatedMatches,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Find open buyer requirements compatible with a seller's inventory listing.
 * Exposes only non-sensitive requirement summary fields to the seller.
 */
async function findMatchesForInventory(inventoryId, sellerId, queryParams = {}) {
  const listing = await Inventory.findById(inventoryId);
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }

  if (listing.seller.toString() !== sellerId.toString()) {
    throw new AppError(
      'You are not authorized to view buyer matches for another seller’s inventory.',
      403
    );
  }

  const unreserved = Math.max(0, listing.availableQuantity - listing.reservedQuantity);
  if (
    !['Available', 'Partially Reserved'].includes(listing.status) ||
    unreserved <= 0 ||
    (listing.expiryDate && new Date(listing.expiryDate) <= new Date())
  ) {
    return {
      inventory: {
        _id: listing._id,
        productName: listing.productName,
        status: listing.status,
        unreservedQuantity: unreserved,
      },
      matches: [],
      pagination: { total: 0, page: 1, limit: queryParams.limit || 10, totalPages: 1 },
    };
  }

  const { minScore = 15, page = 1, limit = 10 } = queryParams;

  const openRequirements = await BuyerRequirement.find({
    buyer: { $ne: sellerId },
    status: { $in: ['Open', 'Partially Fulfilled'] },
    requiredByDate: { $gt: new Date() },
  }).populate('buyer', 'businessName location averageRating totalReviews isActive');

  const matches = [];
  for (const reqDoc of openRequirements) {
    if (!reqDoc.buyer || reqDoc.buyer.isActive === false) {
      continue;
    }

    const evaluation = scoreInventoryAgainstRequirement(listing, reqDoc);
    if (evaluation.matchScore < minScore) {
      continue;
    }

    matches.push({
      requirement: {
        _id: reqDoc._id,
        productName: reqDoc.productName,
        category: reqDoc.category,
        requiredQuantity: reqDoc.requiredQuantity,
        remainingQuantity: reqDoc.remainingQuantity,
        unit: reqDoc.unit,
        targetPrice: reqDoc.targetPrice,
        preferredLocation: reqDoc.preferredLocation,
        requiredByDate: reqDoc.requiredByDate,
        status: reqDoc.status,
      },
      buyer: {
        _id: reqDoc.buyer._id,
        businessName: reqDoc.buyer.businessName,
        location: reqDoc.buyer.location,
        averageRating: reqDoc.buyer.averageRating,
        totalReviews: reqDoc.buyer.totalReviews,
      },
      ...evaluation,
    });
  }

  matches.sort((a, b) => b.matchScore - a.matchScore);

  const total = matches.length;
  const skip = (page - 1) * limit;

  return {
    inventory: {
      _id: listing._id,
      productName: listing.productName,
      category: listing.category,
      availableQuantity: listing.availableQuantity,
      reservedQuantity: listing.reservedQuantity,
      unreservedQuantity: unreserved,
      sellingPrice: listing.sellingPrice,
      status: listing.status,
    },
    weights: MATCHING_WEIGHTS,
    matches: matches.slice(skip, skip + limit),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

module.exports = {
  MATCHING_WEIGHTS,
  CONDITION_RANK,
  scoreInventoryAgainstRequirement,
  buildFulfillmentPlan,
  findMatchesForRequirement,
  findMatchesForInventory,
};

