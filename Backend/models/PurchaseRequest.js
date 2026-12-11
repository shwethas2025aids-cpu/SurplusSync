const mongoose = require('mongoose');

const REQUEST_STATUSES = [
  'Pending',
  'Accepted',
  'Rejected',
  'Counter Offered',
  'Buyer Confirmed',
  'Cancelled',
  'Expired',
  'Completed',
];

const ACTIVE_REQUEST_STATUSES = [
  'Pending',
  'Counter Offered',
  'Accepted',
  'Buyer Confirmed',
];

const negotiationEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        'Created',
        'Accepted',
        'Rejected',
        'Counter Offered',
        'Counter Offer Accepted',
        'Counter Offer Rejected',
        'Buyer Confirmed',
        'Cancelled',
        'Expired',
        'Completed',
      ],
    },
    status: {
      type: String,
      required: true,
      enum: REQUEST_STATUSES,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      required: true,
      enum: ['buyer', 'seller', 'system'],
    },
    quantity: {
      type: Number,
      min: 0,
    },
    pricePerUnit: {
      type: Number,
      min: 0,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const purchaseRequestSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer ID is required'],
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller ID is required'],
    },
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: [true, 'Inventory ID is required'],
    },
    requirement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BuyerRequirement',
      default: null,
    },
    requestedQuantity: {
      type: Number,
      required: [true, 'Requested quantity is required'],
      min: [1, 'Requested quantity must be greater than 0'],
    },
    proposedPrice: {
      type: Number,
      required: [true, 'Proposed unit price is required'],
      min: [0, 'Proposed price cannot be negative'],
    },
    counterOfferPrice: {
      type: Number,
      min: [0, 'Counteroffer price cannot be negative'],
      default: null,
    },
    counterOfferQuantity: {
      type: Number,
      min: [1, 'Counteroffer quantity must be greater than 0'],
      default: null,
    },
    agreedUnitPrice: {
      type: Number,
      min: [0, 'Agreed unit price cannot be negative'],
      default: null,
    },
    agreedQuantity: {
      type: Number,
      min: [0, 'Agreed quantity cannot be negative'],
      default: null,
    },
    totalProposedAmount: {
      type: Number,
      required: true,
      min: [0, 'Total proposed amount cannot be negative'],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [1000, 'Message cannot exceed 1000 characters'],
      default: '',
    },
    sellerResponse: {
      type: String,
      trim: true,
      maxlength: [1000, 'Seller response cannot exceed 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: 'Pending',
    },
    reservedStockQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    reservationExpiresAt: {
      type: Date,
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    expiredAt: {
      type: Date,
      default: null,
    },
    negotiationHistory: {
      type: [negotiationEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

purchaseRequestSchema.index({ buyer: 1, status: 1, createdAt: -1 });
purchaseRequestSchema.index({ seller: 1, status: 1, createdAt: -1 });
purchaseRequestSchema.index({ requirement: 1, status: 1 });
purchaseRequestSchema.index({ inventory: 1, status: 1 });
purchaseRequestSchema.index({ status: 1, reservationExpiresAt: 1 });

// Prevent duplicate active requests for the same buyer, inventory, and requirement
purchaseRequestSchema.index(
  { buyer: 1, inventory: 1, requirement: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_REQUEST_STATUSES },
    },
  }
);

const PurchaseRequest = mongoose.model('PurchaseRequest', purchaseRequestSchema);

module.exports = {
  PurchaseRequest,
  REQUEST_STATUSES,
  ACTIVE_REQUEST_STATUSES,
};

