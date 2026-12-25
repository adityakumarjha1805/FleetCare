const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const config = require('../config/env');
const User = require('../models/User');
const authenticate = require('../middleware/authenticate');
const { clearUserCache } = require('../middleware/authenticate');
const { loginRateLimiter, registrationRateLimiter, mobileLoginRateLimiter, mobileRegistrationRateLimiter, mobileRefreshRateLimiter } = require('../middleware/authRateLimit');
const {
  AUTH_COOKIE_NAME,
  AUTH_COOKIE_OPTIONS,
  AUTH_COOKIE_CLEAR_OPTIONS,
} = require('../utils/authCookie');

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const crypto = require('crypto');

// Resend SDK v6+ initialization.
// Uses the Resend class exported by the resend package.
// API key and sender from environment variables; never logged.
let resend = null;
let resendApiKeyPresent = false;
let resendFromPresent = false;
let resendClientInitialized = false;

try {
  const { Resend } = require('resend');
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim();

  if (apiKey && from) {
    resend = new Resend(apiKey);
    resendApiKeyPresent = true;
    resendFromPresent = true;
    resendClientInitialized = true;

    // Safe diagnostic: only confirm initialization, never log key values
    console.log(JSON.stringify({
      event: 'resend_diagnostics',
      resendClientInitialized: true,
      resendApiKeyPresent: true,
      resendFromPresent: true,
    }));
  } else {
    // Missing required config — Resend not initialized
    console.log(JSON.stringify({
      event: 'resend_diagnostics',
      resendClientInitialized: false,
      resendApiKeyPresent: !!apiKey,
      resendFromPresent: !!from,
      reason: 'missing_configuration',
    }));
  }
} catch (error) {
  // Resend module could not be loaded
  console.warn('Resend SDK could not be loaded', error.message);
  console.log(JSON.stringify({
    event: 'resend_diagnostics',
    resendClientInitialized: false,
    resendApiKeyPresent: false,
    resendFromPresent: false,
    reason: 'resend_module_load_failed',
    errorType: error.constructor?.name || 'unknown',
  }));
}

const nodemailer = require('nodemailer');

// Password reset OTP store (modular — replace with DB/Redis in production).
// OTPs are stored hashed (SHA-256) with a 10-minute expiry and max 5 attempts.
const resetOtpStore = new Map(); // email => { otpHash, expiresAt, attempts, lastSentAt }
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

function storeOtp(email, otp) {
  resetOtpStore.set(email, {
    otpHash: hashOtp(otp),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    lastSentAt: Date.now(),
  });
}

function verifyOtp(email, otp) {
  const record = resetOtpStore.get(email);
  if (!record) return false;
  if (record.expiresAt < Date.now()) {
    resetOtpStore.delete(email);
    return false;
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    resetOtpStore.delete(email);
    return false;
  }
  record.attempts += 1;
  const incomingHash = hashOtp(otp);
  const match = crypto.timingSafeEqual(
    Buffer.from(record.otpHash, 'hex'),
    Buffer.from(incomingHash, 'hex'),
  );
  if (!match) return false;
  return true;
}

function consumeOtp(email) {
  resetOtpStore.delete(email);
}

let mailTransporter = null;
function getTransporter() {
  if (!config.smtpEnabled) return null;
  if (!mailTransporter) {
    mailTransporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      auth: { user: config.smtpUser, pass: config.smtpPass },
    });
    // Log SMTP config presence (never values) for diagnostics.
    console.log(JSON.stringify({
      event: 'smtp_configured',
      hostPresent: Boolean(config.smtpHost),
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      userPresent: Boolean(config.smtpUser),
      userIsFullEmail: config.smtpUser ? config.smtpUser.includes('@') : false,
      passPresent: Boolean(config.smtpPass),
      passLength: config.smtpPass ? config.smtpPass.length : 0,
      fromPresent: Boolean(config.smtpFrom),
    }));
    mailTransporter.verify()
      .then(() => console.log(JSON.stringify({ event: 'smtp_verified', ok: true })))
      .catch((err) => console.log(JSON.stringify({ event: 'smtp_verified', ok: false, code: err.code || 'unknown', message: String(err.message).slice(0, 120) })));
  }
  return mailTransporter;
}

