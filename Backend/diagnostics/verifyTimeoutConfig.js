const config = require('../config/env');

function logDiagnosticConfig(logger = console) {
  const effectiveTimeoutMs = config.geminiTimeoutMs;

  if (typeof logger?.info === 'function') {
    logger.info(JSON.stringify({
      event: 'diagnostic_config_loaded',
      geminiTimeoutMs: config.geminiTimeoutMs,
      effectiveTimeoutMs,
      diagnosticAiProvider: config.diagnosticAiProvider,
      geminiModel: config.geminiModel,
      openRouterModel: config.openRouterModel,
      fallbackConfigured: Boolean(config.openRouterApiKey),
      geminiEnabled: config.geminiEnabled,
      geminiApiKeyPresent: Boolean(config.geminiApiKey),
      openRouterApiKeyPresent: Boolean(config.openRouterApiKey),
      configMatchesEffective: config.geminiTimeoutMs === effectiveTimeoutMs,
    }));
  }

  return {
    effectiveTimeoutMs,
    configTimeoutMs: config.geminiTimeoutMs,
    matches: config.geminiTimeoutMs === effectiveTimeoutMs,
  };
}

module.exports = { logDiagnosticConfig };