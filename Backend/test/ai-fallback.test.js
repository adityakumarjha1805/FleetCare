const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'fleetcare-ai-fallback-tests-secret-32';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fleetcare_test';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';

const {
  DiagnosticProviderError,
  createGeminiProvider,
} = require('../services/diagnosticAnalysis/providers/geminiProvider');
const {
  createOpenRouterProvider,
} = require('../services/diagnosticAnalysis/providers/openRouterProvider');
const {
  createDiagnosticAnalysisService,
} = require('../services/diagnosticAnalysisService');

const richDiagnosticContext = {
  code: 'P0301',
  description: 'Cylinder 1 misfire detected',
  source: 'OBD-II',
  severity: 'High',
  status: 'Active',
  odometer: 45200,
  odometerUnit: 'km',
  notes: 'Rough idle on cold start',
  vehicle: {
    vehicleId: 'VH-001',
    vehicleName: 'Sprinter 01',
    registrationNumber: 'KA01MX1234',
    make: 'Mercedes',
    model: 'Sprinter',
    year: 2024,
    vehicleType: 'Van',
  },
  relatedDiagnosticCodes: [{ code: 'P0171', severity: 'Medium', status: 'Active' }],
  maintenanceHistory: [{ workOrderId: 'WO-2026-004', type: 'General servicing', status: 'Completed' }],
};

function validJsonPayload(summary = 'Advisory summary requiring mechanic inspection.') {
  return JSON.stringify({
    summary,
    possibleCauses: ['Ignition coil wear', 'Spark plug fouling'],
    severity: 'High',
    recommendedInspectionSteps: ['Inspect cylinder 1 ignition coil and spark plug.'],
    suggestedMaintenanceActions: ['Schedule ignition inspection.'],
    confidenceLevel: 'Medium',
    safetyWarnings: ['Avoid heavy load until inspected.'],
    limitationsAndDisclaimer: 'Advisory only, not a confirmed mechanical diagnosis.',
  });
}

function createMemoryLogger() {
  const entries = { info: [], warn: [], error: [] };
  return {
    entries,
    info: (msg) => entries.info.push(JSON.parse(msg)),
    warn: (msg) => entries.warn.push(JSON.parse(msg)),
    error: (msg) => entries.error.push(JSON.parse(msg)),
  };
}

test('fast Gemini completion returns Gemini diagnosis without calling OpenRouter', async () => {
  const logger = createMemoryLogger();
  let openRouterCalls = 0;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 2000,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: async () => ({
          text: validJsonPayload('Gemini primary diagnosis'),
        }),
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'google/gemini-3.5-flash',
    logger,
    fetchImpl: async () => {
      openRouterCalls += 1;
      throw new Error('Should not be called');
    },
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'google/gemini-3.5-flash',
    timeoutMs: 2000,
    logger,
  });

  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-fast-1' });
  assert.equal(result.provider, 'gemini');
  assert.equal(result.model, 'gemini-3.5-flash');
  assert.equal(result.summary, 'Gemini primary diagnosis');
  assert.equal(openRouterCalls, 0);
  assert.equal(logger.entries.info.length, 1);
  assert.equal(logger.entries.info[0].provider, 'gemini');
  assert.equal(logger.entries.info[0].model, 'gemini-3.5-flash');
  assert.equal(logger.entries.info[0].fallbackUsed, false);
  assert.equal(logger.entries.info[0].requestId, 'req-fast-1');
});

