const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { after, before, beforeEach, test } = require('node:test');

process.env.JWT_SECRET = 'fleetcare-human-id-audit-tests-secret-32';

const app = require('../app');
const config = require('../config/env');
const AdminAuditLog = require('../models/AdminAuditLog');
const AdminState = require('../models/AdminState');
const Counter = require('../models/Counter');
const MaintenanceRecord = require('../models/MaintenanceRecord');
const Part = require('../models/Part');
const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const { buildAuditSummary } = require('../services/adminTransactions');
const { generateHumanId } = require('../utils/humanId');

const adminId = new mongoose.Types.ObjectId();
const ownerId = new mongoose.Types.ObjectId();
const adminUser = {
  _id: adminId,
  name: 'Aditya Jha',
  email: 'aditya@telfay.example',
  role: 'admin',
  accountStatus: 'active',
};
const regularUser = {
  _id: ownerId,
  name: 'Fleet Driver',
  email: 'driver@telfay.example',
  role: 'user',
  accountStatus: 'active',
};

const counters = new Map();
const parts = new Map();
const vehicles = new Map();
const serviceRequests = new Map();
const maintenanceRecords = new Map();
const auditLogs = [];
const originals = {};
let server;
let baseUrl;

function authHeaders(user = adminUser) {
  const token = jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: user._id.toString(),
    issuer: 'fleetcare-api',
    audience: 'fleetcare-client',
    expiresIn: '1h',
  });
  return { Authorization: `Bearer ${token}` };
}

function query(value) {
  return {
    session() { return this; },
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

before(async () => {
  originals.counterFindOneAndUpdate = Counter.findOneAndUpdate;
  originals.userFindById = User.findById;
  originals.partFindById = Part.findById;
  originals.partFindOne = Part.findOne;
  originals.partFindOneAndUpdate = Part.findOneAndUpdate;
  originals.vehicleFindById = Vehicle.findById;
  originals.vehicleFind = Vehicle.find;
  originals.serviceRequestFind = ServiceRequest.find;
  originals.maintenanceFind = MaintenanceRecord.find;
  originals.auditCreate = AdminAuditLog.create;
  originals.auditFind = AdminAuditLog.find;
  originals.auditCountDocuments = AdminAuditLog.countDocuments;
  originals.adminStateUpdateOne = AdminState.updateOne;
  originals.startSession = mongoose.startSession;

  Counter.findOneAndUpdate = async (filter, update, options = {}) => {
    const id = filter._id;
    let entry = counters.get(id);
    if (!entry && options.upsert) {
      entry = { _id: id, seq: 0 };
      counters.set(id, entry);
    }
    if (!entry) return null;
    entry.seq += update.$inc?.seq || 0;
    return { ...entry };
  };

  const userMap = new Map([
    [adminId.toString(), adminUser],
    [ownerId.toString(), regularUser],
  ]);

  User.findById = (id) => query(userMap.get(id?.toString()) || null);
  Part.findById = (id) => query(parts.get(id?.toString()) || null);
  Part.findOne = (filter) => query(parts.get(filter._id?.toString()) || null);
  Part.findOneAndUpdate = async (filter, update) => {
    const part = parts.get(filter._id?.toString());
    if (!part) return null;
    if (update.$inc) {
      for (const [field, amount] of Object.entries(update.$inc)) {
        part[field] = (part[field] || 0) + amount;
      }
    }
    Object.assign(part, update.$set || {}, { updatedAt: new Date() });
    return part;
  };
  Vehicle.findById = (id) => query(vehicles.get(id?.toString()) || null);
  Vehicle.find = () => query([...vehicles.values()]);
  ServiceRequest.find = () => query([...serviceRequests.values()]);
  MaintenanceRecord.find = () => query([...maintenanceRecords.values()]);
  AdminAuditLog.create = async (docs) => {
    const created = docs.map((doc) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
    }));
    auditLogs.push(...created);
    return created;
  };
  AdminAuditLog.find = () => query(
    [...auditLogs].reverse().map((record) => ({
      ...record,
      administrator: userMap.get(record.administrator.toString()) || record.administrator,
    })),
  );
  AdminAuditLog.countDocuments = () => query(auditLogs.length);
  AdminState.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });
  mongoose.startSession = async () => ({
    withTransaction: async (op) => op(),
    endSession: async () => {},
  });

  server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(() => {
  counters.clear();
  parts.clear();
  vehicles.clear();
  serviceRequests.clear();
  maintenanceRecords.clear();
  auditLogs.length = 0;
});

