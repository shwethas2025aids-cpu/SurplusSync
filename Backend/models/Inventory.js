const mongoose = require('mongoose');

const INVENTORY_CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Refurbished', 'Near Expiry'];
const INVENTORY_STATUSES = [
  'Available',
  'Partially Reserved',
  'Reserved',
  'Sold',
  'Expired',
  'Inactive',
];

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false }
);

const inventorySchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller ID is required'],
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters'],
      maxlength: [150, 'Product name cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [100, 'Category cannot exceed 100 characters'],
    },
    // Total unsold stock on hand (includes reservedQuantity; unreserved = availableQuantity - reservedQuantity)
    availableQuantity: {
      type: Number,
      required: [true, 'Available quantity is required'],
      min: [0, 'Available quantity cannot be negative'],
    },
    reservedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Reserved quantity cannot be negative'],
    },
    unit: {
      type: String,
      required: [true, 'Unit of measurement is required'],
      trim: true,
      maxlength: [30, 'Unit cannot exceed 30 characters'],
    },
    originalPrice: {
      type: Number,
      required: [true, 'Original price is required'],
      min: [0, 'Original price cannot be negative'],
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price per unit is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    condition: {
      type: String,
      required: [true, 'Product condition is required'],
      enum: INVENTORY_CONDITIONS,
    },
    images: {
      type: [imageSchema],
      default: [],
    },
    manufacturingDate: {
      type: Date,
    },
    expiryDate: {
      type: Date,
    },
    pickupLocation: {
      type: String,
      required: [true, 'Pickup location is required'],
      trim: true,
      maxlength: [150, 'Pickup location cannot exceed 150 characters'],
    },
    status: {
      type: String,
      enum: INVENTORY_STATUSES,
      default: 'Available',
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.__v;
        delete ret.id;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

// Unreserved stock currently free for buyers to request or reserve
inventorySchema.virtual('unreservedQuantity').get(function () {
  return Math.max(0, (this.availableQuantity || 0) - (this.reservedQuantity || 0));
});

inventorySchema.index({ seller: 1, status: 1 });
inventorySchema.index({ category: 1, status: 1, pickupLocation: 1 });
inventorySchema.index({ sellingPrice: 1, availableQuantity: 1 });
inventorySchema.index({ expiryDate: 1 });
inventorySchema.index({ productName: 'text', description: 'text', category: 'text' });

/**
 * Determine the correct inventory status based on stock, reservations, and expiry.
 * @param {object} inventory
 * @returns {string}
 */
function computeInventoryStatus(inventory) {
  if (inventory.expiryDate && new Date(inventory.expiryDate) <= new Date()) {
    return 'Expired';
  }

  if (inventory.availableQuantity <= 0) {
    return 'Sold';
  }

  if (inventory.status === 'Inactive' && (inventory.reservedQuantity || 0) === 0) {
    return 'Inactive';
  }

  if ((inventory.reservedQuantity || 0) > 0) {
    if (inventory.reservedQuantity >= inventory.availableQuantity) {
      return 'Reserved';
    }
    return 'Partially Reserved';
  }

  return 'Available';
}

// Enforce stock invariant and synchronize status before saving
inventorySchema.pre('save', function () {
  if (this.availableQuantity < this.reservedQuantity) {
    throw new Error('Available quantity cannot be less than reserved quantity.');
  }
  this.status = computeInventoryStatus(this);
});

const Inventory = mongoose.model('Inventory', inventorySchema);

module.exports = {
  Inventory,
  INVENTORY_CONDITIONS,
  INVENTORY_STATUSES,
  computeInventoryStatus,
};