test('timeout aborts Gemini via AbortSignal and immediately falls back to OpenRouter with identical context', async () => {
  const logger = createMemoryLogger();
  let geminiAborted = false;
  let capturedOpenRouterBody = null;
  let geminiResolvedLate = false;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 500,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: ({ config }) =>
          new Promise((resolve) => {
            config.abortSignal.addEventListener(
              'abort',
              () => {
                geminiAborted = true;
              },
              { once: true },
            );
            // Intentionally resolve slowly after fallback should already have completed.
            const lateTimer = setTimeout(() => {
              geminiResolvedLate = true;
              resolve({ text: validJsonPayload('Late Gemini result') });
            }, 300);
            lateTimer.unref?.();
          }),
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-secret-key',
    model: 'google/gemini-3.5-flash',
    logger,
    fetchImpl: async (url, options) => {
      capturedOpenRouterBody = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: validJsonPayload('OpenRouter fallback diagnosis') } }],
        }),
      };
    },
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'google/gemini-3.5-flash',
    timeoutMs: 40,
    logger,
  });

  const startedAt = Date.now();
  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-timeout-1' });
  const elapsedMs = Date.now() - startedAt;

  assert.equal(geminiAborted, true);
  assert.equal(geminiResolvedLate, false, 'Must not wait for slow Gemini after fallback starts');
  assert.ok(elapsedMs < 250, `Fallback took too long (${elapsedMs}ms)`);
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'google/gemini-3.5-flash');
  assert.equal(result.summary, 'OpenRouter fallback diagnosis');
  assert.equal(result.mechanicReviewRequired, true);
  assert.equal(result.humanApprovalRequired, true);

  // Exact same diagnosis context passed to OpenRouter
  const sentPrompt = capturedOpenRouterBody.messages[0].content;
  assert.match(sentPrompt, /"vehicleId":"VH-001"/);
  assert.match(sentPrompt, /"workOrderId":"WO-2026-004"/);
  assert.match(sentPrompt, /"code":"P0171"/);

  assert.equal(logger.entries.warn.length, 2);
  assert.equal(logger.entries.warn[0].event, 'gemini_timeout_detected');
  assert.equal(logger.entries.warn[1].event, 'openrouter_fallback_started');
  assert.equal(logger.entries.warn[1].fallbackProvider, 'openrouter');
  assert.equal(logger.entries.warn[1].reason, 'timeout');
  assert.equal(logger.entries.info[1].event, 'openrouter_fallback_succeeded');
  assert.equal(logger.entries.info[1].provider, 'openrouter');
  assert.equal(logger.entries.info[1].fallbackUsed, true);
});

test('immediate Gemini quota/rate-limit failure before timeout triggers OpenRouter immediately', async () => {
  const logger = createMemoryLogger();
  let openRouterCalls = 0;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 5000,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: async () => {
          const err = new Error('Quota exceeded');
          err.status = 429;
          throw err;
        },
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'google/gemini-3.5-flash',
    logger,
    fetchImpl: async () => {
      openRouterCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: validJsonPayload('OpenRouter after 429') } }],
        }),
      };
    },
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'google/gemini-3.5-flash',
    timeoutMs: 5000,
    logger,
  });

  const startedAt = Date.now();
  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-429' });
  assert.ok(Date.now() - startedAt < 500);
  assert.equal(openRouterCalls, 1);
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.summary, 'OpenRouter after 429');
  assert.equal(logger.entries.warn[0].reason, 'error');
  assert.equal(logger.entries.warn[0].primaryErrorCode, 'AI_RATE_LIMITED');
});

test('when both Gemini and OpenRouter fail, throws safe error and never fabricates a diagnosis', async () => {
  const logger = createMemoryLogger();

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 500,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: async () => {
          const err = new Error('Gemini unavailable');
          err.status = 503;
          throw err;
        },
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-secret-999',
    model: 'google/gemini-3.5-flash',
    logger,
    fetchImpl: async () => ({
      ok: false,
      status: 502,
      json: async () => ({ error: { message: 'Upstream failure with key or-secret-999' } }),
    }),
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'google/gemini-3.5-flash',
    timeoutMs: 500,
    logger,
  });

  await assert.rejects(
    service.analyze(richDiagnosticContext, { requestId: 'req-both-fail' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 503 &&
      error.code === 'AI_ALL_PROVIDERS_FAILED',
  );

  const failureLog = logger.entries.error.find(
    (entry) => entry.event === 'openrouter_fallback_failed',
  );
  assert.ok(failureLog);
  assert.equal(failureLog.primaryProvider, 'gemini');
  assert.equal(failureLog.fallbackProvider, 'openrouter');
  assert.equal(JSON.stringify(logger.entries).includes('or-secret-999'), false);
});

