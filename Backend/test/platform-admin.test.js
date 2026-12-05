const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { after, before, test } = require('node:test');

process.env.JWT_SECRET = 'fleetcare-platform-admin-tests-secret-32';

const app = require('../app');
const config = require('../config/env');
const User = require('../models/User');
const Part = require('../models/Part');
const AdminAuditLog = require('../models/AdminAuditLog');
const AdminState = require('../models/AdminState');
const Vehicle = require('../models/Vehicle');
const DiagnosticRecord = require('../models/DiagnosticRecord');
const MaintenanceRecord = require('../models/MaintenanceRecord');
const ServiceRequest = require('../models/ServiceRequest');
const PartsRequest = require('../models/PartsRequest');
const Notification = require('../models/Notification');
const Organization = require('../models/Organization');
const Counter = require('../models/Counter');

const admins = [
  { _id: new mongoose.Types.ObjectId(), name: 'Admin One', email: 'admin1@example.test', role: 'admin', accountStatus: 'active', createdAt: new Date() },
  { _id: new mongoose.Types.ObjectId(), name: 'Admin Two', email: 'admin2@example.test', role: 'admin', accountStatus: 'active', createdAt: new Date() },
  { _id: new mongoose.Types.ObjectId(), name: 'Admin Three', email: 'admin3@example.test', role: 'admin', accountStatus: 'active', createdAt: new Date() },
];
const users = new Map(admins.map((user) => [user._id.toString(), user]));
const parts = new Map();
const counters = new Map();
const auditRecords = [];
const relatedRecords = new Map();
const originals = {};
let server;
let baseUrl;
let sequence = 0;

function id() {
  return new mongoose.Types.ObjectId();
}

function compareId(left, right) {
  return left?.toString() === right?.toString();
}

function matches(document, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((candidate) => matches(document, candidate));
    if (key === '$and') return expected.every((candidate) => matches(document, candidate));
    const actual = document[key];
    if (expected instanceof mongoose.Types.ObjectId) return compareId(actual, expected);
    if (expected instanceof RegExp) return expected.test(String(actual || ''));
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      return Object.entries(expected).every(([operator, value]) => {
        switch (operator) {
          case '$ne': return value instanceof RegExp ? !value.test(String(actual || '')) : !compareId(actual, value);
          case '$nin': return !value.some((candidate) => compareId(actual, candidate));
          case '$in': return value.some((candidate) => compareId(actual, candidate));
          case '$gte': return actual >= value;
          case '$lte': return actual <= value;
          case '$gt': return actual > value;
          default: return false;
        }
      });
    }
    return expected instanceof RegExp
      ? expected.test(String(actual || ''))
      : compareId(actual, expected);
  });
}

function applyUpdate(document, update) {
  Object.assign(document, update.$set || {});
  for (const [field, amount] of Object.entries(update.$inc || {})) {
    document[field] = (document[field] || 0) + amount;
  }
  for (const field of Object.keys(update.$unset || {})) delete document[field];
  document.updatedAt = new Date();
  return document;
}

function query(value) {
  const state = { value };
  const chain = {
    session() { return this; },
    select() { return this; },
    sort(sortBy) {
      if (Array.isArray(state.value)) {
        const [field, direction] = Object.entries(sortBy)[0] || [];
        state.value = [...state.value].sort((a, b) => {
          const difference = new Date(a[field] || 0) - new Date(b[field] || 0);
          return direction < 0 ? -difference : difference;
        });
      }
      return this;
    },
    skip(count) {
      if (Array.isArray(state.value)) state.value = state.value.slice(count);
      return this;
    },
    limit(count) {
      if (Array.isArray(state.value)) state.value = state.value.slice(0, count);
      return this;
    },
    lean() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(state.value).then(resolve, reject);
    },
  };
  return chain;
}

