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
            .join('');
  return stripJsonCodeFence(text, 'Gemini');
}

function isAbortError(error) {
  return (
    error?.name === 'AbortError' ||
    error?.code === 'ABORT_ERR' ||
    error?.code === 'AI_PROVIDER_TIMEOUT'
  );
}

function isRetryable(error) {
  if (isAbortError(error)) return false;
  const providerError = parseProviderMessage(error);
  const status = Number(
    error?.status || error?.statusCode || providerError.code,
  );
  return (
    status === 408 ||
    status === 429 ||
    status >= 500 ||
    /timeout|temporar|unavailable|quota|rate.?limit/i.test(error?.message || '')
  );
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

function createGeminiProvider({
  apiKey,
  model = 'gemini-3.5-flash',
  timeoutMs = 15000,
  maxRetries = 1,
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
          break;
        } catch (error) {
          if (attempt >= maxRetries || !isRetryable(error)) {
            logProviderError(logger, error, { apiKey, model, requestId });
            if (error instanceof DiagnosticProviderError) throw error;
            if (isAbortError(error)) {
              throw new DiagnosticProviderError(
                'Gemini request timed out',
                504,
                'AI_PROVIDER_TIMEOUT',
              );
            }
            const providerError = parseProviderMessage(error);
            const status = Number(
              error?.status || error?.statusCode || providerError.code,
            );
            throw new DiagnosticProviderError(
              status === 429
                ? 'Gemini rate limit or quota was reached'
                : 'Gemini analysis is temporarily unavailable',
              status === 429 ? 429 : 503,
              status === 429 ? 'AI_RATE_LIMITED' : 'AI_PROVIDER_ERROR',
            );
          }
          await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
        }
      }

      let parsed;
      try {
        parsed = JSON.parse(parseResponseText(response));
      } catch (error) {
        logProviderError(logger, error, { apiKey, model, requestId });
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