async function sendResendEmail(email, otp) {
  if (!resend) {
    console.log(JSON.stringify({ event: 'reset_email_skipped', reason: 'resend_not_configured' }));
    return false;
  }
  try {
    const { data, error } = await resend.emails.send({
      from: config.RESEND_FROM || 'Telfay <noreply@telfay-fleet.cv>',
      to: email,
      subject: 'Telfay Password Reset Code',
      text: `Your Telfay password reset code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, please ignore this email.`,
    });

    if (error) {
      console.error(JSON.stringify({ event: 'reset_email_failed', error: error.message }));
      return false;
    }

    // Resend confirms acceptance of the send request; this does not guarantee inbox placement.
    console.log(JSON.stringify({ event: 'reset_email_sent', resendId: data?.id }));
    return true;
  } catch (error) {
    console.error(JSON.stringify({ event: 'reset_email_failed', error: error.message }));
    return false;
  }
}

async function sendResetEmail(email, otp) {
  // Try Resend first (primary for production).
  const resendDelivered = await sendResendEmail(email, otp);
  if (resendDelivered) {
    return true;
  }
  // Fall back to SMTP if Resend is unavailable or fails.
  const transporter = getTransporter();
  if (!transporter) {
    console.log(JSON.stringify({ event: 'reset_email_skipped', reason: 'smtp_not_configured' }));
    return false;
  }
  try {
    // Verify SMTP connection before sending (catches bad credentials early).
    await transporter.verify();
    await transporter.sendMail({
      from: config.smtpFrom,
      to: email,
      subject: 'Telfay Password Reset Code',
      text: `Your Telfay password reset code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, please ignore this email.`,
    });
    return true;
  } catch (error) {
    console.error(JSON.stringify({ event: 'reset_email_failed', error: error.message }));
    return false;
  }
}

function invalidInput(res, message) {
  return res.status(400).json({
    success: false,
    error: {
      code: 'INVALID_INPUT',
      message,
    },
  });
}

function invalidCredentials(res) {
  return res.status(401).json({
    success: false,
    error: {
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    },
  });
}

function safeUser(user) {
  const safe = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    accountStatus: user.accountStatus || 'active',
    onboardingCompleted: user.onboardingCompleted !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
  return safe;
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validEmail(email) {
  return email.length <= 254 && emailPattern.test(email);
}

function validPassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= 8 &&
    Buffer.byteLength(password, 'utf8') <= 72
  );
}

function requestHasTrustedOrigin(req) {
  return config.isAllowedFrontendOrigin(req.get('origin'));
}

function issueJwt(user) {
  return jwt.sign(
    { role: user.role },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      subject: user._id.toString(),
      issuer: 'fleetcare-api',
      audience: 'fleetcare-client',
      expiresIn: '3d',
    },
  );
}

function issueJwt(user) {
  return jwt.sign(
    { role: user.role },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      subject: user._id.toString(),
      issuer: 'fleetcare-api',
      audience: 'fleetcare-client',
      expiresIn: '3d',
    },
  );
}

// Mobile token infrastructure (separate from web cookie-based auth).
// Access tokens: short-lived (15 minutes), signed with JWT_MOBILE_SECRET.
// Refresh tokens: 7 days, stored hashed in MongoDB, support rotation & revocation.
const RefreshToken = require('../models/RefreshToken');
const MOBILE_ACCESS_EXPIRY_MS = config.jwtMobileAccessExpiryMs || 15 * 60 * 1000;
const MOBILE_REFRESH_EXPIRY_MS = config.jwtMobileRefreshExpiryMs || 7 * 24 * 60 * 60 * 1000;

function generateRefreshToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return RefreshToken.hashToken(token);
}

function issueMobileAccessToken(user) {
  return jwt.sign(
    {
      role: user.role,
      type: 'access',
    },
    config.jwtMobileSecret,
    {
      algorithm: 'HS256',
      subject: user._id.toString(),
      issuer: 'fleetcare-api-mobile',
      audience: 'fleetcare-mobile-client',
      expiresIn: MOBILE_ACCESS_EXPIRY_MS,
    },
  );
}

async function issueMobileRefreshToken(user, deviceId, familyId) {
  const token = generateRefreshToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + MOBILE_REFRESH_EXPIRY_MS);
  await RefreshToken.create({
    tokenHash,
    userId: user._id.toString(),
    deviceId,
    familyId,
    expiresAt,
    revoked: false,
    consumed: false,
  });
  return token;
}

