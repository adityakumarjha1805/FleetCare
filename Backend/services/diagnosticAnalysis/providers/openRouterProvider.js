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

function parseProviderMessage(error) {
  if (typeof error?.message !== 'string') return {};
  try {
    const parsed = JSON.parse(error.message);
    return parsed && typeof parsed.error === 'object' ? parsed.error : {};
  } catch {
    return {};
  }
}

function isTimeoutError(error) {
  if (error?.timedOut === true) return true;
  if (error?.name === 'AbortError') return true;
  const reason = error?.reason;
  if (reason && typeof reason === 'object' && reason.message) {
    if (reason.message.includes('timed out')) return true;
  }
  if (error?.message?.includes('timed out')) return true;
  if (error?.message?.includes('aborted')) return true;
  const status = Number(error?.status || error?.statusCode);
  if (status >= 500 && status <= 504) return true;
  return false;
}

function isRetryable(error) {
  if (isTimeoutError(error)) return true;
  const providerError = parseProviderMessage(error);
  const status = Number(
    error?.status || error?.statusCode || providerError.code,
  );
  return status === 429 || (status >= 500 && status <= 504);
}

function computeBackoffDelay(attempt, { baseDelay = 500, maxDelay = 4000 } = {}) {
  const delay = baseDelay * 2 ** (attempt - 1);
  const jitter = Math.random() * 100;
  return Math.min(delay + jitter, maxDelay);
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('Fetch timed out'));
  }, timeoutMs);
  timeout.unref?.();

  try {
    const response = await fetchImpl(url, options);
    return { response, timedOut: false };
  } catch (error) {
    if (timedOut) {
      throw new Error('Fetch timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function classifyOpenRouterError(error, status) {
  if (error?.code === 'AI_PROVIDER_AUTH_ERROR') return 'AI_PROVIDER_AUTH_ERROR';
  if (status === 429 || error?.code === 'AI_RATE_LIMITED') return 'AI_RATE_LIMITED';
  if (status >= 500 && status <= 504) return 'AI_PROVIDER_ERROR';
  if (isTimeoutError(error)) return 'AI_PROVIDER_TIMEOUT';
  return 'AI_INVALID_RESPONSE';
}

async function extractOpenRouterResponse(fetchResponse) {
  let responseText;
  try {
    if (typeof fetchResponse.text === 'function') {
      responseText = await fetchResponse.text();
    } else if (typeof fetchResponse.json === 'function') {
      const payloadFromJson = await fetchResponse.json();
      responseText = JSON.stringify(payloadFromJson);
    } else {
      responseText = null;
    }
  } catch (readError) {
    logProviderError(logger, readError, { apiKey: null, model: '', requestId: 'unknown' });
    throw new DiagnosticProviderError(
      'Failed to read OpenRouter response body',
      502,
      'AI_INVALID_RESPONSE',
    );
  }

  let payload;
  let responseBodyByteLength = 0;
  let isResponseBodyEmpty = true;

  if (responseText !== null && responseText.trim().length > 0) {
    isResponseBodyEmpty = false;
    responseBodyByteLength = Buffer.byteLength(responseText, 'utf8');
    try {
      payload = JSON.parse(responseText);
    } catch (parseError) {
      logProviderError(logger, parseError, { apiKey: null, model: '', requestId: 'unknown' });
      throw new DiagnosticProviderError(
        'OpenRouter returned malformed JSON',
        502,
        'AI_INVALID_RESPONSE',
      );
    }
  }

  return { responseText, payload, isResponseBodyEmpty, responseBodyByteLength };
}

function createOpenRouterProvider({
  apiKey,
  model = 'nvidia/nemotron-3.5-lightning:free',
  timeoutMs = 30000,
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

        let parsed;
        try {
          const { responseText, payload, isResponseBodyEmpty } = extractOpenRouterResponse(
            response,
          );

          if (isResponseBodyEmpty) {
            throw new DiagnosticProviderError(
              'OpenRouter returned an empty response body',
              502,
              'AI_EMPTY_RESPONSE',
            );
          }
          parsed = JSON.parse(responseText);
        } catch (parseError) {
          logProviderError(logger, parseError, { apiKey, model, requestId: 'unknown' });
          throw new DiagnosticProviderError(
            'OpenRouter returned malformed JSON',
            502,
            'AI_INVALID_RESPONSE',
          );
        }

        // Error responses from OpenRouter
        if (payload?.error) {
          const status = payload.error.status_code || payload.error.http_status || response.status;
          const classification = classifyOpenRouterError(error, status);
          throw new DiagnosticProviderError(
            payload.error.message || `OpenRouter provider error: ${payload.error.type || 'unknown'}`,
            status,
            classification,
          );
        }

        // Non-2xx HTTP status
        if (!response.ok) {
          const classification = classifyOpenRouterError(error, response.status);
          throw new DiagnosticProviderError(
            payload?.error?.message || `OpenRouter HTTP ${response.status}`,
            response.status,
            classification,
          );
        }

        // Response missing required fields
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
            responseLength,
            isResponseBodyEmpty,
            requestId: 'unknown',
            ...(payload?.error
              ? { openRouterError: { message: safeProviderMessage(new Error(String(payload.error.message)), apiKey), code: payload.error.code, type: payload.error.type } }
              : {}),
          }),
        );

        // Response missing choices field
        if (topLevelKeys.length === 0) {
          logProviderError(logger, new Error('OpenRouter returned empty response body'), {
            apiKey,
            model,
            requestId: 'unknown',
          });
          throw new DiagnosticProviderError(
            'OpenRouter returned an empty response body',
            502,
            'AI_EMPTY_RESPONSE',
          );
        }

        if (choices.length === 0) {
          logProviderError(logger, new Error('OpenRouter response has empty choices array'), {
            apiKey,
            model,
            requestId: 'unknown',
          });
          throw new DiagnosticProviderError(
            'OpenRouter response has empty choices array',
            502,
            'AI_EMPTY_RESPONSE',
          );
        }

        // Response refused by content filter or length limit
        if (finishReason === 'content_filter' || finishReason === 'length') {
          logProviderError(logger, new Error(`OpenRouter refusal: ${finishReason}`), {
            apiKey,
            model,
            requestId: 'unknown',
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
            requestId: 'unknown',
          });
          throw new DiagnosticProviderError(
            'OpenRouter returned an empty response',
            502,
            'AI_EMPTY_RESPONSE',
          );
        }

        const text = stripJsonCodeFence(rawContent, 'OpenRouter');

        parsed = JSON.parse(text);
        return normalizeAnalysis(parsed, diagnostic, {
          provider: 'openrouter',
          model,
          providerLabel: 'OpenRouter',
        });
      } catch (error) {
        // If it's already a DiagnosticProviderError, preserve its code and re-throw
        if (error instanceof DiagnosticProviderError) {
          if (error.code !== 'AI_INVALID_RESPONSE') {
            logProviderError(logger, error, { apiKey, model, requestId: 'unknown' });
          }
          // Determine final classification for the throw
          const status = error.statusCode || error.status;
          const finalCode = classifyOpenRouterError(error, status);
          // Replace the code if it was incorrectly classified as AI_INVALID_RESPONSE
          // when it was actually a timeout or other error
          if (error.code === 'AI_INVALID_RESPONSE' && finalCode !== 'AI_INVALID_RESPONSE') {
            error.code = finalCode;
            error.statusCode = status;
          }
          throw error;
        }
        // Unknown error - classify based on timeout and status
        const isTimeout = timedOut || error?.name === 'AbortError' || error?.message?.includes('timed out');
        const status = Number(error?.status || error?.statusCode);
        if (isTimeout) {
          throw new DiagnosticProviderError(
            'OpenRouter request timed out',
            504,
            'AI_PROVIDER_TIMEOUT',
          );
        }
        const finalCode = classifyOpenRouterError(error, status);
        throw new DiagnosticProviderError(
          error?.message || 'OpenRouter analysis is temporarily unavailable',
          status === 429 ? 429 : status >= 500 ? 503 : 502,
          finalCode,
        );
      }
    },
  };
}

module.exports = { createOpenRouterProvider };