test('race condition guard prevents duplicate OpenRouter calls when Gemini rejects after timeout', async () => {
  const logger = createMemoryLogger();
  let openRouterCalls = 0;

  const primaryProvider = {
    analyze: (_, { signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          // Reject synchronously/asynchronously after abort
          setTimeout(() => reject(new Error('Aborted late')), 10);
        });
      }),
  };

  const fallbackProvider = {
    analyze: async () => {
      openRouterCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 40));
      return {
        provider: 'openrouter',
        model: 'google/gemini-3.5-flash',
        summary: 'Single fallback response',
      };
    },
  };

  const service = createDiagnosticAnalysisService(primaryProvider, {
    fallbackProvider,
    timeoutMs: 20,
    logger,
  });

  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-race' });
  await new Promise((resolve) => setTimeout(resolve, 30));

  assert.equal(openRouterCalls, 1);
  assert.equal(result.summary, 'Single fallback response');
});

test('env config defaults GEMINI_TIMEOUT_MS to 5000 and OPENROUTER_MODEL to google/gemini-3.5-flash', () => {
  const result = spawnSync(
    process.execPath,
    [
      '-e',
      "const c = require('./config/env'); console.log(JSON.stringify({ timeout: c.geminiTimeoutMs, model: c.openRouterModel, hasKey: Boolean(c.openRouterApiKey) }))",
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare_test',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        JWT_SECRET: 'test-config-secret-at-least-32-bytes-long',
        GEMINI_TIMEOUT_MS: '',
        OPENROUTER_MODEL: '',
        OPENROUTER_API_KEY: '',
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
  assert.equal(parsed.timeout, 5000);
  assert.equal(parsed.model, 'google/gemini-3.5-flash');
  assert.equal(parsed.hasKey, false);
});

test('Gemini AbortError is recognized as an eligible fallback condition and invokes OpenRouter', async () => {
  const logger = createMemoryLogger();
  let openRouterCalls = 0;

  const primaryProvider = {
    analyze: async () => {
      const abortError = new Error('This operation was aborted');
      abortError.name = 'AbortError';
      throw abortError;
    },
  };

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'google/gemini-3.5-flash',
    logger,
    fetchImpl: async () => {
      openRouterCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: validJsonPayload('Recovered after AbortError') } }],
        }),
      };
    },
  });

  const service = createDiagnosticAnalysisService(primaryProvider, {
    fallbackProvider: openRouter,
    timeoutMs: 5000,
    logger,
  });

  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-abort' });
  assert.equal(openRouterCalls, 1);
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.summary, 'Recovered after AbortError');
  assert.equal(logger.entries.warn[0].event, 'gemini_timeout_detected');
  assert.equal(logger.entries.warn[1].event, 'openrouter_fallback_started');
  assert.equal(logger.entries.warn[1].fallbackProvider, 'openrouter');
  assert.equal(logger.entries.info[1].event, 'openrouter_fallback_succeeded');
});

test('OpenRouter request does not include response_format for free model compatibility', async () => {
  const logger = createMemoryLogger();
  let capturedBody = null;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 50,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: async () => {
          const err = new Error('Gemini timeout');
          err.code = 'AI_PROVIDER_TIMEOUT';
          throw err;
        },
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async (url, options) => {
      capturedBody = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: validJsonPayload('OpenRouter free model') } }],
        }),
      };
    },
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 50,
    logger,
  });

  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-no-format' });
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(capturedBody.response_format, undefined, 'response_format must not be set for free model');
  assert.equal(capturedBody.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.ok(capturedBody.messages[0].content.includes('JSON Schema'), 'Prompt must request JSON via schema');
});

