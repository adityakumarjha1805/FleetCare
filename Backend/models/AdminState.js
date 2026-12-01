const mongoose = require('mongoose');

const adminStateSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'admin-mutations',
    },
    revision: {
      type: Number,
      default: 0,
    },
  },
  { versionKey: false },
);

module.exports =
  mongoose.models.AdminState || mongoose.model('AdminState', adminStateSchema);
