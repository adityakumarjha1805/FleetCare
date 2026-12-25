const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const config = require('../config/env');
const User = require('../models/User');

function unauthorized(res, message) {
  return res.status(401).json({
    success: false,
    error: {
      code: 'UNAUTHORIZED',
      message,
    },
  });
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

async function mobileAuthenticate(req, res, next) {
  const authorization = req.get('authorization');
  const match = authorization && authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return unauthorized(res, 'Authentication is required');
  }

  const token = match[1];

  let payload;
  try {
    payload = jwt.verify(token, config.jwtMobileSecret, {
      algorithms: ['HS256'],
      issuer: 'fleetcare-api-mobile',
      audience: 'fleetcare-mobile-client',
    });
  } catch {
    return unauthorized(res, 'Invalid or expired authentication token');
  }

  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    !mongoose.isValidObjectId(payload.sub) ||
    payload.type !== 'access'
  ) {
    return unauthorized(res, 'Invalid or expired authentication token');
  }

  const userId = payload.sub;

  try {
    const user = await User.findById(userId);
    if (!user || ['suspended', 'deleted'].includes(user.accountStatus)) {
      return unauthorized(res, 'Invalid or expired authentication token');
    }

    req.user = buildReqUser(user);
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = mobileAuthenticate;
