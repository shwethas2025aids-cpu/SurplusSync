const mongoose = require('mongoose');

const TRANSACTION_STATUSES = [
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Dispatched',
  'Delivered',
  'Completed',
  'Cancelled',
];

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
      enum: TRANSACTION_STATUSES,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      required: true,
      enum: ['buyer', 'seller', 'admin', 'system'],
    },
    note: {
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

const pickupDetailsSchema = new mongoose.Schema(
  {
    location: { type: String, trim: true, maxlength: 200, default: '' },
    instructions: { type: String, trim: true, maxlength: 1000, default: '' },
    scheduledDate: { type: Date, default: null },
    referenceCode: { type: String, trim: true, maxlength: 100, default: '' },
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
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
    purchaseRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseRequest',
      required: [true, 'Purchase request ID is required'],
      unique: true, // Database-level guard preventing duplicate transactions per request
    },
    requirement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BuyerRequirement',
      default: null,
    },
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: [true, 'Inventory ID is required'],
    },
    quantity: {
      type: Number,
      required: [true, 'Transaction quantity is required'],
      min: [1, 'Quantity must be greater than 0'],
    },
    agreedUnitPrice: {
      type: Number,
      required: [true, 'Agreed unit price is required'],
      min: [0, 'Agreed unit price cannot be negative'],
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    status: {
      type: String,
      enum: TRANSACTION_STATUSES,
      default: 'Confirmed',
    },
    pickupDetails: {
      type: pickupDetailsSchema,
      default: () => ({}),
    },
    // Idempotency flags so stock deduction/release and requirement crediting never happen twice
    stockSettled: {
      type: Boolean,
      default: false,
    },
    requirementCredited: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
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

transactionSchema.index({ buyer: 1, status: 1, createdAt: -1 });
transactionSchema.index({ seller: 1, status: 1, createdAt: -1 });
transactionSchema.index({ requirement: 1, status: 1 });
transactionSchema.index({ inventory: 1, status: 1 });

const Transaction = mongoose.model('Transaction', transactionSchema);

module.exports = {
  Transaction,
  TRANSACTION_STATUSES,
};

