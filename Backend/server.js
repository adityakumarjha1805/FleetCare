const mongoose = require('mongoose');
const { logDiagnosticConfig } = require('./diagnostics/verifyTimeoutConfig');

async function startServer() {
  const config = require('./config/env');
  const app = require('./app');
  const { connectToDatabase } = require('./config/database');

  await connectToDatabase();

  logDiagnosticConfig();

  return new Promise((resolve, reject) => {
    const server = app.listen(config.port);
    server.once('error', reject);
    server.once('listening', () => {
      console.log(`Telfay API listening on port ${config.port}`);
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error(`Telfay API startup failed: ${error.message}`);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}

module.exports = { startServer };
