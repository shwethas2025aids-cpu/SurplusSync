const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
  'INVENTORY_CREATED',
  'INVENTORY_UPDATED',
  'REQUIREMENT_CREATED',
  'REQUIREMENT_UPDATED',
  'REQUEST_SENT',
  'REQUEST_ACCEPTED',
  'REQUEST_REJECTED',
  'COUNTER_OFFER_SUBMITTED',
  'RESERVATION_CONFIRMED',
  'RESERVATION_CANCELLED',
  'RESERVATION_EXPIRED',
  'TRANSACTION_CREATED',
  'TRANSACTION_UPDATED',
  'TRANSACTION_COMPLETED',
  'TRANSACTION_CANCELLED',
  'NEW_MESSAGE',
  'REVIEW_SUBMITTED',
  'REVIEW_MODERATED',
  'INVENTORY_ALERT',
  'ACCOUNT_STATUS_CHANGED',
];

const activitySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    type: {
      type: String,
      enum: ACTIVITY_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    relatedEntity: {
      entityType: {
        type: String,
        enum: ['PurchaseRequest', 'Inventory', 'BuyerRequirement', 'Transaction', 'Message', 'User'],
      },
      entityId: {
        type: mongoose.Schema.Types.ObjectId,
      },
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

activitySchema.index({ user: 1, createdAt: -1 });
activitySchema.index({ createdAt: -1 });

const Activity = mongoose.model('Activity', activitySchema);

module.exports = {
  Activity,
  ACTIVITY_TYPES,
};

