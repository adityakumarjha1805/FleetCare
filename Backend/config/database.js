const mongoose = require('mongoose');
const config = require('./env');

let connectionPromise;

async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(config.mongodbUri, {
        serverSelectionTimeoutMS: 10000,
        // Connection pool tuning for Render: keep a small warm pool so
        // concurrent requests don't each pay connection setup latency.
        maxPoolSize: 10,
        minPoolSize: 2,
        socketTimeoutMS: 45000,
        family: 4, // Prefer IPv4 to avoid IPv6 DNS delays on some networks.
      })
      .finally(() => {
        connectionPromise = undefined;
      });
  }

  return connectionPromise;
}

module.exports = { connectToDatabase };
