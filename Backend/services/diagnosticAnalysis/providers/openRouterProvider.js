const {
  DiagnosticProviderError,
  buildDiagnosticPrompt,
  getProviderErrorDetails,
  normalizeAnalysis,
  safeProviderMessage,
  stripJsonCodeFence,
} = require('../shared');

const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

function logProviderError(logger, error, { apiKey, model, requestId }) {
  const details = getProviderErrorDetails(error, apiKey);
  logger.error(
    JSON.stringify({
      event: 'openrouter_diagnostic_provider_error',
      errorName: details.errorName,
      httpStatus: details.httpStatus,
      openRouterErrorCode: details.providerErrorCode,
      safeMessage: details.safeMessage,
      model,
      requestId,
    }),
  );
}

function createOpenRouterProvider({
  apiKey,
  model = 'google/gemini-3.5-flash',
  timeoutMs = 20000,
  endpoint = OPENROUTER_ENDPOINT,
  fetchImpl = fetch,
  logger = console,
} = {}) {
  if (!apiKey) {
    throw new TypeError('OpenRouter provider requires an API key');
  }

  return {
    providerName: 'openrouter',
    model,
    async analyze(diagnostic, { requestId = 'unknown', signal } = {}) {
      const controller = new AbortController();
      let timeout;
      let timedOut = false;

      const onExternalAbort = () => {
        controller.abort(signal?.reason);
      };

      if (signal) {
        if (signal.aborted) {
          throw new DiagnosticProviderError(
            'OpenRouter request was aborted',
            504,
            'AI_PROVIDER_TIMEOUT',
          );
        }
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }

      timeout = setTimeout(() => {
        timedOut = true;
        controller.abort(new Error('OpenRouter request timed out'));
      }, timeoutMs);
      timeout.unref?.();

      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'X-Title': 'Telfay Fleet Diagnostics',
          },
          body: JSON.stringify({
            model,
            stream: false,
            messages: [
              {
                role: 'user',
                content: buildDiagnosticPrompt(diagnostic, { includeSchema: true }),
              },
            ],
          }),
          signal: controller.signal,
        });

        let responseText;
        try {
          if (typeof response.text === 'function') {
            responseText = await response.text();
          } else if (typeof response.json === 'function') {
            const payloadFromJson = await response.json();
            responseText = JSON.stringify(payloadFromJson);
          } else {
            responseText = null;
          }
        } catch (readError) {
          logProviderError(logger, readError, { apiKey, model, requestId });
          throw new DiagnosticProviderError(
            'Failed to read OpenRouter response body',
            502,
            'AI_INVALID_RESPONSE',
          );
        }

        let payload;
        let responseBodyByteLength = 0;
        let isResponseBodyEmpty = true;

        if (responseText !== null) {
          isResponseBodyEmpty = !responseText || responseText.trim().length === 0;
          responseBodyByteLength = responseText ? Buffer.byteLength(responseText, 'utf8') : 0;
          try {
            payload = isResponseBodyEmpty ? null : JSON.parse(responseText);
          } catch (parseError) {
            logProviderError(logger, parseError, { apiKey, model, requestId });
            throw new DiagnosticProviderError(
              'OpenRouter returned malformed JSON',
              502,
              'AI_INVALID_RESPONSE',
            );
          }
        }

        const topLevelKeys = payload && typeof payload === 'object' && !Array.isArray(payload)
          ? Object.keys(payload)
          : [];
        const choices = Array.isArray(payload?.choices) ? payload.choices : [];
        const firstChoice = choices[0] || {};
        const message = firstChoice.message || {};
        const rawContent = message.content;
        const finishReason = firstChoice.finish_reason;
        const returnedModel = payload?.model || null;
        const providerMetadata = payload?.provider || null;
        const contentType = response.headers?.get?.('content-type') || null;
        const responseLength = Number(response.headers?.get?.('content-length')) || null;

        logger.info(
          JSON.stringify({
            event: 'openrouter_http_response',
            status: response.status,
            model,
            returnedModel,
            providerMetadata,
            topLevelKeys,
            hasChoices: choices.length > 0,
            choiceCount: choices.length,
            choicesType: payload?.choices === undefined ? 'missing' : Array.isArray(payload?.choices) ? 'array' : typeof payload?.choices,
            finishReason,
            hasMessage: typeof message === 'object' && message !== null,
            hasContent: typeof rawContent === 'string' && rawContent.trim().length > 0,
            contentType,
            contentLength: responseLength,
            bodyByteLength: responseBodyByteLength,
            isResponseBodyEmpty,
            requestId,
            ...(payload?.error
              ? { openRouterError: { message: safeProviderMessage(new Error(String(payload.error.message)), apiKey), code: payload.error.code, type: payload.error.type } }
              : {}),
          }),
        );

        if (payload?.error) {
          const status = payload.error.status_code || payload.error.http_status || response.status;
          throw new DiagnosticProviderError(
            payload.error.message || `OpenRouter provider error: ${payload.error.type || 'unknown'}`,
            status,
            status === 401
              ? 'AI_PROVIDER_AUTH_ERROR'
              : status === 429
                ? 'AI_RATE_LIMITED'
                : 'AI_PROVIDER_ERROR',
          );
        }

        if (!response.ok) {
          throw new DiagnosticProviderError(
            payload?.error?.message || `OpenRouter HTTP ${response.status}`,
            response.status,
            response.status === 401
              ? 'AI_PROVIDER_AUTH_ERROR'
              : response.status === 429
                ? 'AI_RATE_LIMITED'
                : 'AI_PROVIDER_ERROR',
          );
        }

        if (topLevelKeys.length === 0) {
          logProviderError(logger, new Error('OpenRouter returned empty response body'), {
            apiKey,
            model,
            requestId,
          });
          throw new DiagnosticProviderError(
            'OpenRouter returned an empty response body',
            502,
            'AI_EMPTY_RESPONSE',
          );
        }

        if (!topLevelKeys.includes('choices')) {
          logProviderError(logger, new Error('OpenRouter response missing choices field'), {
            apiKey,
            model,
            requestId,
          });
          throw new DiagnosticProviderError(
            'OpenRouter response missing choices field',
            502,
            'AI_INVALID_RESPONSE',
          );
        }

        if (choices.length === 0) {
          logProviderError(logger, new Error('OpenRouter response has empty choices array'), {
            apiKey,
            model,
            requestId,
          });
          throw new DiagnosticProviderError(
            'OpenRouter response has empty choices array',
            502,
            'AI_EMPTY_RESPONSE',
          );
        }

        if (finishReason === 'content_filter' || finishReason === 'length') {
          logProviderError(logger, new Error(`OpenRouter refusal: ${finishReason}`), {
            apiKey,
            model,
            requestId,
          });
          throw new DiagnosticProviderError(
            'OpenRouter could not produce a diagnosis for this input',
            502,
            'AI_INVALID_RESPONSE',
          );
        }

        if (typeof rawContent !== 'string' || !rawContent.trim()) {
          logProviderError(logger, new Error('OpenRouter returned empty or null content'), {
            apiKey,
            model,
            requestId,
          });
          throw new DiagnosticProviderError(
            'OpenRouter returned an empty response',
            502,
            'AI_EMPTY_RESPONSE',
          );
        }

        const text = stripJsonCodeFence(rawContent, 'OpenRouter');

        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch (parseError) {
          logProviderError(logger, parseError, { apiKey, model, requestId });
          throw new DiagnosticProviderError(
            'OpenRouter returned malformed JSON',
            502,
            'AI_INVALID_RESPONSE',
          );
        }

        return normalizeAnalysis(parsed, diagnostic, {
          provider: 'openrouter',
          model,
          providerLabel: 'OpenRouter',
        });
      } catch (error) {
        if (error instanceof DiagnosticProviderError) {
          if (error.code !== 'AI_INVALID_RESPONSE') {
            logProviderError(logger, error, { apiKey, model, requestId });
          }
          throw error;
        }
        logProviderError(logger, error, { apiKey, model, requestId });
        const isTimeout =
          timedOut ||
          error?.name === 'AbortError' ||
          error?.reason?.message?.includes('timed out') ||
          error?.message?.includes('timed out') ||
          error?.message?.includes('aborted');
        if (isTimeout) {
          throw new DiagnosticProviderError(
            'OpenRouter request timed out',
            504,
            'AI_PROVIDER_TIMEOUT',
          );
        }
        const status = Number(error?.status || error?.statusCode);
        throw new DiagnosticProviderError(
          status === 429
            ? 'OpenRouter rate limit or quota was reached'
            : 'OpenRouter analysis is temporarily unavailable',
          status === 429 ? 429 : 503,
          status === 429 ? 'AI_RATE_LIMITED' : 'AI_PROVIDER_ERROR',
        );
      } finally {
        clearTimeout(timeout);
        if (signal) {
          signal.removeEventListener('abort', onExternalAbort);
        }
      }
    },
  };
}

module.exports = { createOpenRouterProvider };
