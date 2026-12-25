const { GoogleGenAI } = require('@google/genai');
const {
  DiagnosticProviderError,
  analysisSchema,
  buildDiagnosticPrompt,
  getProviderErrorDetails,
  normalizeAnalysis,
  parseProviderMessage,
  stripJsonCodeFence,
} = require('../shared');

function logProviderError(logger, error, { apiKey, model, requestId }) {
  const details = getProviderErrorDetails(error, apiKey);
  logger.error(
    JSON.stringify({
      event: 'gemini_diagnostic_provider_error',
      errorName: details.errorName,
      httpStatus: details.httpStatus,
      geminiErrorCode: details.providerErrorCode,
      safeMessage: details.safeMessage,
      model,
      requestId,
    }),
  );
}

function parseResponseText(response) {
  const text =
    typeof response?.text === 'string'
      ? response.text
      : typeof response?.text === 'function'
        ? response.text()
        : response?.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || '')
            .join('') || '';
  return stripJsonCodeFence(text, 'Gemini');
}

function isAbortError(error) {
  return (
    error?.name === 'AbortError' ||
    error?.code === 'ABORT_ERR' ||
    (error?.code === 'AI_PROVIDER_TIMEOUT' && error?.status === 504)
  );
}

function isRetryable(error) {
  if (isAbortError(error)) return false;
  const providerError = parseProviderMessage(error);
  const status = Number(
    error?.status || error?.statusCode || providerError.code,
  );
  // Retry on: 429 (rate limit), 500, 502, 503, 504, and timeout/temporar/unavailable messages
  const statusesRetryable = [429, 500, 502, 503, 504];
  const messageMatch =
    /timeout|temporar|unavailable|quota|rate.?limit/i.test(
      error?.message || '',
    );
  return statusesRetryable.includes(status) || messageMatch;
}

function runWithAbortableTimeout(run, timeoutMs, externalSignal) {
  const controller = new AbortController();
  let timeout;
  let abortedByTimeout = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      return Promise.reject(
        new DiagnosticProviderError(
          'Gemini request was aborted',
          504,
          'AI_PROVIDER_TIMEOUT',
        ),
      );
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const execution = Promise.resolve().then(() => run(controller.signal));
  const timeoutPromise = new Promise((_, reject) => {
    timeout = setTimeout(() => {
      abortedByTimeout = true;
      controller.abort(new Error('Gemini request timed out'));
      reject(
        new DiagnosticProviderError(
          'Gemini request timed out',
          504,
          'AI_PROVIDER_TIMEOUT',
        ),
      );
    }, timeoutMs);
    timeout.unref?.();
  });

  // Prevent unhandled rejection if the underlying SDK rejects after timeout.
  execution.catch(() => {});

  return Promise.race([execution, timeoutPromise]).finally(() => {
    clearTimeout(timeout);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
    if (abortedByTimeout && !controller.signal.aborted) {
      controller.abort();
    }
  });
}

/**
 * Exponential backoff with jitter.
 * - First retry after `baseDelay` ms
 * - Each subsequent retry doubles the delay (with jitter)
 * - Maximum delay capped at `maxDelay` ms
 */
function computeBackoffDelay(attempt, { baseDelay = 500, maxDelay = 4000 } = {}) {
  const delay = baseDelay * 2 ** (attempt - 1);
  const jitter = Math.random() * 100; // 0-100ms jitter
  return Math.min(delay + jitter, maxDelay);
}

/**
 * Creates a Gemini provider with robust retry and timeout handling.
 * 
 * @param {Object} options - Configuration options
 * @param {string} options.apiKey - Gemini API key (required)
 * @param {string} [options.model='gemini-3.5-flash'] - Gemini model name
 * @param {number} [options.timeoutMs=15000] - Request timeout in milliseconds (15s default)
 * @param {number} [options.maxRetries=2] - Maximum number of retry attempts
 * @param {function} [options.clientFactory] - Factory function to create the GoogleGenAI client
 * @param {object} [options.logger] - Logger instance with info/warn/error methods
 * @returns {Object} Gemini provider with analyze method
 */
function createGeminiProvider({
  apiKey,
  model = 'gemini-3.5-flash',
  timeoutMs = 15000,
  maxRetries = 2,
  clientFactory = (key) => new GoogleGenAI({ apiKey: key }),
  logger = console,
} = {}) {
  if (!apiKey) {
    throw new TypeError('Gemini provider requires an API key');
  }
  const client = clientFactory(apiKey);

  return {
    providerName: 'gemini',
    model,
    async analyze(diagnostic, { requestId = 'unknown', signal } = {}) {
      const prompt = buildDiagnosticPrompt(diagnostic);
      const startedAt = Date.now();
      let response;

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        const remainingMs = timeoutMs - (Date.now() - startedAt);
        if (remainingMs <= 0 || signal?.aborted) {
          const timeoutError = new DiagnosticProviderError(
            'Gemini request timed out',
            504,
            'AI_PROVIDER_TIMEOUT',
          );
          logProviderError(logger, timeoutError, { apiKey, model, requestId });
          throw timeoutError;
        }

        try {
          response = await runWithAbortableTimeout(
            (abortSignal) =>
              client.models.generateContent({
                model,
                contents: prompt,
                config: {
                  responseMimeType: 'application/json',
                  responseSchema: analysisSchema,
                  abortSignal,
                },
              }),
            remainingMs,
            signal,
          );
          // Success - break out of retry loop
          break;
        } catch (error) {
          // If this was our last attempt, don't retry
          if (attempt >= maxRetries) {
            logProviderError(logger, error, { apiKey, model, requestId });
            if (error instanceof DiagnosticProviderError) throw error;
            if (isAbortError(error)) {
              throw new DiagnosticProviderError(
                'Gemini request timed out',
                504,
                'AI_PROVIDER_TIMEOUT',
              );
            }
            // Last attempt failed non-retryably - throw as-is
            throw new DiagnosticProviderError(
              'Gemini analysis is temporarily unavailable',
              503,
              'AI_PROVIDER_ERROR',
            );
          }

          // Check if the error is retryable before waiting
          if (!isRetryable(error)) {
            logProviderError(logger, error, { apiKey, model, requestId });
            // Non-retryable error - throw immediately
            if (error instanceof DiagnosticProviderError) throw error;
            throw new DiagnosticProviderError(
              'Gemini analysis is temporarily unavailable',
              503,
              'AI_PROVIDER_ERROR',
            );
          }

          // Retryable error - wait with exponential backoff + jitter before retrying
          const backoffMs = computeBackoffDelay(attempt + 1);
          logProviderError(logger, error, { apiKey, model, requestId });
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
        }
      }

      // At this point we have a response (success or exhausted retries)
      let parsed;
      try {
        parsed = JSON.parse(parseResponseText(response));
      } catch (parseError) {
        logProviderError(logger, parseError, { apiKey, model, requestId });
        throw new DiagnosticProviderError(
          'Gemini returned malformed JSON',
          502,
          'AI_INVALID_RESPONSE',
        );
      }
      try {
        return normalizeAnalysis(parsed, diagnostic, {
          provider: 'gemini',
          model,
          providerLabel: 'Gemini',
        });
      } catch (error) {
        logProviderError(logger, error, { apiKey, model, requestId });
        throw error;
      }
    },
  };
}

module.exports = {
  DiagnosticProviderError,
  analysisSchema,
  createGeminiProvider,
  normalizeAnalysis,
};