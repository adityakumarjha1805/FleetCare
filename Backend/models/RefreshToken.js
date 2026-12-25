const mongoose = require('mongoose');
const crypto = require('crypto');

// Refresh token store for mobile authentication.
// Tokens are stored hashed (SHA-256) with TTL-based automatic cleanup.
// Supports rotation, reuse detection, and per-device session management.
const refreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    deviceId: {
      type: String,
      required: true,
      index: true,
    },
    familyId: {
      type: String,
      required: true,
      index: true,
    },
    revoked: {
      type: Boolean,
      default: false,
      index: true,
    },
    consumed: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Compound index for efficient lookups during rotation and revocation.
refreshTokenSchema.index({ userId: 1, deviceId: 1, revoked: 1 });
refreshTokenSchema.index({ familyId: 1, revoked: 1 });

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

refreshTokenSchema.statics.hashToken = hashToken;

module.exports = mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);
