const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const config = require('../config/env');
const User = require('../models/User');

const unsafeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Short-lived in-memory cache for authenticated user lookups. JWTs expire in
// 1 hour, so a 1-minute cache avoids repeated MongoDB round-trips during
// normal navigation while still picking up account status changes quickly.
const USER_CACHE_TTL_MS = 60 * 1000;
const userCache = new Map(); // userId => { user, expiresAt }

function unauthorized(res, message) {
  return res.status(401).json({
    success: false,
    error: {
      code: 'UNAUTHORIZED',
      message,
    },
  });
}

function forbidden(res) {
  return res.status(403).json({
    success: false,
    error: {
      code: 'CSRF_CHECK_FAILED',
      message: 'Request origin is not allowed',
    },
  });
}

function getCookieValue(req, name) {
  const cookieHeader = req.get('cookie');
  if (!cookieHeader) return null;

  for (const cookie of cookieHeader.split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) continue;

    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function buildReqUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    accountStatus: user.accountStatus || 'active',
    onboardingCompleted: user.onboardingCompleted !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function authenticate(req, res, next) {
  const authStart = Date.now();
  const requestId = req.headers['x-request-id'] || String(authStart);
  let cacheHit = false;
  let mongoMs = 0;

  const authorization = req.get('authorization');
  const match = authorization && authorization.match(/^Bearer\s+(\S+)$/i);
  let token;
  let authenticatedByCookie = false;

  if (authorization) {
    if (!match) return unauthorized(res, 'Authentication is required');
    token = match[1];
  } else {
    token = getCookieValue(req, 'fleetcareAccessToken');
    authenticatedByCookie = Boolean(token);
    if (!token) return unauthorized(res, 'Authentication is required');
  }

  if (
    authenticatedByCookie &&
    unsafeMethods.has(req.method) &&
    !config.isAllowedFrontendOrigin(req.get('origin'))
  ) {
    return forbidden(res);
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'fleetcare-api',
      audience: 'fleetcare-client',
    });
  } catch {
    return unauthorized(res, 'Invalid or expired authentication token');
  }

  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    !mongoose.isValidObjectId(payload.sub)
  ) {
    return unauthorized(res, 'Invalid or expired authentication token');
  }

  const userId = payload.sub;
  const now = Date.now();

  try {
    // Serve from in-memory cache when fresh, avoiding a MongoDB round-trip
    // on every protected navigation after the user has already been validated.
    const cached = userCache.get(userId);
    if (cached && cached.expiresAt > now) {
      cacheHit = true;
      req.user = cached.user;
      const totalMs = Date.now() - authStart;
      console.log(
        JSON.stringify({
          event: 'auth_session_cached',
          requestId,
          cacheHit: true,
          totalMs,
        }),
      );
      return next();
    }

    const mongoStart = Date.now();
    const user = await User.findById(userId);
    mongoMs = Date.now() - mongoStart;
    if (!user || ['suspended', 'deleted'].includes(user.accountStatus)) {
      return unauthorized(res, 'Invalid or expired authentication token');
    }

    // Cache the validated user (overwriting any stale cache entry).
    req.user = buildReqUser(user);
    userCache.set(userId, { user: req.user, expiresAt: now + USER_CACHE_TTL_MS });

    const totalMs = Date.now() - authStart;
    console.log(
      JSON.stringify({
        event: 'auth_session_validated',
        requestId,
        cacheHit: false,
        mongoMs,
        totalMs,
      }),
    );
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Clear the cached user for a given userId (called on logout, role change,
 * suspension, etc.).
 */
function clearUserCache(userId) {
  userCache.delete(userId);
}

module.exports = authenticate;
module.exports.clearUserCache = clearUserCache;
