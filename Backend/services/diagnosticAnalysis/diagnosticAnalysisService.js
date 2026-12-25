const mockProvider = require('./diagnosticAnalysis/providers/mockProvider');
const config = require('../config/env');
const { createGeminiProvider } = require('./diagnosticAnalysis/providers/geminiProvider');
const { createOpenRouterProvider } = require('./diagnosticAnalysis/providers/openRouterProvider');
const { DiagnosticProviderError } = require('./diagnosticAnalysis/shared');

function logInfo(logger, payload) {
  if (typeof logger?.info === 'function') {
    logger.info(JSON.stringify(payload));
  } else if (typeof logger?.log === 'function') {
    logger.log(JSON.stringify(payload));
  }
}

function logWarn(logger, payload) {
  if (typeof logger?.warn === 'function') {
    logger.warn(JSON.stringify(payload));
  } else {
    logInfo(logger, payload);
  }
}

function logError(logger, payload) {
  if (typeof logger?.error === 'function') {
    logger.error(JSON.stringify(payload));
  }
}

function createFallbackOrchestrator({
  primaryProvider,
  fallbackProvider = null,
  primaryModel = config.geminiModel,
  fallbackModel = config.openRouterModel,
  timeoutMs = 15000,
  logger = console,
}) {
  return Object.freeze({
    async analyze(diagnostic, context = {}) {
      const requestId = context.requestId || 'unknown';
      const startedAt = Date.now();
      const geminiAbortController = new AbortController();

      let settled = false;
      let fallbackStarted = false;
      let timer;
      let primaryError = null;
      let primaryTimedOut = false;

      return new Promise((resolve, reject) => {
        async function runFallback(reason, error) {
          if (settled || fallbackStarted) return;
          fallbackStarted = true;
          clearTimeout(timer);
          primaryError = error || primaryError;

          if (geminiAbortController.signal.aborted && reason !== 'timeout') {
            geminiAbortController.abort(new Error(`Gemini fallback triggered: ${reason}`));
          }

          if (reason === 'timeout') {
            logWarn(logger, {
              event: 'gemini_timeout_detected',
              primaryProvider: 'gemini',
              primaryModel,
              fallbackProvider: fallbackProvider ? 'openrouter' : null,
              timeoutMs,
              primaryErrorCode: primaryError?.code || 'AI_PROVIDER_TIMEOUT',
              requestId,
            });
          }

          if (!fallbackProvider) {
            settled = true;
            logError(logger, {
              event: 'diagnostic_analysis_failed',
              primaryProvider: 'gemini',
              primaryModel,
              fallbackProvider: null,
              reason,
              primaryErrorCode: primaryError?.code || 'AI_PROVIDER_ERROR',
              requestId,
            });
            reject(
              primaryError instanceof DiagnosticProviderError
                ? primaryError
                : new DiagnosticProviderError(
                    'Diagnostic analysis is temporarily unavailable',
                    503,
                    'AI_PROVIDER_ERROR',
                  ),
            );
            return;
          }

          logWarn(logger, {
            event: 'openrouter_fallback_started',
            fromProvider: 'gemini',
            fromModel: primaryModel,
            fallbackProvider: 'openrouter',
            toProvider: 'openrouter',
            toModel: fallbackModel,
            reason,
            timeoutMs: config.openRouterTimeoutMs,
            primaryErrorCode: primaryError?.code || null,
            requestId,
          });

          try {
            // Use a fresh AbortController for the fallback provider so Gemini's
            // abort signal cannot cancel OpenRouter's independent timeout.
            const fallbackSignal =
              fallbackProvider.providerName === 'openrouter'
                ? undefined
                : context.signal;
            const fallbackResult = await fallbackProvider.analyze(diagnostic, {
              requestId,
              signal: fallbackSignal,
            });
            if (settled) return;
            settled = true;
            logInfo(logger, {
              event: 'openrouter_fallback_succeeded',
              provider: fallbackResult?.provider || 'openrouter',
              fallbackProvider: 'openrouter',
              model: fallbackResult?.model || fallbackModel,
              fallbackUsed: true,
              fallbackReason: reason,
              durationMs: Date.now() - startedAt,
              requestId,
            });
            resolve(fallbackResult);
          } catch (fallbackError) {
            if (settled) return;
            settled = true;
            logError(logger, {
              event: 'openrouter_fallback_failed',
              primaryProvider: 'gemini',
              primaryModel,
              fallbackProvider: 'openrouter',
              fallbackModel,
              reason,
              primaryErrorCode: primaryError?.code || 'AI_PROVIDER_ERROR',
              fallbackErrorCode: fallbackError?.code || 'AI_PROVIDER_ERROR',
              requestId,
            });
            reject(
              new DiagnosticProviderError(
                'Diagnostic analysis is temporarily unavailable across primary and fallback providers',
                503,
                'AI_ALL_PROVIDERS_FAILED',
              ),
            );
          }
        }

        timer = setTimeout(() => {
          primaryTimedOut = true;
          const timeoutError = new DiagnosticProviderError(
            'Gemini request timed out',
            504,
            'AI_PROVIDER_TIMEOUT',
          );
          runFallback('timeout', timeoutError);
        }, timeoutMs);
        timer.unref?.();

        Promise.resolve().then(() =>
          primaryProvider.analyze(diagnostic, {
            ...context,
            requestId,
            signal: geminiAbortController.signal,
          })
          .then((result) => {
            if (settled || fallbackStarted) return;
            settled = true;
            clearTimeout(timer);
            logInfo(logger, {
              event: 'diagnostic_analysis_completed',
              provider: result?.provider || 'gemini',
              model: result?.model || primaryModel,
              fallbackUsed: false,
              durationMs: Date.now() - startedAt,
              requestId,
            });
            resolve(result);
          })
          .catch((error) => {
            if (settled || fallbackStarted) return;
            const isTimeoutOrAbort =
              error?.code === 'AI_PROVIDER_TIMEOUT' ||
              error?.name === 'AbortError' ||
              error?.code === 'ABORT_ERR' ||
              primaryTimedOut;
            runFallback(isTimeoutOrAbort ? 'timeout' : 'error', error);
          })
        );
      });
    },
  });
}

