const config = require('../Backend/config/env');

// Safe diagnostics - never print actual keys
const diagnostics = {
  geminiApiKeyPresent: typeof config.geminiApiKey === 'string' && config.geminiApiKey.length > 0,
  openRouterApiKeyPresent: typeof config.openRouterApiKey === 'string' && config.openRouterApiKey.length > 0,
  geminiKeyTrimmed: config.geminiApiKey?.length > 0 ? 'trimmed length: ' + config.geminiApiKey.trim().length : 'N/A',
  openRouterKeyTrimmed: config.openRouterApiKey?.length > 0 ? 'trimmed length: ' + config.openRouterApiKey.trim().length : 'N/A',
  geminiKeyLeadingWhitespace: config.geminiApiKey?.startsWith(' ') || config.geminiApiKey?.startsWith('\t') || false,
  geminiKeyTrailingWhitespace: config.geminiApiKey?.endsWith(' ') || config.geminiApiKey?.endsWith('\t') || false,
  openRouterKeyLeadingWhitespace: config.openRouterApiKey?.startsWith(' ') || config.openRouterApiKey?.startsWith('\t') || false,
  openRouterKeyTrailingWhitespace: config.openRouterApiKey?.endsWith(' ') || config.openRouterApiKey?.endsWith('\t') || false,
  geminiKeyHasLiteralQuotes: config.geminiApiKey?.startsWith('"') || config.geminiApiKey?.endsWith('"') || false,
  openRouterKeyHasLiteralQuotes: config.openRouterApiKey?.startsWith('"') || config.openRouterApiKey?.endsWith('"') || false,
  nodeEnv: process.env.NODE_ENV,
  diagnosticAiProvider: config.diagnosticAiProvider,
  geminiModel: config.geminiModel,
  openRouterModel: config.openRouterModel,
  geminiTimeoutMs: config.geminiTimeoutMs,
};

module.exports = diagnostics;