test('env config uses nvidia/nemotron-3.5-lightning:free when OPENROUTER_MODEL is set', () => {
  const result = spawnSync(
    process.execPath,
    [
      '-e',
      "const c = require('./config/env'); console.log(JSON.stringify({ model: c.openRouterModel, hasKey: Boolean(c.openRouterApiKey) }))",
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare_test',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        JWT_SECRET: 'test-config-secret-at-least-32-bytes-long',
        OPENROUTER_MODEL: 'nvidia/nemotron-3.5-lightning:free',
        OPENROUTER_API_KEY: '',
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
  assert.equal(parsed.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(parsed.hasKey, false);
});

test('OpenRouter provider independently returns valid diagnosis', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async (url) => {
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          id: 'chatcmpl-123',
          model: 'nvidia/nemotron-3.5-lightning:free',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: validJsonPayload('Nemotron diagnosis'),
              },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        }),
      };
    },
  });

  const result = await openRouter.analyze(richDiagnosticContext, {
    requestId: 'req-openrouter-direct',
  });
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(result.summary, 'Nemotron diagnosis');
  assert.equal(result.supported, true);
  assert.equal(result.mechanicReviewRequired, true);
  assert.equal(result.humanApprovalRequired, true);
  const infoLog = logger.entries.info.find((e) => e.event === 'openrouter_http_response');
  assert.ok(infoLog);
  assert.equal(infoLog.status, 200);
  assert.equal(infoLog.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(infoLog.finishReason, 'stop');
  assert.equal(infoLog.hasChoices, true);
  assert.equal(infoLog.hasContent, true);
});

test('OpenRouter returns JSON inside Markdown code fences and parses it', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        choices: [
          {
            message: {
              content: '```json\n' + validJsonPayload('Nemotron fenced JSON') + '\n```',
            },
            finish_reason: 'stop',
          },
        ],
      }),
    }),
  });

  const result = await openRouter.analyze(richDiagnosticContext, {
    requestId: 'req-fenced',
  });
  assert.equal(result.summary, 'Nemotron fenced JSON');
  assert.equal(result.provider, 'openrouter');
});

test('OpenRouter empty content throws AI_EMPTY_RESPONSE without fabricating', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        choices: [{ message: { content: null }, finish_reason: 'stop' }],
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-empty' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_EMPTY_RESPONSE',
  );
  const errorLog = logger.entries.error.find((e) => e.event === 'openrouter_diagnostic_provider_error');
  assert.ok(errorLog);
  assert.equal(JSON.stringify(logger.entries).includes('or-key'), false);
});

test('OpenRouter invalid JSON throws AI_INVALID_RESPONSE without fabricating', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        choices: [{ message: { content: 'not valid json at all' }, finish_reason: 'stop' }],
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-bad-json' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_INVALID_RESPONSE',
  );
});

test('Gemini timeout followed by OpenRouter success end-to-end', async () => {
  const logger = createMemoryLogger();
  let geminiAborted = false;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 50,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: ({ config }) =>
          new Promise((resolve) => {
            config.abortSignal.addEventListener('abort', () => { geminiAborted = true; }, { once: true });
            setTimeout(() => resolve({ text: validJsonPayload('Late Gemini') }), 500);
          }),
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        choices: [
          {
            message: { content: validJsonPayload('Nemotron fallback') },
            finish_reason: 'stop',
          },
        ],
      }),
    }),
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 40,
    logger,
  });

  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-e2e-timeout' });
  assert.equal(geminiAborted, true);
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(result.summary, 'Nemotron fallback');
  assert.equal(result.mechanicReviewRequired, true);

  const warnEvents = logger.entries.warn.map((e) => e.event);
  assert.ok(warnEvents.includes('gemini_timeout_detected'));
  assert.ok(warnEvents.includes('openrouter_fallback_started'));
  const infoEvents = logger.entries.info.map((e) => e.event);
  assert.ok(infoEvents.includes('openrouter_fallback_succeeded'));
});

test('OpenRouter content_filter refusal throws safe error without fabricating', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        choices: [{ message: { content: null, refusal: 'I cannot answer that' }, finish_reason: 'content_filter' }],
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-refusal' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_INVALID_RESPONSE',
  );
});

