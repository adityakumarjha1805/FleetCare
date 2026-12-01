const mongoose = require('mongoose');
const AdminAuditLog = require('../models/AdminAuditLog');
const AdminState = require('../models/AdminState');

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

async function recordAdminAction(session, values) {
  const [record] = await AdminAuditLog.create([values], { session });
  return record;
}

module.exports = { recordAdminAction, runAdminTransaction };