async function verifyMobileRefreshToken(token) {
  const tokenHash = hashToken(token);
  try {
    const record = await RefreshToken.findOne({ tokenHash, revoked: false, consumed: false });
    if (!record) return null;
    if (record.expiresAt < new Date()) {
      await RefreshToken.deleteOne({ _id: record._id });
      return null;
    }
    return record;
  } catch (error) {
    // Never silently accept an invalid token on DB failure.
    return null;
  }
}

// Look up a refresh token by hash regardless of consumed/revoked state.
// Used for reuse detection: presenting a consumed token indicates theft.
async function findMobileRefreshTokenByHash(tokenHash) {
  try {
    return await RefreshToken.findOne({ tokenHash });
  } catch (error) {
    return null;
  }
}

async function consumeMobileRefreshToken(token) {
  const tokenHash = hashToken(token);
  try {
    const result = await RefreshToken.updateOne(
      { tokenHash, consumed: false },
      { consumed: true },
    );
    return result.matchedCount === 1;
  } catch (error) {
    return false;
  }
}

async function revokeMobileRefreshToken(token) {
  const tokenHash = hashToken(token);
  try {
    await RefreshToken.updateOne({ tokenHash }, { revoked: true });
  } catch (error) {
    // Best effort.
  }
}

async function revokeAllMobileRefreshTokensForDevice(userId, deviceId) {
  try {
    await RefreshToken.updateMany(
      { userId, deviceId, revoked: false },
      { revoked: true },
    );
  } catch (error) {
    // Best effort.
  }
}

async function revokeTokenFamily(familyId) {
  try {
    await RefreshToken.updateMany(
      { familyId, revoked: false },
      { revoked: true },
    );
  } catch (error) {
    // Best effort.
  }
}

function isEmailDuplicateKey(error) {
  return (
    error.code === 11000 &&
    error.keyPattern &&
    Object.keys(error.keyPattern).length === 1 &&
    error.keyPattern.email === 1
  );
}

function emailAlreadyRegistered(res) {
  return res.status(409).json({
    success: false,
    error: {
      code: 'EMAIL_ALREADY_REGISTERED',
      message: 'Account already exists. Please sign in.',
    },
  });
}

router.post('/register', registrationRateLimiter, async (req, res, next) => {
  if (!isRecord(req.body)) {
    return invalidInput(res, 'A JSON object with name, email, and password is required');
  }

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  if (
    !name ||
    name.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(name) ||
    !validEmail(email) ||
    !validPassword(password)
  ) {
    return invalidInput(
      res,
      'Provide a valid name, email, and password (8-72 UTF-8 bytes)',
    );
  }

  try {
    const user = await User.create({
      name,
      email,
      password,
      onboardingCompleted: true,
    });
    return res.status(201).json({
      success: true,
      data: {
        user: safeUser(user),
      },
    });
  } catch (error) {
    if (isEmailDuplicateKey(error)) {
      return emailAlreadyRegistered(res);
    }
    return next(error);
  }
});