test('OpenRouter HTTP 200 with missing choices field throws AI_INVALID_RESPONSE', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        id: 'chatcmpl-123',
        model: 'nvidia/nemotron-3.5-lightning:free',
        object: 'chat.completion',
        created: 1234567890,
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-missing-choices' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_INVALID_RESPONSE',
  );
  const errorLog = logger.entries.error.find((e) => e.event === 'openrouter_diagnostic_provider_error');
  assert.ok(errorLog);
  const infoLog = logger.entries.info.find((e) => e.event === 'openrouter_http_response');
  assert.ok(infoLog);
  assert.ok(infoLog.topLevelKeys.includes('id'));
  assert.ok(!infoLog.topLevelKeys.includes('choices'));
  assert.equal(JSON.stringify(logger.entries).includes('or-key'), false);
});

test('OpenRouter HTTP 200 with empty choices array throws AI_EMPTY_RESPONSE', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        id: 'chatcmpl-123',
        model: 'nvidia/nemotron-3.5-lightning:free',
        object: 'chat.completion',
        choices: [],
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-empty-choices' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_EMPTY_RESPONSE',
  );
});

test('OpenRouter provider-level error with HTTP 200 throws safe provider error', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        error: {
          message: 'Model nvidia/nemotron-3.5-lightning:free not found',
          type: 'not_found',
          code: 'model_not_found',
          status_code: 404,
        },
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-provider-error' }),
    (error) => error instanceof DiagnosticProviderError,
  );
  const errorLog = logger.entries.error.find((e) => e.event === 'openrouter_diagnostic_provider_error');
  assert.ok(errorLog);
  const infoLog = logger.entries.info.find((e) => e.event === 'openrouter_http_response');
  assert.ok(infoLog);
  assert.ok(infoLog.openRouterError);
  assert.equal(infoLog.openRouterError.code, 'model_not_found');
  assert.equal(JSON.stringify(logger.entries).includes('or-key'), false);
});

test('Integration: Gemini timeout triggers OpenRouter fallback with valid diagnosis', async () => {
  const logger = createMemoryLogger();
  let geminiAborted = false;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 50,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: ({ config }) =>
          new Promise((resolve) => {
            config.abortSignal.addEventListener('abort', () => { geminiAborted = true; }, { once: true });
            setTimeout(() => resolve({ text: validJsonPayload('Late Gemini') }), 500);
          }),
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'nvidia/nemotron-3.5-lightning:free');
      assert.equal(body.stream, false);
      assert.equal(body.messages[0].content.includes('JSON Schema'), true);
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({
          id: 'chatcmpl-integration',
          object: 'chat.completion',
          created: 1796571842,
          model: 'nvidia/nemotron-3.5-lightning:free',
          provider: 'Nvidia',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: validJsonPayload('Nemotron integrated diagnosis') },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 60 },
        }),
      };
    },
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 40,
    logger,
  });

  const startedAt = Date.now();
  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-integration-timeout' });
  const elapsedMs = Date.now() - startedAt;

  assert.equal(geminiAborted, true, 'Gemini must be aborted');
  assert.ok(elapsedMs < 250, `Fallback took too long (${elapsedMs}ms)`);
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(result.summary, 'Nemotron integrated diagnosis');
  assert.equal(result.supported, true);
  assert.equal(result.mechanicReviewRequired, true);
  assert.equal(result.humanApprovalRequired, true);

  const warnEvents = logger.entries.warn.map((e) => e.event);
  assert.ok(warnEvents.includes('gemini_timeout_detected'));
  assert.ok(warnEvents.includes('openrouter_fallback_started'));
  const infoEvents = logger.entries.info.map((e) => e.event);
  assert.ok(infoEvents.includes('openrouter_fallback_succeeded'));
  const httpLog = logger.entries.info.find((e) => e.event === 'openrouter_http_response');
  assert.ok(httpLog);
  assert.equal(httpLog.status, 200);
  assert.equal(httpLog.isResponseBodyEmpty, false);
  assert.ok(httpLog.bodyByteLength > 0);
  assert.equal(httpLog.returnedModel, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(httpLog.choiceCount, 1);
  assert.equal(httpLog.finishReason, 'stop');
  assert.equal(httpLog.hasContent, true);
  assert.equal(JSON.stringify(logger.entries).includes('or-key'), false);
});