after(async () => {
  Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
  User.findById = originals.userFindById;
  Part.findById = originals.partFindById;
  Part.findOne = originals.partFindOne;
  Part.findOneAndUpdate = originals.partFindOneAndUpdate;
  Vehicle.findById = originals.vehicleFindById;
  Vehicle.find = originals.vehicleFind;
  ServiceRequest.find = originals.serviceRequestFind;
  MaintenanceRecord.find = originals.maintenanceFind;
  AdminAuditLog.create = originals.auditCreate;
  AdminAuditLog.find = originals.auditFind;
  AdminAuditLog.countDocuments = originals.auditCountDocuments;
  AdminState.updateOne = originals.adminStateUpdateOne;
  mongoose.startSession = originals.startSession;
  await new Promise((resolve) => server.close(resolve));
});

test('generateHumanId creates sequential, collision-free Week 1 IDs for all entity types', async () => {
  const year = new Date().getUTCFullYear();
  const [v1, v2, v3] = await Promise.all([
    generateHumanId('vehicle'),
    generateHumanId('vehicle'),
    generateHumanId('vehicle'),
  ]);
  assert.deepEqual([v1, v2, v3], ['VH-001', 'VH-002', 'VH-003']);

  assert.equal(await generateHumanId('part'), 'PRT-001');
  assert.equal(await generateHumanId('serviceRequest'), `SR-${year}-0001`);
  assert.equal(await generateHumanId('workOrder'), `WO-${year}-001`);
  await assert.rejects(() => generateHumanId('unknown'), /Unsupported human ID type/);
});

test('audit summaries store readable action descriptions and admin activity avoids raw ObjectIds', async () => {
  const partId = new mongoose.Types.ObjectId();
  parts.set(partId.toString(), {
    _id: partId,
    partId: 'PRT-001',
    name: 'Engine Air Filter',
    partNumber: 'EAF-100',
    stockQuantity: 0,
    status: 'available',
    isArchived: false,
  });

  const stockResponse = await fetch(`${baseUrl}/api/admin/parts/${partId}/stock`, {
    method: 'PATCH',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ operation: 'increase', quantity: 15, reason: 'Restocked shelf A' }),
  });
  assert.equal(stockResponse.status, 200);

  // Add a legacy audit record with no summary or humanReadableId to verify safe fallback
  auditLogs.push({
    _id: new mongoose.Types.ObjectId(),
    administrator: adminId,
    action: 'part.created',
    recordType: 'Part',
    recordId: partId,
    newValue: { name: 'Legacy Brake Rotor', sku: 'LBR-9' },
    reason: '',
    createdAt: new Date(),
  });

  const activityResponse = await fetch(`${baseUrl}/api/admin/activity`, {
    headers: authHeaders(),
  });
  assert.equal(activityResponse.status, 200);
  const { activities } = (await activityResponse.json()).data;

  const stockAudit = activities.find((entry) => entry.action === 'part.stock_adjusted');
  assert.equal(stockAudit.summary, 'Aditya Jha updated Engine Air Filter stock: 0 → 15 units');
  assert.equal(stockAudit.humanReadableId, 'PRT-001');
  assert.equal(stockAudit.administratorName, 'Aditya Jha');
  assert.equal(/[a-f\d]{24}/i.test(stockAudit.summary), false);

  const legacyAudit = activities.find((entry) => entry.action === 'part.created');
  assert.equal(legacyAudit.summary, 'Aditya Jha added Legacy Brake Rotor to inventory');
  assert.equal(legacyAudit.humanReadableId, 'LBR-9');
  assert.equal(/[a-f\d]{24}/i.test(legacyAudit.summary), false);
});

