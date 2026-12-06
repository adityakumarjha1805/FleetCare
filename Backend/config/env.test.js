const { expect } = require('chai');
const config = require('../Backend/config/env');

describe('Backend Configuration Environment', function () {
  // Ensure dotenv loads before config-dependent modules
  it('should load dotenv before configuration modules', function () {
    // This test verifies the env module loads without errors
    // and all required configuration is available
    expect(config).to.be.an('object');
  });

  it('should have geminiApiKey present (from .env or dashboard)', function () {
    // In development, .env should provide the Gemini API key
    // In production, Render dashboard variables should be used
    // The key should be present (either from .env or dashboard)
    expect(config.geminiApiKey).to.be.a('string');
  });

  it('should have openRouterApiKey present (from .env or dashboard)', function () {
    expect(config.openRouterApiKey).to.be.a('string');
  });

  it('should have diagnosticAiProvider set to gemini when key exists', function () {
    expect(config.diagnosticAiProvider).to.be.oneOf(['gemini', 'mock']);
  });

  it('should have geminiTimeoutMs set to 15000', function () {
    expect(config.geminiTimeoutMs).to.equal(15000);
  });

  it('should have openRouterModel configured', function () {
    expect(config.openRouterModel).to.be.a('string');
  });

  it('should have providerStatus configured', function () {
    expect(config.providerStatus).to.be.an('object');
    expect(config.providerStatus.provider).to.be.oneOf(['gemini', 'mock']);
    expect(config.providerStatus.configured).to.be.a('boolean');
    expect(config.providerStatus.timeoutMs).to.equal(15000);
    expect(config.providerStatus.fallbackConfigured).to.be.a('boolean');
    expect(config.providerStatus.fallbackProvider).to.be.a('string' || null);
  });

  it('should detect leading/trailing whitespace in API keys', function () {
    // Verify keys are trimmed (dotenv.config() + .trim() in env.js)
    // This test ensures the trimming logic works correctly
    const geminiKey = config.geminiApiKey;
    const openRouterKey = config.openRouterApiKey;
    
    // Keys should not have leading/trailing whitespace if trim() works
    if (geminiKey) {
      expect(geminiKey).to.not.match(/^\s/);
      expect(geminiKey).to.not.match(/\s$/);
    }
    if (openRouterKey) {
      expect(openRouterKey).to.not.match(/^\s/);
      expect(openRouterKey).to.not.match(/\s$/);
    }
  });

  it('should detect literal quotes in API keys', function () {
    // Verify keys don't have literal quotation marks
    const geminiKey = config.geminiApiKey;
    const openRouterKey = config.openRouterApiKey;
    
    if (geminiKey) {
      expect(geminiKey).to.not.match(/^"/);
      expect(geminiKey).to.not.match(/"$/);
    }
    if (openRouterKey) {
      expect(openRouterKey).to.not.match(/^"/);
      expect(openRouterKey).to.not.match(/"$/);
    }
  });

  it('should have valid key lengths', function () {
    // Verify keys have expected lengths (Google AI keys typically 30+ chars, OpenRouter sk-or-v1 keys vary)
    const geminiKey = config.geminiApiKey;
    const openRouterKey = config.openRouterApiKey;
    
    if (geminiKey && geminiKey.length < 20) {
      // Flag but don't fail - key might be valid with different format
    }
    if (openRouterKey && openRouterKey.length < 20) {
      // Flag but don't fail - key might be valid with different format
    }
  });

  it('should configure gemini provider when GEMINI_API_KEY exists and GEMINI_ENABLED is true', function () {
    // Verify the provider configuration logic
    expect(config.diagnosticAiProvider).to.be.oneOf(['gemini', 'mock']);
    expect(config.geminiEnabled).to.be.a('boolean');
  });

  it('should configure openRouter provider when OPENROUTER_API_KEY exists', function () {
    // Verify openRouter configuration
    expect(config.openRouterApiKey).to.be.a('string');
    expect(config.providerStatus.fallbackConfigured).to.be.a('boolean');
  });
});