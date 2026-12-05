const mongoose = require('mongoose');
const AdminAuditLog = require('../models/AdminAuditLog');
const AdminState = require('../models/AdminState');
const User = require('../models/User');
const Part = require('../models/Part');
const Vehicle = require('../models/Vehicle');

const replicaSetRequiredMessage =
  'Admin changes require MongoDB replica-set transaction support. Configure MongoDB as a replica set and retry.';

function isReplicaSetRequiredError(error) {
  return error?.code === 20 &&
    error?.codeName === 'IllegalOperation' &&
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(error.message || '');
}

async function runAdminTransaction(operation) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      await AdminState.updateOne(
        { _id: 'admin-mutations' },
        { $inc: { revision: 1 } },
        { upsert: true, session },
      );
      result = await operation(session);
    });
    return result;
  } catch (error) {
    if (isReplicaSetRequiredError(error)) {
      const replicaSetError = new Error(replicaSetRequiredMessage);
      replicaSetError.statusCode = 503;
      replicaSetError.code = 'MONGODB_REPLICA_SET_REQUIRED';
      replicaSetError.cause = error;
      throw replicaSetError;
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Build a human-readable summary for an admin audit action.
 * Includes actor display name, action, affected record name, human-readable ID,
 * previous value, new value, and timestamp context.
 *
 * @param {Object} params
 * @param {string} params.administratorId - Admin user ObjectId.
 * @param {string} params.action - Action identifier (e.g. 'part.stock_adjusted').
 * @param {string} params.recordType - 'Part' | 'User' | etc.
 * @param {ObjectId} params.recordId - The record's MongoDB ObjectId.
 * @param {any} params.previousValue - Previous value(s).
 * @param {any} params.newValue - New value(s).
 * @param {string} [params.reason] - Optional reason.
 * @returns {Promise<string>} Human-readable summary string.
 */
async function buildAuditSummary({
  administratorId,
  action,
  recordType,
  recordId,
  previousValue,
  newValue,
  reason,
}) {
  let actorName = 'Administrator';
  try {
    const admin = await User.findById(administratorId).select('name').lean();
    if (admin) actorName = admin.name;
  } catch {
    // Ignore lookup errors; fall back to generic label.
  }

  let recordName = recordType;
  let humanId = recordId.toString();

  try {
    if (recordType === 'Part') {
      const part = await Part.findById(recordId).select('name partId partNumber').lean();
      if (part) {
        recordName = part.name;
        humanId = part.partId || part.partNumber || recordId.toString();
      }
    } else if (recordType === 'User') {
      const user = await User.findById(recordId).select('name email').lean();
      if (user) {
        recordName = user.name;
        humanId = user.email;
      }
    } else if (recordType === 'Vehicle') {
      const vehicle = await Vehicle.findById(recordId).select('vehicleName vehicleId registrationNumber').lean();
      if (vehicle) {
        recordName = vehicle.vehicleName;
        humanId = vehicle.vehicleId || vehicle.registrationNumber || recordId.toString();
      }
    }
  } catch {
    // Ignore lookup errors; fall back to raw identifiers.
  }

  const timestamp = new Date().toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  let summary = `${actorName} ${formatAction(action)} ${recordName} (${humanId})`;

  if (previousValue !== null && previousValue !== undefined && newValue !== null && newValue !== undefined) {
    const prevStr = formatValue(previousValue);
    const newStr = formatValue(newValue);
    summary += `: ${prevStr} → ${newStr}`;
  } else if (newValue !== null && newValue !== undefined) {
    summary += `: ${formatValue(newValue)}`;
  }

  if (reason) {
    summary += ` (Reason: ${reason})`;
  }

  summary += ` · ${timestamp}`;
  return summary;
}

function formatAction(action) {
  const actionLabels = {
    'part.created': 'created',
    'part.updated': 'updated',
    'part.deleted': 'archived',
    'part.stock_adjusted': 'adjusted stock on',
    'user.role_changed': 'changed the role of',
    'user.suspended': 'suspended',
    'user.activated': 'activated',
    'user.deleted': 'deleted',
  };
  return actionLabels[action] || action;
}

function formatValue(value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return '—';
    return entries.map(([k, v]) => `${k}: ${v}`).join(', ');
  }
  return String(value);
}

async function recordAdminAction(session, values) {
  let summary = '';
  try {
    summary = await buildAuditSummary({
      administratorId: values.administrator,
      action: values.action,
      recordType: values.recordType,
      recordId: values.recordId,
      previousValue: values.previousValue,
      newValue: values.newValue,
      reason: values.reason,
    });
  } catch {
    // Summary generation failure must not block audit recording.
    summary = '';
  }

  const [record] = await AdminAuditLog.create([
    { ...values, summary },
  ], { session });
  return record;
}

module.exports = { recordAdminAction, runAdminTransaction, buildAuditSummary };
