const analysisSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    possibleCauses: { type: 'array', items: { type: 'string' } },
    severity: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
    recommendedInspectionSteps: { type: 'array', items: { type: 'string' } },
    suggestedMaintenanceActions: { type: 'array', items: { type: 'string' } },
    confidenceLevel: { type: 'string', enum: ['Low', 'Medium', 'High'] },
    safetyWarnings: { type: 'array', items: { type: 'string' } },
    limitationsAndDisclaimer: { type: 'string' },
  },
  required: [
    'summary',
    'possibleCauses',
    'severity',
    'recommendedInspectionSteps',
    'suggestedMaintenanceActions',
    'confidenceLevel',
    'safetyWarnings',
    'limitationsAndDisclaimer',
  ],
};

const maxItems = 8;
const maxTextLength = 1000;

class DiagnosticProviderError extends Error {
  constructor(message, statusCode = 503, code = 'AI_PROVIDER_ERROR') {
    super(message);
    this.name = 'DiagnosticProviderError';
    this.statusCode = statusCode;
    this.code = code;
  }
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

function safeProviderMessage(error, apiKey) {
  const providerError = parseProviderMessage(error);
  const message = providerError.message || error?.message || 'Unknown provider error';
  const redacted = apiKey
    ? String(message).replace(apiKey, '[REDACTED]')
    : String(message);
  return redacted
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/https?:\/\/\S+/gi, '[URL_REDACTED]')
    .slice(0, 500);
}

function getProviderErrorDetails(error, apiKey) {
  const providerError = parseProviderMessage(error);
  const status = Number(error?.status || error?.statusCode || providerError.code);
  return {
    errorName: error?.name || 'Error',
    httpStatus: Number.isInteger(status) ? status : null,
    providerErrorCode:
      providerError.status || providerError.code || error?.code || null,
    safeMessage: safeProviderMessage(error, apiKey),
  };
}

function cleanText(value, field, providerLabel = 'Provider') {
  if (typeof value !== 'string' || !value.trim()) {
    throw new DiagnosticProviderError(
      `${providerLabel} returned an invalid ${field}`,
      502,
      'AI_INVALID_RESPONSE',
    );
  }
  return value.trim().slice(0, maxTextLength);
}

function cleanList(value, field, providerLabel = 'Provider') {
  if (!Array.isArray(value)) {
    throw new DiagnosticProviderError(
      `${providerLabel} returned an invalid ${field}`,
      502,
      'AI_INVALID_RESPONSE',
    );
  }
  return value
    .slice(0, maxItems)
    .map((item) => cleanText(item, field, providerLabel))
    .filter(Boolean);
}

function normalizeAnalysis(
  value,
  diagnostic,
  {
    provider = 'gemini',
    model = null,
    providerLabel = provider === 'openrouter' ? 'OpenRouter' : 'Gemini',
  } = {},
) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DiagnosticProviderError(
      `${providerLabel} returned an invalid analysis object`,
      502,
      'AI_INVALID_RESPONSE',
    );
  }
  const severity = ['Critical', 'High', 'Medium', 'Low'].includes(value.severity)
    ? value.severity
    : diagnostic.severity;
  const confidenceLevel = ['Low', 'Medium', 'High'].includes(
    value.confidenceLevel,
  )
    ? value.confidenceLevel
    : 'Low';
  const summary = cleanText(value.summary, 'summary', providerLabel);
  const possibleCauses = cleanList(
    value.possibleCauses,
    'possible causes',
    providerLabel,
  );
  const recommendedInspectionSteps = cleanList(
    value.recommendedInspectionSteps,
    'inspection steps',
    providerLabel,
  );
  const suggestedMaintenanceActions = cleanList(
    value.suggestedMaintenanceActions,
    'maintenance actions',
    providerLabel,
  );
  const safetyWarnings = cleanList(
    value.safetyWarnings,
    'safety warnings',
    providerLabel,
  );
  const limitationsAndDisclaimer = cleanText(
    value.limitationsAndDisclaimer,
    'limitations and disclaimer',
    providerLabel,
  );

  return {
    provider,
    ...(model ? { model } : {}),
    supported: true,
    title: `${providerLabel} advisory analysis`,
    explanation: summary,
    summary,
    possibleCauses,
    severity,
    recommendedInspectionSteps,
    recommendedChecks: recommendedInspectionSteps,
    suggestedMaintenanceActions,
    confidenceLevel,
    safetyWarnings,
    limitationsAndDisclaimer,
    recordedSeverity: diagnostic.severity,
    severityAssessment: `${providerLabel} assessed this advisory as ${severity}; a qualified mechanic must confirm it.`,
    uncertainty: limitationsAndDisclaimer,
    mechanicReviewRequired: true,
    humanApprovalRequired: true,
  };
}

function stripJsonCodeFence(text, providerLabel = 'Provider') {
  if (typeof text !== 'string' || !text.trim()) {
    throw new DiagnosticProviderError(
      `${providerLabel} returned an empty response`,
      502,
      'AI_EMPTY_RESPONSE',
    );
  }
  return text.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
}

function buildDiagnosticPrompt(diagnostic, { includeSchema = false } = {}) {
  const lines = [
    'You are an automotive diagnostic assistant. Produce advisory information only.',
    'Never claim a confirmed mechanical diagnosis. Do not recommend external actions, purchases, or record changes.',
    'Use only the supplied diagnostic and vehicle information. Return JSON matching the requested schema.',
  ];
  if (includeSchema) {
    lines.push(`JSON Schema: ${JSON.stringify(analysisSchema)}`);
  }
  lines.push('Diagnostic:', JSON.stringify(diagnostic));
  return lines.join('\n');
}

module.exports = {
  DiagnosticProviderError,
  analysisSchema,
  buildDiagnosticPrompt,
  getProviderErrorDetails,
  normalizeAnalysis,
  parseProviderMessage,
  safeProviderMessage,
  stripJsonCodeFence,
};