router.post('/login', loginRateLimiter, async (req, res, next) => {
  const loginStart = Date.now();
  const requestId = req.headers['x-request-id'] || String(loginStart);

  if (
    !isRecord(req.body) ||
    typeof req.body.email !== 'string' ||
    typeof req.body.password !== 'string' ||
    !req.body.password
  ) {
    return invalidInput(res, 'Email and password are required');
  }

  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) {
    return invalidCredentials(res);
  }
  if (Buffer.byteLength(req.body.password, 'utf8') > 72) {
    return invalidCredentials(res);
  }

  let mongoMs = 0;
  let bcryptMs = 0;
  let jwtMs = 0;

  try {
    const mongoStart = Date.now();
    const user = await User.findOne({ email }).select('+password');
    mongoMs = Date.now() - mongoStart;
    const bcryptStart = Date.now();
    const passwordMatches =
      user && (await bcrypt.compare(req.body.password, user.password));
    bcryptMs = Date.now() - bcryptStart;
    if (
      !passwordMatches ||
      ['suspended', 'deleted'].includes(user.accountStatus)
    ) {
      return invalidCredentials(res);
    }

    const jwtStart = Date.now();
    const token = issueJwt(user);
    jwtMs = Date.now() - jwtStart;

    res.cookie(AUTH_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    const totalMs = Date.now() - loginStart;

    console.log(
      JSON.stringify({
        event: 'auth_login_complete',
        requestId,
        stage: 'login',
        mongoMs,
        bcryptMs,
        jwtMs,
        totalMs,
        hasAccount: Boolean(user),
      }),
    );

    return res.json({
      success: true,
      data: {
        user: safeUser(user),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/check-email', loginRateLimiter, async (req, res, next) => {
  if (!isRecord(req.body) || typeof req.body.email !== 'string') {
    return invalidInput(res, 'Email is required');
  }
  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) {
    return invalidInput(res, 'Provide a valid email address');
  }
  try {
    const user = await User.findOne({ email }).select('_id');
    return res.json({ success: true, data: { exists: Boolean(user) } });
  } catch (error) {
    return next(error);
  }
});

router.post('/request-reset', loginRateLimiter, async (req, res, next) => {
  if (!isRecord(req.body) || typeof req.body.email !== 'string') {
    return invalidInput(res, 'Email is required');
  }
  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) {
    return invalidInput(res, 'Provide a valid email address');
  }
  try {
    const user = await User.findOne({ email }).select('_id');
    if (!user) {
      return res.json({ success: true, data: { sent: false } });
    }
    // Enforce resend cooldown.
    const existing = resetOtpStore.get(email);
    if (existing && Date.now() - existing.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      return res.status(429).json({
        success: false,
        error: { code: 'OTP_COOLDOWN', message: 'Please wait before requesting another code.' },
      });
    }
    const otp = generateOtp();
    storeOtp(email, otp);
    const delivered = await sendResetEmail(email, otp);
    if (!delivered && config.smtpEnabled) {
      return res.status(502).json({
        success: false,
        error: { code: 'EMAIL_DELIVERY_FAILED', message: 'Unable to send reset code. Please try again later.' },
      });
    }
    return res.json({ success: true, data: { sent: delivered } });
  } catch (error) {
    return next(error);
  }
});

router.post('/reset-password', loginRateLimiter, async (req, res, next) => {
  if (!isRecord(req.body) || typeof req.body.email !== 'string' || typeof req.body.otp !== 'string' || typeof req.body.password !== 'string') {
    return invalidInput(res, 'Email, otp, and password are required');
  }
  const email = normalizeEmail(req.body.email);
  if (!validEmail(email) || !validPassword(req.body.password)) {
    return invalidInput(res, 'Provide a valid email and password (8-72 UTF-8 bytes)');
  }
  if (!verifyOtp(email, req.body.otp)) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_OTP', message: 'Invalid or expired reset code' },
    });
  }
  try {
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'Account not found' },
      });
    }
    user.password = req.body.password;
    await user.save();
    consumeOtp(email);
    clearUserCache(user._id.toString());
    return res.json({ success: true, data: { reset: true } });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', (req, res) => {
  if (!requestHasTrustedOrigin(req)) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'CSRF_CHECK_FAILED',
        message: 'Request origin is not allowed',
      },
    });
  }

  return res
    .clearCookie(AUTH_COOKIE_NAME, AUTH_COOKIE_CLEAR_OPTIONS)
    .json({ success: true, data: { loggedOut: true } });
});

router.get('/me', authenticate, (req, res) => {
  res.json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

router.post('/onboarding/complete', authenticate, async (req, res, next) => {
  if (!isRecord(req.body) || Object.keys(req.body).length !== 0) {
    return invalidInput(res, 'An empty JSON object is required');
  }

  if (!mongoose.isValidObjectId(req.user.id)) {
    return invalidInput(res, 'A valid authenticated user is required');
  }

  try {
    const result = await User.updateOne(
      { _id: req.user.id },
      { $set: { onboardingCompleted: true } },
    );
    if (result.matchedCount !== 1) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication is required',
        },
      });
    }

    return res.json({
      success: true,
      data: {
        user: { ...req.user, onboardingCompleted: true },
      },
    });
  } catch (error) {
    return next(error);
  }
});

// ===== Mobile authentication endpoints (JSON bearer tokens, no cookies) =====

