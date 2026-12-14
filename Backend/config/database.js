const mongoose = require('mongoose');
const config = require('./env');

let connectionPromise;

function logConnectionDiagnostic(event, details = {}) {
  console.log(JSON.stringify({ event, ...details }));
}

function describeUri(uri) {
  try {
    const url = new URL(uri);
    return {
      scheme: url.protocol.replace(':', ''),
      hasCredentials: Boolean(url.username),
      hostCount: url.host.split(',').length,
      hasTlsParam: /[?&](tls|ssl)=true/i.test(url.search),
      hasRetryWrites: /[?&]retryWrites=/i.test(url.search),
      hasSrvscheme: uri.startsWith('mongodb+srv://'),
    };
  } catch {
    return { parseError: true };
  }
}

async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    const uriInfo = describeUri(config.mongodbUri);
    logConnectionDiagnostic('mongo_connect_attempt', uriInfo);

    mongoose.connection.on('connected', () => {
      logConnectionDiagnostic('mongo_connected', {
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        name: mongoose.connection.name,
      });
    });

    mongoose.connection.on('disconnected', () => {
      logConnectionDiagnostic('mongo_disconnected');
    });

    mongoose.connection.on('error', (err) => {
      logConnectionDiagnostic('mongo_error', {
        name: err.name,
        code: err.code || null,
        message: String(err.message).slice(0, 200),
      });
    });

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
      .then(() => {
        logConnectionDiagnostic('mongo_connect_success', {
          host: mongoose.connection.host,
          name: mongoose.connection.name,
        });
        return mongoose.connection;
      })
      .catch((err) => {
        logConnectionDiagnostic('mongo_connect_failed', {
          name: err.name,
          code: err.code || null,
          message: String(err.message).slice(0, 300),
          reason: err.reason ? String(err.reason).slice(0, 300) : null,
        });
        throw err;
      })
      .finally(() => {
        connectionPromise = undefined;
      });
  }

  return connectionPromise;
}

module.exports = { connectToDatabase };
