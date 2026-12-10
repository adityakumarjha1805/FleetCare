const mongoose = require('mongoose');
const { logDiagnosticConfig } = require('./diagnostics/verifyTimeoutConfig');

async function startServer() {
  const config = require('./config/env');
  const app = require('./app');
  const { connectToDatabase } = require('./config/database');

  // Start listening immediately so health checks pass during cold start.
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(config.port);
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => {
      console.log(`Telfay API listening on port ${config.port}`);
      resolve(listeningServer);
    });
  });

  // Connect to MongoDB in the background (non-blocking).
  connectToDatabase()
    .then(() => {
      logDiagnosticConfig();
      console.log('Telfay database connected');
    })
    .catch((error) => {
      console.error(`Telfay database connection failed: ${error.message}`);
    });

  return server;
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error(`Telfay API startup failed: ${error.message}`);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}

module.exports = { startServer };