test('Integration: Both providers failing returns AI_ALL_PROVIDERS_FAILED safely', async () => {
  const logger = createMemoryLogger();

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 500,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: async () => {
          const err = new Error('Gemini unavailable');
          err.status = 503;
          throw err;
        },
      },
    }),
  });

  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: false,
      status: 502,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({
        error: { message: 'Upstream failure', type: 'upstream', code: 'upstream_error', status_code: 502 },
      }),
    }),
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 500,
    logger,
  });

  await assert.rejects(
    service.analyze(richDiagnosticContext, { requestId: 'req-integration-both-fail' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 503 &&
      error.code === 'AI_ALL_PROVIDERS_FAILED',
  );

  const failureLog = logger.entries.error.find((e) => e.event === 'openrouter_fallback_failed');
  assert.ok(failureLog);
  assert.equal(failureLog.fallbackProvider, 'openrouter');
  assert.equal(failureLog.fallbackErrorCode, 'AI_PROVIDER_ERROR');
  assert.equal(JSON.stringify(logger.entries).includes('or-key'), false);
});

test('env config throws when DIAGNOSTIC_AI_PROVIDER=gemini but GEMINI_API_KEY is missing', () => {
  const result = spawnSync(
    process.execPath,
    [
      '-e',
      "try { require('./config/env'); console.log('LOADED_OK'); } catch (e) { console.log('THREW:' + e.message); process.exit(1); }",
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare_test',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        JWT_SECRET: 'test-config-secret-at-least-32-bytes-long',
        DIAGNOSTIC_AI_PROVIDER: 'gemini',
        GEMINI_API_KEY: '',
        OPENROUTER_API_KEY: '',
      },
    },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /GEMINI_API_KEY is required/);
});

test('env config loads successfully with GEMINI_API_KEY and DIAGNOSTIC_AI_PROVIDER=gemini', () => {
  const result = spawnSync(
    process.execPath,
    [
      '-e',
      "const c = require('./config/env'); console.log(JSON.stringify({ provider: c.diagnosticAiProvider, hasGeminiKey: Boolean(c.geminiApiKey), hasOpenRouterKey: Boolean(c.openRouterApiKey), model: c.geminiModel, timeout: c.geminiTimeoutMs }))",
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare_test',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        JWT_SECRET: 'test-config-secret-at-least-32-bytes-long',
        DIAGNOSTIC_AI_PROVIDER: 'gemini',
        GEMINI_API_KEY: 'test-gemini-key-12345',
        OPENROUTER_API_KEY: 'sk-or-test-openrouter-key',
        OPENROUTER_MODEL: 'nvidia/nemotron-3.5-lightning:free',
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
  assert.equal(parsed.provider, 'gemini');
  assert.equal(parsed.hasGeminiKey, true);
  assert.equal(parsed.hasOpenRouterKey, true);
  assert.equal(parsed.model, 'gemini-3.5-flash');
  assert.equal(parsed.timeout, 5000);
});

test('env config defaults to mock provider when no AI keys are configured', () => {
  const result = spawnSync(
    process.execPath,
    [
      '-e',
      "const c = require('./config/env'); console.log(JSON.stringify({ provider: c.diagnosticAiProvider, hasGeminiKey: Boolean(c.geminiApiKey), hasOpenRouterKey: Boolean(c.openRouterApiKey) }))",
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare_test',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        JWT_SECRET: 'test-config-secret-at-least-32-bytes-long',
        DIAGNOSTIC_AI_PROVIDER: '',
        GEMINI_API_KEY: '',
        OPENROUTER_API_KEY: '',
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
  assert.equal(parsed.provider, 'mock');
  assert.equal(parsed.hasGeminiKey, false);
  assert.equal(parsed.hasOpenRouterKey, false);
});

test('env config reads OPENROUTER_MODEL from environment', () => {
  const result = spawnSync(
    process.execPath,
    [
      '-e',
      "const c = require('./config/env'); console.log(JSON.stringify({ model: c.openRouterModel, hasKey: Boolean(c.openRouterApiKey) }))",
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare_test',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        JWT_SECRET: 'test-config-secret-at-least-32-bytes-long',
        OPENROUTER_MODEL: 'nvidia/nemotron-3.5-lightning:free',
        OPENROUTER_API_KEY: '',
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
  assert.equal(parsed.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(parsed.hasKey, false);
});

test('.env.example does not contain real API keys', () => {
  const fs = require('node:fs');
  const envExamplePath = path.resolve(__dirname, '..', '.env.example');
  const content = fs.readFileSync(envExamplePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const geminiLine = lines.find((l) => l.startsWith('GEMINI_API_KEY='));
  const openRouterLine = lines.find((l) => l.startsWith('OPENROUTER_API_KEY='));
  const geminiValue = geminiLine ? geminiLine.split('=').slice(1).join('=').trim() : '';
  const openRouterValue = openRouterLine ? openRouterLine.split('=').slice(1).join('=').trim() : '';
  assert.equal(geminiValue.length, 0, 'GEMINI_API_KEY must be empty in .env.example');
  assert.equal(openRouterValue.length, 0, 'OPENROUTER_API_KEY must be empty in .env.example');
  assert.ok(content.includes('OPENROUTER_MODEL=nvidia/nemotron-3.5-lightning:free'), '.env.example must specify the free OpenRouter model');
});

test('OpenRouter HTTP 200 with valid JSON completion returns diagnosis', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({
        id: 'chatcmpl-test',
        model: 'nvidia/nemotron-3.5-lightning:free',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: validJsonPayload('Valid completion') },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 50, completion_tokens: 25 },
      }),
    }),
  });

  const result = await openRouter.analyze(richDiagnosticContext, { requestId: 'req-valid-completion' });
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.equal(result.summary, 'Valid completion');
});

test('OpenRouter HTTP 200 with empty body throws AI_EMPTY_RESPONSE', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => '',
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-empty-body' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_EMPTY_RESPONSE',
  );
});

