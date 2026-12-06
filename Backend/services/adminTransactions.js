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

function withOptionalSession(query, session) {
  if (!query || !session || typeof query.session !== 'function') {
    return query;
  }
  return query.session(session);
}

function withOptionalSelect(query, fields) {
  if (!query || typeof query.select !== 'function') {
    return query;
  }
  return query.select(fields);
}

function isObjectIdLike(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

const PART_DIFF_FIELDS = ['name', 'sku', 'category', 'price', 'status', 'description'];

function summarizePartChanges(previousValue, newValue) {
  if (!previousValue || !newValue || typeof previousValue !== 'object' || typeof newValue !== 'object') {
    return '';
  }
  const changes = [];
  for (const field of PART_DIFF_FIELDS) {
    if (previousValue[field] !== undefined && newValue[field] !== undefined && previousValue[field] !== newValue[field]) {
      changes.push(`${field}: ${previousValue[field]} → ${newValue[field]}`);
    }
  }
  return changes.length ? ` (${changes.join(', ')})` : '';
}

/**
 * Build a human-readable summary for an admin audit action.
 *
 * @param {Object} params
 * @param {string} params.administratorId - Admin user ObjectId.
 * @param {string} params.action - Action identifier (e.g. 'part.stock_adjusted').
 * @param {string} params.recordType - 'Part' | 'User' | 'Vehicle' | etc.
 * @param {ObjectId} params.recordId - The record's MongoDB ObjectId.
 * @param {string} [params.recordName] - Pre-resolved human-friendly name of the target record.
 * @param {string} [params.humanReadableId] - Pre-resolved human-readable ID.
 * @param {any} params.previousValue - Previous value(s).
 * @param {any} params.newValue - New value(s).
 * @param {string} [params.reason] - Optional reason.
 * @param {import('mongoose').ClientSession} [params.session] - Optional MongoDB session.
 * @returns {Promise<string>} Human-readable summary string.
 */
async function buildAuditSummary({
  administratorId,
  action,
  recordType,
  recordId,
  recordName: explicitRecordName,
  humanReadableId: explicitHumanId,
  previousValue,
  newValue,
  reason,
  session,
}) {
  let actorName = 'Administrator';
  try {
    const admin = await withOptionalSelect(
      withOptionalSession(User.findById(administratorId), session),
      'name',
    );
    if (admin?.name) actorName = admin.name;
  } catch {
    // Ignore lookup errors; fall back to generic label.
  }

  let recordName = explicitRecordName || '';
  let humanId = explicitHumanId && !isObjectIdLike(explicitHumanId) ? explicitHumanId : '';

  if (!recordName || !humanId) {
    try {
      if (recordType === 'Part') {
        const part = await withOptionalSelect(
          withOptionalSession(Part.findById(recordId), session),
          'name partId partNumber',
        );
        if (part) {
          recordName = recordName || part.name;
          humanId = humanId || part.partId || part.partNumber || '';
        }
      } else if (recordType === 'User') {
        const user = await withOptionalSelect(
          withOptionalSession(User.findById(recordId), session),
          'name email',
        );
        if (user) {
          recordName = recordName || user.name;
          humanId = humanId || user.email || '';
        }
      } else if (recordType === 'Vehicle') {
        const vehicle = await withOptionalSelect(
          withOptionalSession(Vehicle.findById(recordId), session),
          'vehicleName vehicleId registrationNumber',
        );
        if (vehicle) {
          recordName = recordName || vehicle.vehicleName;
          humanId = humanId || vehicle.vehicleId || vehicle.registrationNumber || '';
        }
      }
    } catch {
      // Ignore lookup errors; fall back to safe labels below.
    }
  }

  if (!recordName) {
    recordName = newValue?.name || previousValue?.name || humanId || recordType;
  }

  switch (action) {
    case 'part.created':
      return `${actorName} added ${recordName} to inventory`;
    case 'part.updated':
      return `${actorName} updated ${recordName}${summarizePartChanges(previousValue, newValue)}`;
    case 'part.deleted':
      return `${actorName} archived ${recordName} from active inventory`;
    case 'part.stock_adjusted': {
      const prevQty = previousValue?.stockQuantity;
      const nextQty = newValue?.stockQuantity;
      if (prevQty !== undefined && nextQty !== undefined) {
        return `${actorName} updated ${recordName} stock: ${prevQty} → ${nextQty} units`;
      }
      return `${actorName} updated ${recordName} stock`;
    }
    case 'user.role_changed':
      return `${actorName} changed ${recordName}'s role: ${previousValue?.role ?? '—'} → ${newValue?.role ?? '—'}`;
    case 'user.suspended':
      return `${actorName} suspended ${recordName}'s account`;
    case 'user.activated':
      return `${actorName} activated ${recordName}'s account`;
    case 'user.deleted': {
      const verb = newValue?.mode === 'permanent' ? 'permanently deleted' : 'archived';
      return `${actorName} ${verb} ${recordName}'s account`;
    }
    default: {
      let summary = `${actorName} ${formatAction(action)} ${recordName}`;
      if (reason) summary += ` (${reason})`;
      return summary;
    }
  }
}

function formatAction(action) {
  const actionLabels = {
    'part.created': 'created',
    'part.updated': 'updated',
    'part.deleted': 'archived',
    'part.stock_adjusted': 'updated stock on',
    'user.role_changed': 'changed the role of',
    'user.suspended': 'suspended',
    'user.activated': 'activated',
    'user.deleted': 'deleted',
  };
  return actionLabels[action] || action;
}

async function recordAdminAction(session, values) {
  const { recordName, ...auditValues } = values;
  let summary = '';
  try {
    summary = await buildAuditSummary({
      administratorId: auditValues.administrator,
      action: auditValues.action,
      recordType: auditValues.recordType,
      recordId: auditValues.recordId,
      recordName,
      humanReadableId: auditValues.humanReadableId,
      previousValue: auditValues.previousValue,
      newValue: auditValues.newValue,
      reason: auditValues.reason,
      session,
    });
  } catch {
    // Summary generation failure must not block audit recording.
    summary = '';
  }

  const [record] = await AdminAuditLog.create([
    { ...auditValues, summary },
  ], { session });
  return record;
}

module.exports = { recordAdminAction, runAdminTransaction, buildAuditSummary };
