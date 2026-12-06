const mongoose = require('mongoose');

const adminAuditLogSchema = new mongoose.Schema(
  {
    administrator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      immutable: true,
    },
    recordType: {
      type: String,
      required: true,
      enum: ['Part', 'User'],
      immutable: true,
    },
    recordId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
      immutable: true,
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
      immutable: true,
    },
    humanReadableId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
      immutable: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ recordType: 1, recordId: 1, createdAt: -1 });

module.exports =
  mongoose.models.AdminAuditLog ||
  mongoose.model('AdminAuditLog', adminAuditLogSchema);