test('OpenRouter HTTP 200 with malformed JSON throws AI_INVALID_RESPONSE', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => 'not valid json',
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-malformed-json' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_INVALID_RESPONSE',
  );
});

test('OpenRouter HTTP 401 authentication failure throws AI_PROVIDER_AUTH_ERROR', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { message: 'Invalid API key', type: 'authentication_error', code: 'invalid_api_key' } }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-401' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 401 &&
      error.code === 'AI_PROVIDER_AUTH_ERROR',
  );
});

test('OpenRouter HTTP 429 rate limit throws AI_RATE_LIMITED', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: false,
      status: 429,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { message: 'Rate limit exceeded', type: 'rate_limit_error', code: 'rate_limit' } }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-429' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 429 &&
      error.code === 'AI_RATE_LIMITED',
  );
});

test('OpenRouter HTTP 5xx provider failure throws AI_PROVIDER_ERROR', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: false,
      status: 503,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { message: 'Service unavailable', type: 'server_error', code: 'server_error' } }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-5xx' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 503 &&
      error.code === 'AI_PROVIDER_ERROR',
  );
});

test('OpenRouter valid response with empty content throws AI_EMPTY_RESPONSE', async () => {
  const logger = createMemoryLogger();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    logger,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({
        choices: [{ message: { content: '' }, finish_reason: 'stop' }],
      }),
    }),
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-empty-content' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 502 &&
      error.code === 'AI_EMPTY_RESPONSE',
  );
});

test('OpenRouter timeout triggers AI_PROVIDER_TIMEOUT', async () => {
  const logger = createMemoryLogger();
  let abortCalled = false;
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 50,
    logger,
    fetchImpl: async (_, options) => {
      options.signal.addEventListener('abort', () => { abortCalled = true; }, { once: true });
      await new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        setTimeout(resolve, 200);
      });
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => '{}' };
    },
  });

  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-openrouter-timeout' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 504 &&
      error.code === 'AI_PROVIDER_TIMEOUT',
  );
  assert.equal(abortCalled, true);
});

