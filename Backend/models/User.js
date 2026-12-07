const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const bcryptRounds = 12;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: [
        'admin',
        'user',
        // Retained only so pre-migration documents can be read and migrated.
        'organization_admin',
        'fleet_manager',
        'maintenance_staff',
      ],
      default: 'user',
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
    },
    onboardingCompleted: {
      type: Boolean,
      default() {
        return this.isNew ? false : true;
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, bcryptRounds);
  }
});

// Index frequently queried fields
userSchema.index({ role: 1, accountStatus: 1 });
userSchema.index({ accountStatus: 1 });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