function makeUser(name, role = 'user', status = 'active') {
  const user = {
    _id: id(),
    name,
    email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.test`,
    role,
    accountStatus: status,
    onboardingCompleted: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  users.set(user._id.toString(), user);
  return user;
}

function makePart(fields = {}) {
  const part = {
    _id: id(),
    name: 'Fleet oil filter',
    partNumber: `FILTER-${++sequence}`,
    category: 'Filters',
    description: 'High-efficiency oil filter',
    compatibility: ['Telfay truck'],
    stockQuantity: 0,
    price: 18.5,
    status: 'available',
    availability: 'out_of_stock',
    isArchived: false,
    isSampleCatalog: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...fields,
  };
  parts.set(part._id.toString(), part);
  return part;
}

function authHeaders(user) {
  const token = jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: user._id.toString(),
    issuer: 'fleetcare-api',
    audience: 'fleetcare-client',
  });
  return { Authorization: `Bearer ${token}` };
}

async function request(path, user, options = {}) {
  return fetch(`${baseUrl}/api${path}`, {
    ...options,
    headers: {
      ...authHeaders(user),
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

function setupRelationCounts() {
  for (const Model of [Vehicle, DiagnosticRecord, MaintenanceRecord, ServiceRequest, PartsRequest, Notification, Organization]) {
    Model.countDocuments = (filter = {}) => {
      const userId = filter.owner || filter.requestedBy || filter.recipient || filter.createdBy || filter.$or?.[0]?.requestedBy;
      const count = relatedRecords.get(userId?.toString()) || 0;
      return query(count);
    };
  }
}

before(async () => {
  originals.userFindById = User.findById;
  originals.userFind = User.find;
  originals.userFindOneAndUpdate = User.findOneAndUpdate;
  originals.userUpdateOne = User.updateOne;
  originals.userDeleteOne = User.deleteOne;
  originals.userCountDocuments = User.countDocuments;
  originals.partFindOne = Part.findOne;
  originals.partFind = Part.find;
  originals.partFindOneAndUpdate = Part.findOneAndUpdate;
  originals.partCreate = Part.create;
  originals.partCountDocuments = Part.countDocuments;
  originals.partAggregate = Part.aggregate;
  originals.auditCreate = AdminAuditLog.create;
  originals.auditFind = AdminAuditLog.find;
  originals.auditCountDocuments = AdminAuditLog.countDocuments;
  originals.adminStateUpdateOne = AdminState.updateOne;
  originals.counterFindOneAndUpdate = Counter.findOneAndUpdate;
  originals.startSession = mongoose.startSession;

  const regularUser = makeUser('Regular User');
  const relatedUser = makeUser('History User');
  const deletableUser = makeUser('No Records User');
  relatedRecords.set(relatedUser._id.toString(), 2);
  makePart({ stockQuantity: 0 });

  User.findById = (userId) => query(users.get(userId.toString()) || null);
  User.find = (filter = {}) => query([...users.values()].filter((user) => matches(user, filter)));
  User.countDocuments = (filter = {}) => query([...users.values()].filter((user) => matches(user, filter)).length);
  User.findOneAndUpdate = async (filter, update) => {
    const user = [...users.values()].find((candidate) => matches(candidate, filter));
    return user ? applyUpdate(user, update) : null;
  };
  User.updateOne = async (filter, update) => {
    const user = [...users.values()].find((candidate) => matches(candidate, filter));
    if (!user) return { matchedCount: 0 };
    applyUpdate(user, update);
    return { matchedCount: 1 };
  };
  User.deleteOne = async ({ _id }) => ({ deletedCount: users.delete(_id.toString()) ? 1 : 0 });

  Part.findOne = (filter = {}) => query([...parts.values()].find((part) => matches(part, filter)) || null);
  Part.find = (filter = {}) => query([...parts.values()].filter((part) => matches(part, filter)));
  Part.countDocuments = (filter = {}) => query([...parts.values()].filter((part) => matches(part, filter)).length);
  Part.aggregate = async () => [{
    quantity: [...parts.values()].filter((part) => part.isArchived !== true)
      .reduce((total, part) => total + part.stockQuantity, 0),
  }];
  Part.create = async (documents) => documents.map((fields) => {
    const created = makePart(fields);
    return created;
  });
  Part.findOneAndUpdate = async (filter, update) => {
    const part = [...parts.values()].find((candidate) => matches(candidate, filter));
    return part ? applyUpdate(part, update) : null;
  };

  AdminAuditLog.create = async (documents) => {
    const created = documents.map((record) => ({
      ...record,
      _id: id(),
      createdAt: new Date(),
    }));
    auditRecords.push(...created);
    return created;
  };
  AdminAuditLog.find = (filter = {}) => query(auditRecords.filter((record) => matches(record, filter)));
  AdminAuditLog.countDocuments = (filter = {}) => query(auditRecords.filter((record) => matches(record, filter)).length);
  AdminState.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });
  Counter.findOneAndUpdate = async (filter, update, options = {}) => {
    const counterId = filter._id;
    let counter = counters.get(counterId);
    if (!counter && options.upsert) {
      counter = { _id: counterId, seq: 0 };
      counters.set(counterId, counter);
    }
    if (!counter) return null;
    counter.seq += update.$inc?.seq || 0;
    return { ...counter };
  };
  mongoose.startSession = async () => ({
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  });
  setupRelationCounts();

  users.regular = regularUser;
  users.related = relatedUser;
  users.deletable = deletableUser;
  server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, () => resolve(listeningServer));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findById = originals.userFindById;
  User.find = originals.userFind;
  User.findOneAndUpdate = originals.userFindOneAndUpdate;
  User.updateOne = originals.userUpdateOne;
  User.deleteOne = originals.userDeleteOne;
  User.countDocuments = originals.userCountDocuments;
  Part.findOne = originals.partFindOne;
  Part.find = originals.partFind;
  Part.findOneAndUpdate = originals.partFindOneAndUpdate;
  Part.create = originals.partCreate;
  Part.countDocuments = originals.partCountDocuments;
  Part.aggregate = originals.partAggregate;
  AdminAuditLog.create = originals.auditCreate;
  AdminAuditLog.find = originals.auditFind;
  AdminAuditLog.countDocuments = originals.auditCountDocuments;
  AdminState.updateOne = originals.adminStateUpdateOne;
  Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
  mongoose.startSession = originals.startSession;
  for (const [Model, method] of [
    [Vehicle, 'countDocuments'],
    [DiagnosticRecord, 'countDocuments'],
    [MaintenanceRecord, 'countDocuments'],
    [ServiceRequest, 'countDocuments'],
    [PartsRequest, 'countDocuments'],
    [Notification, 'countDocuments'],
    [Organization, 'countDocuments'],
  ]) {
    delete Model[method];
  }
  await new Promise((resolve) => server.close(resolve));
});

test('admin dashboards report live records and management routes require admin authorization', async () => {
  const summaryResponse = await request('/admin/summary', admins[0]);
  const summaryBody = await summaryResponse.json();
  assert.equal(summaryResponse.status, 200);
  assert.equal(summaryBody.data.users, users.size);
  assert.equal(summaryBody.data.activeUsers, users.size);
  assert.equal(summaryBody.data.totalParts, parts.size);
  assert.equal(summaryBody.data.availableStock, 0);

  const userList = await request('/admin/users?q=Regular&role=user&status=active', admins[0]);
  assert.equal(userList.status, 200);
  assert.equal((await userList.json()).data.users[0].email, users.regular.email);

  for (const [path, options] of [
    ['/admin/parts', {}],
    [`/admin/users/${users.regular._id}/role`, { method: 'PATCH', body: { role: 'admin' } }],
    [`/admin/users/${users.regular._id}/status`, { method: 'PATCH', body: { status: 'suspended', reason: 'test' } }],
    [`/admin/users/${users.regular._id}`, { method: 'DELETE', body: { mode: 'archive', confirmEmail: users.regular.email, reason: 'test' } }],
  ]) {
    const response = await request(path, users.regular, options);
    assert.equal(response.status, 403, `${path} should reject normal users`);
  }
});

test('admins create, update, and archive parts with an audit record for each change', async () => {
  const create = await request('/admin/parts', admins[0], {
    method: 'POST',
    body: {
      name: 'Brake pad set',
      sku: 'BP-100',
      description: 'Heavy duty pad set',
      category: 'Brakes',
      compatibility: ['Truck A', 'Truck B'],
      price: 79.95,
      status: 'available',
    },
  });
  const createdBody = await create.json();
  assert.equal(create.status, 201);
  const part = createdBody.data.part;
  assert.equal(part.stockQuantity, 0);
  assert.equal(part.sku, 'BP-100');

  const update = await request(`/admin/parts/${part.id}`, admins[0], {
    method: 'PATCH',
    body: { sku: 'BP-101', description: 'Updated brake pad set', price: 82.5 },
  });
  assert.equal(update.status, 200);
  assert.equal((await update.json()).data.part.sku, 'BP-101');

  const remove = await request(`/admin/parts/${part.id}`, admins[0], {
    method: 'DELETE',
    body: { reason: 'Supplier discontinued this part' },
  });
  assert.equal(remove.status, 200);
  assert.equal((await remove.json()).data.part.isArchived, true);
  assert.equal((await request('/admin/parts', admins[0])).status, 200);

  const partActions = auditRecords.filter((record) => record.recordId.toString() === part.id);
  assert.deepEqual(partActions.map((record) => record.action), ['part.created', 'part.updated', 'part.deleted']);
  assert.equal(partActions[1].previousValue.sku, 'BP-100');
  assert.equal(partActions[2].reason, 'Supplier discontinued this part');
});

test('stock adjustments are validated, atomic, reasoned, and fully audited', async () => {
  const part = makePart({ stockQuantity: 4 });
  const initialAuditCount = auditRecords.length;
  const unauthorized = await request(`/admin/parts/${part._id}/stock`, users.regular, {
    method: 'PATCH',
    body: { operation: 'increase', quantity: 3, reason: 'Unauthorized attempt' },
  });
  assert.equal(unauthorized.status, 403);
  assert.equal(part.stockQuantity, 4);
  assert.equal(auditRecords.length, initialAuditCount);

  const increase = await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'increase', quantity: 3, reason: 'Received shipment' },
  });
  assert.equal(increase.status, 200);
  assert.deepEqual((await increase.json()).data.adjustment, {
    operation: 'increase',
    previousQuantity: 4,
    newQuantity: 7,
    reason: 'Received shipment',
  });

  const decrease = await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'decrease', quantity: 2, reason: 'Issued to maintenance' },
  });
  assert.equal(decrease.status, 200);
  assert.equal((await decrease.json()).data.part.stockQuantity, 5);

  const setExact = await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'set', quantity: 8, expectedQuantity: 5, reason: 'Cycle count correction' },
  });
  assert.equal(setExact.status, 200);
  assert.equal((await setExact.json()).data.adjustment.previousQuantity, 5);

  const invalid = await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'set', quantity: -1, expectedQuantity: 8, reason: 'Invalid count' },
  });
  assert.equal(invalid.status, 400);
  assert.equal(part.stockQuantity, 8);

  const fractional = await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'increase', quantity: 1.5, reason: 'Invalid count' },
  });
  assert.equal(fractional.status, 400);
  assert.equal(part.stockQuantity, 8);

  const missingReason = await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'increase', quantity: 1 },
  });
  assert.equal(missingReason.status, 400);
  assert.equal(auditRecords.length, initialAuditCount + 3);

  await request(`/admin/parts/${part._id}/stock`, admins[0], {
    method: 'PATCH',
    body: { operation: 'set', quantity: 5, expectedQuantity: 8, reason: 'Reset for concurrency check' },
  });
  const concurrent = await Promise.all([
    request(`/admin/parts/${part._id}/stock`, admins[0], {
      method: 'PATCH',
      body: { operation: 'decrease', quantity: 4, reason: 'Concurrent issue A' },
    }),
    request(`/admin/parts/${part._id}/stock`, admins[1], {
      method: 'PATCH',
      body: { operation: 'decrease', quantity: 4, reason: 'Concurrent issue B' },
    }),
  ]);
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [200, 409]);
  assert.equal(part.stockQuantity, 1);
  assert.equal(auditRecords.filter((record) => record.action === 'part.stock_adjusted').length, 5);
});

test('stock adjustment explains when MongoDB transaction support is unavailable', async () => {
  const part = makePart({ stockQuantity: 4 });
  const initialAuditCount = auditRecords.length;
  const originalStartSession = mongoose.startSession;
  const originalConsoleError = console.error;
  mongoose.startSession = async () => ({
    withTransaction: async () => {
      const error = new Error('Transaction numbers are only allowed on a replica set member or mongos');
      error.code = 20;
      error.codeName = 'IllegalOperation';
      throw error;
    },
    endSession: async () => {},
  });
  console.error = () => {};

  try {
    const response = await request(`/admin/parts/${part._id}/stock`, admins[0], {
      method: 'PATCH',
      body: { operation: 'increase', quantity: 3, reason: 'Received shipment' },
    });
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.error.code, 'MONGODB_REPLICA_SET_REQUIRED');
    assert.match(body.error.message, /replica-set transaction support/);
    assert.equal(part.stockQuantity, 4);
    assert.equal(auditRecords.length, initialAuditCount);
  } finally {
    mongoose.startSession = originalStartSession;
    console.error = originalConsoleError;
  }
});

test('user role and account status changes are audited and immediately invalidate suspended sessions', async () => {
  const user = users.regular;
  const roleChange = await request(`/admin/users/${user._id}/role`, admins[0], {
    method: 'PATCH',
    body: { role: 'admin', reason: 'Promoted to platform administrator' },
  });
  assert.equal(roleChange.status, 200);
  assert.equal((await roleChange.json()).data.user.role, 'admin');

  const suspend = await request(`/admin/users/${user._id}/status`, admins[0], {
    method: 'PATCH',
    body: { status: 'suspended', reason: 'Security review' },
  });
  assert.equal(suspend.status, 200);
  assert.equal((await suspend.json()).data.user.accountStatus, 'suspended');
  assert.equal((await request('/admin/summary', user)).status, 401);

  const activate = await request(`/admin/users/${user._id}/status`, admins[0], {
    method: 'PATCH',
    body: { status: 'active' },
  });
  assert.equal(activate.status, 200);
  assert.equal((await request('/admin/summary', user)).status, 200);

  const userActions = auditRecords.filter((record) => compareId(record.recordId, user._id));
  assert.deepEqual(userActions.map((record) => record.action), [
    'user.role_changed',
    'user.suspended',
    'user.activated',
  ]);
  user.role = 'user';
});

test('user deletion requires explicit confirmation, protects self, preserves linked history, and audits deletion', async () => {
  const selfDelete = await request(`/admin/users/${admins[0]._id}`, admins[0], {
    method: 'DELETE',
    body: { mode: 'archive', confirmEmail: admins[0].email, reason: 'mistake' },
  });
  assert.equal(selfDelete.status, 403);

  const mismatchedConfirmation = await request(`/admin/users/${users.related._id}`, admins[0], {
    method: 'DELETE',
    body: { mode: 'archive', confirmEmail: 'wrong@example.test', reason: 'Remove account' },
  });
  assert.equal(mismatchedConfirmation.status, 400);

  const permanentWithHistory = await request(`/admin/users/${users.related._id}`, admins[0], {
    method: 'DELETE',
    body: { mode: 'permanent', confirmEmail: users.related.email, reason: 'Remove account' },
  });
  assert.equal(permanentWithHistory.status, 409);

  const archive = await request(`/admin/users/${users.related._id}`, admins[0], {
    method: 'DELETE',
    body: { mode: 'archive', confirmEmail: users.related.email, reason: 'Preserve service history' },
  });
  assert.equal(archive.status, 200);
  assert.equal(users.related.accountStatus, 'deleted');
  assert.equal((await request('/admin/summary', users.related)).status, 401);
  assert.equal(auditRecords.at(-1).action, 'user.deleted');
  assert.equal(auditRecords.at(-1).reason, 'Preserve service history');

  const permanent = await request(`/admin/users/${users.deletable._id}`, admins[0], {
    method: 'DELETE',
    body: { mode: 'permanent', confirmEmail: users.deletable.email, reason: 'No linked data' },
  });
  assert.equal(permanent.status, 200);
  assert.equal(users.has(users.deletable._id.toString()), false);
});

test('administrator management preserves an active admin and audit history is read-only', async () => {
  admins[0].accountStatus = 'suspended';
  const demoteOneAdmin = await request(`/admin/users/${admins[2]._id}/role`, admins[1], {
    method: 'PATCH',
    body: { role: 'user' },
  });
  assert.equal(demoteOneAdmin.status, 200);
  assert.equal([...users.values()].filter((user) => user.role === 'admin' && user.accountStatus === 'active').length, 1);

  const selfDemoteRemainingAdmin = await request(`/admin/users/${admins[1]._id}/role`, admins[1], {
    method: 'PATCH',
    body: { role: 'user' },
  });
  assert.equal(selfDemoteRemainingAdmin.status, 403);

  const activity = await request('/admin/activity', admins[1]);
  const body = await activity.json();
  assert.equal(activity.status, 200);
  assert.ok(body.data.total > 0);
  const forbiddenMutation = await request('/admin/activity', admins[1], {
    method: 'DELETE',
    body: {},
  });
  assert.equal(forbiddenMutation.status, 404);
});