test('buildAuditSummary supports deleted users without falling back to raw ObjectIds', async () => {
  const deletedUserId = new mongoose.Types.ObjectId();
  const summary = await buildAuditSummary({
    administratorId: adminId,
    action: 'user.deleted',
    recordType: 'User',
    recordId: deletedUserId,
    recordName: 'Riya Sharma',
    humanReadableId: 'riya@telfay.example',
    previousValue: { role: 'user', accountStatus: 'active' },
    newValue: { accountStatus: 'deleted', mode: 'archive' },
  });

  assert.equal(summary, "Aditya Jha archived Riya Sharma's account");
});

test('admin collection endpoints expose human-readable IDs and handle legacy records safely', async () => {
  const vehicleObjId = new mongoose.Types.ObjectId();
  const legacyVehicleObjId = new mongoose.Types.ObjectId();
  vehicles.set(vehicleObjId.toString(), {
    _id: vehicleObjId,
    vehicleId: 'VH-001',
    vehicleName: 'Cargo Sprinter',
    registrationNumber: 'KA01MX1234',
    make: 'Mercedes',
    model: 'Sprinter',
    year: 2025,
    vehicleType: 'Van',
    healthStatus: 'Healthy',
    owner: regularUser,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  vehicles.set(legacyVehicleObjId.toString(), {
    _id: legacyVehicleObjId,
    vehicleName: 'Legacy Truck',
    registrationNumber: 'KA01OLD99',
    make: 'Tata',
    model: 'Prima',
    year: 2019,
    vehicleType: 'Truck',
    healthStatus: 'Healthy',
    owner: regularUser,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  serviceRequests.set('sr1', {
    _id: new mongoose.Types.ObjectId(),
    serviceRequestId: 'SR-2026-0042',
    vehicle: { _id: vehicleObjId, vehicleId: 'VH-001', vehicleName: 'Cargo Sprinter', registrationNumber: 'KA01MX1234' },
    owner: regularUser,
    serviceType: 'Engine repair',
    priority: 'High',
    status: 'Pending',
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  maintenanceRecords.set('wo1', {
    _id: new mongoose.Types.ObjectId(),
    workOrderId: 'WO-2026-019',
    vehicle: { _id: vehicleObjId, vehicleId: 'VH-001', vehicleName: 'Cargo Sprinter', registrationNumber: 'KA01MX1234' },
    owner: regularUser,
    type: 'Oil change',
    maintenanceDate: new Date(),
    status: 'Upcoming',
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const [vehRes, srRes, woRes] = await Promise.all([
    fetch(`${baseUrl}/api/admin/vehicles`, { headers: authHeaders() }),
    fetch(`${baseUrl}/api/admin/serviceRequests`, { headers: authHeaders() }),
    fetch(`${baseUrl}/api/admin/maintenance`, { headers: authHeaders() }),
  ]);

  const vehData = (await vehRes.json()).data.vehicles;
  const srData = (await srRes.json()).data.serviceRequests;
  const woData = (await woRes.json()).data.maintenance;

  assert.equal(vehData[0].vehicleId, 'VH-001');
  assert.equal(vehData[0].ownerName, 'Fleet Driver');
  assert.equal(vehData[1].vehicleId, null);
  assert.equal(srData[0].serviceRequestId, 'SR-2026-0042');
  assert.equal(srData[0].vehicleHumanId, 'VH-001');
  assert.equal(woData[0].workOrderId, 'WO-2026-019');
  assert.equal(woData[0].vehicleHumanId, 'VH-001');
});