test('OpenRouter abort signal from external source triggers AI_PROVIDER_TIMEOUT', async () => {
  const logger = createMemoryLogger();
  const externalController = new AbortController();
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 30000,
    logger,
    fetchImpl: async (_, options) => {
      await new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        setTimeout(resolve, 200);
      });
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => JSON.stringify({ choices: [{ message: { content: validJsonPayload('test') }, finish_reason: 'stop' }] }) };
    },
  });

  externalController.abort();
  await assert.rejects(
    openRouter.analyze(richDiagnosticContext, { requestId: 'req-external-abort', signal: externalController.signal }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 504 &&
      error.code === 'AI_PROVIDER_TIMEOUT',
  );
});

test('OpenRouter fallback does not receive the Gemini abort signal from context', async () => {
  const logger = createMemoryLogger();
  let capturedFallbackContext = null;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 50,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: ({ config }) =>
          new Promise((resolve, reject) => {
            config.abortSignal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
            setTimeout(() => resolve({ text: validJsonPayload('Late Gemini') }), 200);
          }),
      },
    }),
  });

  const fallbackProvider = {
    analyze: async (_diagnostic, context) => {
      capturedFallbackContext = context;
      return {
        provider: 'openrouter',
        model: 'nvidia/nemotron-3.5-lightning:free',
        summary: 'OpenRouter fallback',
        supported: true,
        title: 'OpenRouter advisory analysis',
        explanation: 'OpenRouter fallback',
        possibleCauses: [],
        severity: 'High',
        recommendedInspectionSteps: [],
        recommendedChecks: [],
        suggestedMaintenanceActions: [],
        confidenceLevel: 'Low',
        safetyWarnings: [],
        limitationsAndDisclaimer: 'Advisory only.',
        recordedSeverity: 'High',
        severityAssessment: 'test',
        uncertainty: '',
        mechanicReviewRequired: true,
        humanApprovalRequired: true,
      };
    },
  };

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 40,
    logger,
  });

  const abortSignal = new AbortController().signal;
  const result = await service.analyze(richDiagnosticContext, { requestId: 'req-signal-isolation', signal: abortSignal });

  assert.equal(result.provider, 'openrouter');
  assert.equal(result.summary, 'OpenRouter fallback');
  // The OpenRouter fallback provider must NOT receive the Gemini abort signal via context.
  assert.equal(capturedFallbackContext.signal, undefined, 'signal must be stripped from fallback context');
  assert.equal(capturedFallbackContext.requestId, 'req-signal-isolation');
});

test('Gemini timeout and OpenRouter timeout are independent', async () => {
  const logger = createMemoryLogger();
  let geminiAborted = false;

  const gemini = createGeminiProvider({
    apiKey: 'gem-key',
    model: 'gemini-3.5-flash',
    timeoutMs: 50,
    maxRetries: 0,
    logger,
    clientFactory: () => ({
      models: {
        generateContent: ({ config }) =>
          new Promise((resolve, reject) => {
            config.abortSignal.addEventListener('abort', () => { geminiAborted = true; reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
            setTimeout(() => resolve({ text: validJsonPayload('Late Gemini') }), 200);
          }),
      },
    }),
  });

  let openRouterAborted = false;
  const openRouter = createOpenRouterProvider({
    apiKey: 'or-key',
    model: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 50,
    logger,
    fetchImpl: async (_, options) => {
      options.signal.addEventListener('abort', () => { openRouterAborted = true; }, { once: true });
      await new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        setTimeout(resolve, 200);
      });
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => JSON.stringify({ choices: [{ message: { content: validJsonPayload('Nemotron') }, finish_reason: 'stop' }] }) };
    },
  });

  const service = createDiagnosticAnalysisService(gemini, {
    fallbackProvider: openRouter,
    primaryModel: 'gemini-3.5-flash',
    fallbackModel: 'nvidia/nemotron-3.5-lightning:free',
    timeoutMs: 40,
    logger,
  });

  await assert.rejects(
    service.analyze(richDiagnosticContext, { requestId: 'req-both-timeout' }),
    (error) =>
      error instanceof DiagnosticProviderError &&
      error.statusCode === 503 &&
      error.code === 'AI_ALL_PROVIDERS_FAILED',
  );
  assert.equal(geminiAborted, true);
  assert.equal(openRouterAborted, true);
});
