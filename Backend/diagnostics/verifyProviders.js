const config = require('../config/env');
const { createGeminiProvider } = require('../services/diagnosticAnalysis/providers/geminiProvider');
const { createOpenRouterProvider } = require('../services/diagnosticAnalysis/providers/openRouterProvider');

// Safe diagnostics - never print actual keys
const diagnostics = {
  gemini: {
    keyPresent: typeof config.geminiApiKey === 'string' && config.geminiApiKey.length > 0,
    keyTrimmedLength: config.geminiApiKey?.trim().length || 0,
    keyHasLeadingWhitespace: config.geminiApiKey?.startsWith(' ') || false,
    keyHasTrailingWhitespace: config.geminiApiKey?.endsWith(' ') || false,
    keyHasLiteralQuotes: config.geminiApiKey?.startsWith('"') || config.geminiApiKey?.endsWith('"') || false,
    provider: config.diagnosticAiProvider,
    model: config.geminiModel,
    enabled: config.geminiEnabled,
    timeoutMs: config.geminiTimeoutMs,
  },
  openRouter: {
    keyPresent: typeof config.openRouterApiKey === 'string' && config.openRouterApiKey.length > 0,
    keyTrimmedLength: config.openRouterApiKey?.trim().length || 0,
    keyHasLeadingWhitespace: config.openRouterApiKey?.startsWith(' ') || false,
    keyHasTrailingWhitespace: config.openRouterApiKey?.endsWith(' ') || false,
    keyHasLiteralQuotes: config.openRouterApiKey?.startsWith('"') || config.openRouterApiKey?.endsWith('"') || false,
    model: config.openRouterModel,
  },
  environment: {
    NODE_ENV: process.env.NODE_ENV,
    diagnosticAiProvider: config.diagnosticAiProvider,
  }
};

module.exports = diagnostics;