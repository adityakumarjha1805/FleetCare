const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
// Canonical directory: Backend (uppercase B) - standardized below

function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

const mongodbUri = required('MONGODB_URI');
if (!/^mongodb(?:\+srv)?:\/\//i.test(mongodbUri)) {
  throw new Error('MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme');
}

const frontendOrigin = required('FRONTEND_ORIGIN');
let parsedFrontendOrigin;
try {
  parsedFrontendOrigin = new URL(frontendOrigin);
} catch {
  throw new Error('FRONTEND_ORIGIN must be a valid HTTP or HTTPS origin');
}

if (
  !['http:', 'https:'].includes(parsedFrontendOrigin.protocol) ||
  parsedFrontendOrigin.origin !== frontendOrigin
) {
  throw new Error('FRONTEND_ORIGIN must be a valid HTTP or HTTPS origin');
}

const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && parsedFrontendOrigin.protocol !== 'https:') {
  throw new Error('FRONTEND_ORIGIN must use HTTPS in production');
}

if (isProduction && /^mongodb:\/\//i.test(mongodbUri)) {
  const hasTlsOption = /(?:[?&])(?:tls|ssl)=true(?:&|$)/i.test(mongodbUri);
  if (!hasTlsOption) {
    throw new Error('MONGODB_URI must enable TLS in production');
  }
}
if (isProduction && /(?:[?&])(?:tls|ssl)=false(?:&|$)/i.test(mongodbUri)) {
  throw new Error('MONGODB_URI cannot disable TLS in production');
}

const vercelPreviewOrigins = (process.env.VERCEL_PREVIEW_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error(
        'VERCEL_PREVIEW_ORIGINS must contain valid HTTPS Vercel origins',
      );
    }

    if (
      parsedOrigin.protocol !== 'https:' ||
      parsedOrigin.origin !== origin ||
      !parsedOrigin.hostname.toLowerCase().endsWith('.vercel.app')
    ) {
      throw new Error(
        'VERCEL_PREVIEW_ORIGINS must contain valid HTTPS Vercel origins',
      );
    }
    return parsedOrigin.origin;
  });
const allowedFrontendOrigins = new Set([
  parsedFrontendOrigin.origin,
  ...vercelPreviewOrigins,
  ...(!isProduction ? ['http://localhost:3000'] : []),
]);

const authCookieSameSite = (
  process.env.AUTH_COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax')
).toLowerCase();
if (!['lax', 'none'].includes(authCookieSameSite)) {
  throw new Error('AUTH_COOKIE_SAME_SITE must be Lax or None');
}
if (authCookieSameSite === 'none' && !isProduction) {
  throw new Error('AUTH_COOKIE_SAME_SITE=None requires production HTTPS');
}

const jwtSecret = required('JWT_SECRET');
if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be at least 32 bytes long');
}

const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

function optionalBoolean(name, defaultValue) {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return defaultValue;
  if (!['true', 'false'].includes(value.trim().toLowerCase())) {
    throw new Error(`${name} must be true or false`);
  }
  return value.trim().toLowerCase() === 'true';
}

function optionalPositiveInteger(name, defaultValue) {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return defaultValue;
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || null;
const geminiEnabled = optionalBoolean('GEMINI_ENABLED', true);
const diagnosticAiProvider = (process.env.DIAGNOSTIC_AI_PROVIDER || '').trim().toLowerCase() ||
  (geminiApiKey && geminiEnabled ? 'gemini' : 'mock');
if (!['gemini', 'mock'].includes(diagnosticAiProvider)) {
  throw new Error('DIAGNOSTIC_AI_PROVIDER must be gemini or mock');
}
if (diagnosticAiProvider === 'gemini' && !geminiApiKey) {
  throw new Error('GEMINI_API_KEY is required when DIAGNOSTIC_AI_PROVIDER=gemini');
}
if (diagnosticAiProvider === 'gemini' && !geminiEnabled) {
  throw new Error('GEMINI_ENABLED must be true when DIAGNOSTIC_AI_PROVIDER=gemini');
}
const configuredGeminiModel =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
const geminiModel =
  configuredGeminiModel === 'gemini-2.5-flash'
    ? 'gemini-3.5-flash'
    : configuredGeminiModel;
const geminiTimeoutMs = optionalPositiveInteger('GEMINI_TIMEOUT_MS', 15000);
const openRouterApiKey = process.env.OPENROUTER_API_KEY?.trim() || null;
const openRouterModel =
  process.env.OPENROUTER_MODEL?.trim() || 'google/gemini-3.5-flash';
const openRouterTimeoutMs = optionalPositiveInteger('OPENROUTER_TIMEOUT_MS', 30000);

// Email (SMTP) configuration for password reset OTP delivery.
const smtpHost = process.env.SMTP_HOST?.trim() || null;
const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
const smtpUser = process.env.SMTP_USER?.trim() || null;
const smtpPass = process.env.SMTP_PASS?.trim() || null;
const smtpFrom = process.env.SMTP_FROM?.trim() || 'no-reply@telfay.app';
const smtpEnabled = Boolean(smtpHost && smtpUser && smtpPass);

// Mobile token configuration (separate from web cookie-based auth).
// Mobile uses JSON bearer tokens stored in Expo SecureStore.
const jwtMobileSecret = process.env.JWT_MOBILE_SECRET?.trim() || null;
const jwtMobileAccessExpiryMs = 15 * 60 * 1000; // 15 minutes
const jwtMobileRefreshExpiryMs = 7 * 24 * 60 * 60 * 1000; // 7 days

function isAllowedFrontendOrigin(origin) {
  return !origin || allowedFrontendOrigins.has(origin);
}

module.exports = Object.freeze({
  port,
  mongodbUri,
  frontendOrigin: parsedFrontendOrigin.origin,
  isProduction,
  authCookieSameSite,
  authCookieSecure: isProduction,
  jwtSecret,
  isAllowedFrontendOrigin,
  geminiApiKey,
  geminiEnabled,
  diagnosticAiProvider,
  geminiModel,
  geminiTimeoutMs,
  openRouterApiKey,
  openRouterModel,
  openRouterTimeoutMs,
  smtpHost,
  smtpPort,
  smtpUser,
  smtpPass,
  smtpFrom,
  smtpEnabled,
  jwtMobileSecret,
  jwtMobileAccessExpiryMs,
  jwtMobileRefreshExpiryMs,
});