router.post('/login-mobile', mobileLoginRateLimiter, async (req, res, next) => {
  if (
    !isRecord(req.body) ||
    typeof req.body.email !== 'string' ||
    typeof req.body.password !== 'string'
  ) {
    return invalidInput(res, 'Email and password are required');
  }

  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) {
    return invalidCredentials(res);
  }
  if (Buffer.byteLength(req.body.password, 'utf8') > 72) {
    return invalidCredentials(res);
  }

  const deviceId = req.body.deviceId || 'default';

  try {
    const user = await User.findOne({ email }).select('+password');
    if (
      !user ||
      !(await bcrypt.compare(req.body.password, user.password)) ||
      ['suspended', 'deleted'].includes(user.accountStatus)
    ) {
      return invalidCredentials(res);
    }

    const accessToken = issueMobileAccessToken(user);
    const familyId = crypto.randomBytes(16).toString('hex');
    const refreshToken = await issueMobileRefreshToken(user, deviceId, familyId);

    // Revoke only the previous refresh token for this same device (single session per device).
    // Other devices' sessions remain valid.
    await revokeAllMobileRefreshTokensForDevice(user._id.toString(), deviceId);
    // Re-create the new refresh token after the revocation cleared it.
    await RefreshToken.create({
      tokenHash: hashToken(refreshToken),
      userId: user._id.toString(),
      deviceId,
      familyId,
      expiresAt: new Date(Date.now() + MOBILE_REFRESH_EXPIRY_MS),
      revoked: false,
      consumed: false,
    });

    return res.json({
      success: true,
      data: {
        user: safeUser(user),
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/register-mobile', mobileRegistrationRateLimiter, async (req, res, next) => {
  if (!isRecord(req.body)) {
    return invalidInput(res, 'A JSON object with name, email, and password is required');
  }

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  if (
    !name ||
    name.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(name) ||
    !validEmail(email) ||
    !validPassword(password)
  ) {
    return invalidInput(
      res,
      'Provide a valid name, email, and password (8-72 UTF-8 bytes)',
    );
  }

  try {
    const user = await User.create({
      name,
      email,
      password,
      onboardingCompleted: true,
    });

    const familyId = crypto.randomBytes(16).toString('hex');
    const deviceId = req.body.deviceId || 'default';
    const accessToken = issueMobileAccessToken(user);
    const refreshToken = await issueMobileRefreshToken(user, deviceId, familyId);

    return res.status(201).json({
      success: true,
      data: {
        user: safeUser(user),
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    if (isEmailDuplicateKey(error)) {
      return emailAlreadyRegistered(res);
    }
    return next(error);
  }
});

router.post('/refresh-token', mobileRefreshRateLimiter, async (req, res, next) => {
  if (
    !isRecord(req.body) ||
    typeof req.body.refreshToken !== 'string'
  ) {
    return invalidInput(res, 'Refresh token is required');
  }

  const record = await verifyMobileRefreshToken(req.body.refreshToken);
  if (!record) {
    // Token not found as valid. Check if it was already consumed (reuse/theft).
    const consumedRecord = await findMobileRefreshTokenByHash(hashToken(req.body.refreshToken));
    if (consumedRecord && consumedRecord.consumed) {
      // Reuse detected: revoke the entire token family, even for active users.
      await revokeTokenFamily(consumedRecord.familyId);
    }
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Invalid or expired refresh token',
      },
    });
  }

  try {
    const user = await User.findById(record.userId);
    if (!user || ['suspended', 'deleted'].includes(user.accountStatus)) {
      await consumeMobileRefreshToken(req.body.refreshToken);
      // Reuse detection: revoke the entire token family if a suspended/deleted
      // user attempts to reuse a refresh token.
      await revokeTokenFamily(record.familyId);
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_REFRESH_TOKEN',
          message: 'Invalid or expired refresh token',
        },
      });
    }

    // Rotation: consume old token atomically, issue new pair with same familyId.
    const consumed = await consumeMobileRefreshToken(req.body.refreshToken);
    if (!consumed) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_REFRESH_TOKEN',
          message: 'Invalid or expired refresh token',
        },
      });
    }
    const accessToken = issueMobileAccessToken(user);
    const newRefreshToken = await issueMobileRefreshToken(user, record.deviceId, record.familyId);

    return res.json({
      success: true,
      data: {
        user: safeUser(user),
        accessToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout-mobile', mobileLoginRateLimiter, async (req, res, next) => {
  if (
    !isRecord(req.body) ||
    typeof req.body.refreshToken !== 'string'
  ) {
    return invalidInput(res, 'Refresh token is required');
  }

  // Revoke only this specific refresh token server-side.
  await revokeMobileRefreshToken(req.body.refreshToken);

  return res.json({
    success: true,
    data: { loggedOut: true },
  });
});

module.exports = router;