function createDiagnosticAnalysisService(
  provider,
  {
    fallbackProvider,
    timeoutMs = config.geminiTimeoutMs,
    primaryModel = config.geminiModel,
    fallbackModel = config.openRouterModel,
    logger = console,
  } = {},
) {
  if (provider) {
    if (typeof provider.analyze !== 'function') {
      throw new TypeError('Diagnostic analysis provider must implement analyze()');
    }
    if (fallbackProvider !== undefined) {
      return createFallbackOrchestrator({
        primaryProvider: provider,
        fallbackProvider,
        primaryModel,
        fallbackModel,
        timeoutMs,
        logger,
      });
    }
    return Object.freeze({
      analyze: (diagnostic, context) => provider.analyze(diagnostic, context),
    });
  }

  if (config.diagnosticAiProvider === 'gemini') {
    const gemini = createGeminiProvider({
      apiKey: config.geminiApiKey,
      model: config.geminiModel,
      timeoutMs: config.geminiTimeoutMs,
      maxRetries: 2,
      logger,
    });
    const openRouter = config.openRouterApiKey
      ? createOpenRouterProvider({
          apiKey: config.openRouterApiKey,
          model: config.openRouterModel,
          timeoutMs: config.openRouterTimeoutMs,
          logger,
        })
      : null;

    return createFallbackOrchestrator({
      primaryProvider: gemini,
      fallbackProvider: openRouter,
      primaryModel: config.geminiModel,
      fallbackModel: config.openRouterModel,
      timeoutMs,
      logger,
    });
  }

  return Object.freeze({
    analyze: (diagnostic, context) => mockProvider.analyze(diagnostic, context),
  });
}

const defaultService = createDiagnosticAnalysisService();

module.exports = {
  analyzeDiagnostic: (diagnostic, context) =>
    defaultService.analyze(diagnostic, context),
  createDiagnosticAnalysisService,
  createFallbackOrchestrator,
  providerStatus: {
    provider: config.diagnosticAiProvider,
    configured: config.diagnosticAiProvider === 'gemini',
    model: config.diagnosticAiProvider === 'gemini' ? config.geminiModel : null,
    fallbackConfigured: Boolean(config.openRouterApiKey),
    fallbackProvider: config.openRouterApiKey ? 'openrouter' : null,
    timeoutMs: 15000,
  },
};