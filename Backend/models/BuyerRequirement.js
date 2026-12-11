const mongoose = require('mongoose');
const { INVENTORY_CONDITIONS } = require('./Inventory');

const REQUIREMENT_STATUSES = ['Open', 'Partially Fulfilled', 'Fulfilled', 'Closed', 'Expired'];

const sellerContributionSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    agreedUnitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    contributedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const buyerRequirementSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer ID is required'],
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters'],
      maxlength: [150, 'Product name cannot exceed 150 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [100, 'Category cannot exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    requiredQuantity: {
      type: Number,
      required: [true, 'Required quantity is required'],
      min: [1, 'Required quantity must be greater than 0'],
    },
    fulfilledQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Fulfilled quantity cannot be negative'],
    },
    remainingQuantity: {
      type: Number,
      min: [0, 'Remaining quantity cannot be negative'],
    },
    unit: {
      type: String,
      required: [true, 'Unit of measurement is required'],
      trim: true,
      maxlength: [30, 'Unit cannot exceed 30 characters'],
    },
    // Maximum acceptable price per unit
    targetPrice: {
      type: Number,
      required: [true, 'Target price per unit is required'],
      min: [0, 'Target price cannot be negative'],
    },
    // Total maximum budget (defaults to targetPrice * requiredQuantity if omitted)
    maximumBudget: {
      type: Number,
      required: [true, 'Maximum budget is required'],
      min: [0, 'Maximum budget cannot be negative'],
    },
    preferredLocation: {
      type: String,
      required: [true, 'Preferred location is required'],
      trim: true,
      maxlength: [150, 'Preferred location cannot exceed 150 characters'],
    },
    maxDistanceKm: {
      type: Number,
      default: 100,
      min: [0, 'Maximum distance cannot be negative'],
    },
    minimumCondition: {
      type: String,
      enum: INVENTORY_CONDITIONS,
      default: 'Fair',
    },
    requiredByDate: {
      type: Date,
      required: [true, 'Required-by date is required'],
    },
    status: {
      type: String,
      enum: REQUIREMENT_STATUSES,
      default: 'Open',
    },
    sellerContributions: {
      type: [sellerContributionSchema],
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

buyerRequirementSchema.index({ buyer: 1, status: 1 });
buyerRequirementSchema.index({ category: 1, status: 1 });
buyerRequirementSchema.index({ requiredByDate: 1 });

// Keep remainingQuantity and status synchronized before saving
buyerRequirementSchema.pre('save', function () {
  const fulfilled = this.fulfilledQuantity || 0;
  this.remainingQuantity = Math.max(0, this.requiredQuantity - fulfilled);

  if (this.status === 'Closed') {
    return;
  }

  if (this.remainingQuantity === 0) {
    this.status = 'Fulfilled';
  } else if (this.requiredByDate && new Date(this.requiredByDate) <= new Date()) {
    this.status = 'Expired';
  } else if (fulfilled > 0) {
    this.status = 'Partially Fulfilled';
  } else {
    this.status = 'Open';
  }
});

const BuyerRequirement = mongoose.model('BuyerRequirement', buyerRequirementSchema);

module.exports = {
  BuyerRequirement,
  REQUIREMENT_STATUSES,
};

