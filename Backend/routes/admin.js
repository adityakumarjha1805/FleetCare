const express = require('express');
const mongoose = require('mongoose');
const authenticate = require('../middleware/authenticate');
const { clearUserCache } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const AdminAuditLog = require('../models/AdminAuditLog');
const User = require('../models/User');
const Part = require('../models/Part');
const Vehicle = require('../models/Vehicle');
const DiagnosticRecord = require('../models/DiagnosticRecord');
const MaintenanceRecord = require('../models/MaintenanceRecord');
const ServiceRequest = require('../models/ServiceRequest');
const PartsRequest = require('../models/PartsRequest');
const Notification = require('../models/Notification');
const Organization = require('../models/Organization');
const { recordAdminAction, runAdminTransaction } = require('../services/adminTransactions');
const { generateHumanId } = require('../utils/humanId');

const router = express.Router();
router.use(authenticate, authorize({ roles: ['admin'] }));

const maximumQuantity = 2_147_483_647;
const partFields = ['name', 'sku', 'description', 'category', 'compatibility', 'price', 'status'];
const accountStatuses = ['active', 'suspended'];
const recordCollections = {
  vehicles: Vehicle,
  diagnostics: DiagnosticRecord,
  maintenance: MaintenanceRecord,
  serviceRequests: ServiceRequest,
  partsRequests: PartsRequest,
  notifications: Notification,
};

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sendError(res, status, code, message, details) {
  return res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
}

function safeUser(user) {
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

function safePart(part) {
  return {
    id: part._id.toString(),
    partId: part.partId || null,
    name: part.name,
    sku: part.partNumber,
    description: part.description || '',
    category: part.category,
    compatibility: part.compatibility || [],
    stockQuantity: part.stockQuantity,
    price: part.price,
    status: part.status || (part.availability === 'out_of_stock' ? 'unavailable' : 'available'),
    isArchived: part.isArchived === true,
    isSampleCatalog: part.isSampleCatalog === true,
    createdAt: part.createdAt,
    updatedAt: part.updatedAt,
  };
}

function withOptionalPopulate(query, path, select) {
  if (!query || typeof query.populate !== 'function') {
    return query;
  }
  return query.populate(path, select);
}

function isObjectIdString(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

function fallbackAuditSummary(record, actorName) {
  const targetName =
    record.newValue?.name ||
    record.previousValue?.name ||
    (record.humanReadableId && !isObjectIdString(record.humanReadableId)
      ? record.humanReadableId
      : record.recordType);

  switch (record.action) {
    case 'part.created':
      return `${actorName} added ${targetName} to inventory`;
    case 'part.updated':
      return `${actorName} updated ${targetName}`;
    case 'part.deleted':
      return `${actorName} archived ${targetName} from active inventory`;
    case 'part.stock_adjusted': {
      const prevQty = record.previousValue?.stockQuantity;
      const nextQty = record.newValue?.stockQuantity;
      if (prevQty !== undefined && nextQty !== undefined) {
        return `${actorName} updated ${targetName} stock: ${prevQty} → ${nextQty} units`;
      }
      return `${actorName} updated ${targetName} stock`;
    }
    case 'user.role_changed':
      return `${actorName} changed ${targetName}'s role: ${record.previousValue?.role ?? '—'} → ${record.newValue?.role ?? '—'}`;
    case 'user.suspended':
      return `${actorName} suspended ${targetName}'s account`;
    case 'user.activated':
      return `${actorName} activated ${targetName}'s account`;
    case 'user.deleted':
      return `${actorName} ${record.newValue?.mode === 'permanent' ? 'permanently deleted' : 'archived'} ${targetName}'s account`;
    default:
      return `${actorName} performed ${record.action} on ${targetName}`;
  }
}

function safeAuditRecord(record) {
  const admin =
    record.administrator && typeof record.administrator === 'object' && record.administrator._id
      ? record.administrator
      : null;
  const adminId = admin ? admin._id.toString() : record.administrator.toString();
  const administratorName = admin?.name || 'Administrator';
  const administratorEmail = admin?.email || null;
  const rawHumanId = record.humanReadableId;
  const humanReadableId =
    rawHumanId && !isObjectIdString(rawHumanId)
      ? rawHumanId
      : record.newValue?.partId || record.newValue?.sku || null;

  return {
    id: record._id.toString(),
    administratorId: adminId,
    administratorName,
    administratorEmail,
    action: record.action,
    recordType: record.recordType,
    recordId: record.recordId.toString(),
    humanReadableId,
    summary: record.summary || fallbackAuditSummary({ ...record, humanReadableId }, administratorName),
    previousValue: record.previousValue,
    newValue: record.newValue,
    reason: record.reason || '',
    createdAt: record.createdAt,
  };
}

function safeRecord(record) {
  const value = typeof record.toObject === 'function' ? record.toObject() : record;
  const ownerObj =
    value.owner && typeof value.owner === 'object' && value.owner._id
      ? value.owner
      : value.requestedBy && typeof value.requestedBy === 'object' && value.requestedBy._id
        ? value.requestedBy
        : null;
  const vehicleObj =
    value.vehicle && typeof value.vehicle === 'object' && value.vehicle._id
      ? value.vehicle
      : null;

  const ownerId = ownerObj ? ownerObj._id.toString() : value.owner?.toString() || value.requestedBy?.toString() || null;
  const vehicleObjectId = vehicleObj ? vehicleObj._id.toString() : value.vehicle?.toString() || null;

  return {
    id: value._id.toString(),
    humanReadableId: value.vehicleId || value.serviceRequestId || value.workOrderId || value.partId || null,
    vehicleId: value.vehicleId || null,
    serviceRequestId: value.serviceRequestId || null,
    workOrderId: value.workOrderId || null,
    vehicleName: value.vehicleName || vehicleObj?.vehicleName || null,
    vehicleHumanId: vehicleObj?.vehicleId || null,
    registrationNumber: value.registrationNumber || vehicleObj?.registrationNumber || null,
    make: value.make || null,
    model: value.model || null,
    year: value.year ?? null,
    vehicleType: value.vehicleType || null,
    healthStatus: value.healthStatus || null,
    serviceType: value.serviceType || null,
    type: value.type || null,
    priority: value.priority || null,
    description: value.description || null,
    code: value.code || null,
    severity: value.severity || null,
    maintenanceDate: value.maintenanceDate || null,
    preferredDate: value.preferredDate || null,
    owner: ownerId,
    ownerName: ownerObj?.name || null,
    ownerEmail: ownerObj?.email || null,
    vehicle: vehicleObjectId,
    status: value.status || null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePage(value, fallback = 1) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d{0,5}$/.test(value)) return null;
  return Number(value);
}

function parseLimit(value, fallback = 50) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d{0,2}$/.test(value)) return null;
  const limit = Number(value);
  return limit <= 200 ? limit : null;
}

function validatePartFields(body, { partial = false } = {}) {
  if (!isRecord(body) || Object.keys(body).some((field) => !partFields.includes(field))) {
    return { error: 'Request must contain only supported part fields' };
  }
  if (!partial && partFields.some((field) => !Object.hasOwn(body, field))) {
    return { error: 'All part fields are required' };
  }
  if (partial && Object.keys(body).length === 0) {
    return { error: 'At least one part field is required' };
  }

  const values = {};
  const requiredTextFields = ['name', 'sku', 'category'];
  for (const field of requiredTextFields) {
    if (!partial || Object.hasOwn(body, field)) {
      if (typeof body[field] !== 'string' || !body[field].trim() || body[field].trim().length > (field === 'name' ? 150 : 80)) {
        return { error: `${field} must be a non-empty string within the allowed length` };
      }
      values[field === 'sku' ? 'partNumber' : field] = body[field].trim();
    }
  }

  if (!partial || Object.hasOwn(body, 'description')) {
    if (typeof body.description !== 'string' || body.description.length > 1000) {
      return { error: 'description must be a string of at most 1000 characters' };
    }
    values.description = body.description.trim();
  }
  if (!partial || Object.hasOwn(body, 'compatibility')) {
    if (
      !Array.isArray(body.compatibility) ||
      body.compatibility.length > 25 ||
      body.compatibility.some((entry) => typeof entry !== 'string' || entry.trim().length > 150)
    ) {
      return { error: 'compatibility must contain at most 25 strings of at most 150 characters' };
    }
    values.compatibility = [...new Set(body.compatibility.map((entry) => entry.trim()).filter(Boolean))];
  }
  if (!partial || Object.hasOwn(body, 'price')) {
    if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0 || body.price > 1_000_000_000) {
      return { error: 'price must be a non-negative number within the allowed limit' };
    }
    values.price = body.price;
  }
  if (!partial || Object.hasOwn(body, 'status')) {
    if (!['available', 'unavailable', 'discontinued'].includes(body.status)) {
      return { error: 'status must be available, unavailable, or discontinued' };
    }
    values.status = body.status;
  }
  return { values };
}

function validateReason(value, { required = false } = {}) {
  if (value === undefined && !required) return { value: '' };
  if (typeof value !== 'string' || (required && !value.trim()) || value.trim().length > 500) {
    return { error: 'reason must be a non-empty string of at most 500 characters' };
  }
  return { value: value.trim() };
}

async function countUserRelationships(userId, session) {
  const counts = await Promise.all([
    Vehicle.countDocuments({ owner: userId }).session(session),
    DiagnosticRecord.countDocuments({ owner: userId }).session(session),
    MaintenanceRecord.countDocuments({ owner: userId }).session(session),
    ServiceRequest.countDocuments({ owner: userId }).session(session),
    PartsRequest.countDocuments({ $or: [{ requestedBy: userId }, { reviewedBy: userId }] }).session(session),
    Notification.countDocuments({ recipient: userId }).session(session),
    Organization.countDocuments({ createdBy: userId }).session(session),
  ]);
  return counts.reduce((total, count) => total + count, 0);
}

async function protectLastActiveAdmin(user, session) {
  if (user.role !== 'admin' || (user.accountStatus && user.accountStatus !== 'active')) return;
  const activeAdmins = await User.countDocuments({
    role: 'admin',
    accountStatus: { $nin: ['suspended', 'deleted'] },
  }).session(session);
  if (activeAdmins <= 1) {
    const error = new Error('The last active administrator cannot be removed or deactivated');
    error.statusCode = 409;
    error.code = 'LAST_ACTIVE_ADMIN';
    throw error;
  }
}

function isDuplicateSku(error) {
  return error?.code === 11000 && error.keyPattern?.partNumber === 1;
}

router.get('/summary', async (req, res, next) => {
  try {
    const [
      users,
      admins,
      activeUsers,
      suspendedUsers,
      vehicles,
      diagnostics,
      maintenance,
      serviceRequests,
      partsRequests,
      notifications,
      totalParts,
      stockTotals,
      lowStockParts,
      outOfStockParts,
      recentlyAddedParts,
      recentlyModifiedParts,
      recentActivity,
    ] = await Promise.all([
      // Single user count query that computes all needed counts
      User.countDocuments(),
      // Use indexed role query for admins
      User.countDocuments({ role: 'admin' }),
      // Use indexed accountStatus query for active users (not suspended/deleted)
      User.countDocuments({ accountStatus: { $nin: ['suspended', 'deleted'] } }),
      // Use indexed accountStatus query for suspended users
      User.countDocuments({ accountStatus: 'suspended' }),
      Vehicle.countDocuments(),
      DiagnosticRecord.countDocuments(),
      MaintenanceRecord.countDocuments(),
      ServiceRequest.countDocuments(),
      PartsRequest.countDocuments(),
      Notification.countDocuments(),
      // Part count uses isArchived index
      Part.countDocuments({ isArchived: { $ne: true } }),
      // Stock aggregate uses isArchived index
      Part.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $group: { _id: null, quantity: { $sum: '$stockQuantity' } } },
      ]),
      // Low stock parts use isArchived index
      Part.countDocuments({ isArchived: { $ne: true }, stockQuantity: { $gt: 0, $lte: 5 } }),
      // Out of stock parts use isArchived index
      Part.countDocuments({ isArchived: { $ne: true }, stockQuantity: 0 }),
      // Recently added parts use isArchived + createdAt index
      Part.find({ isArchived: { $ne: true } }).sort({ createdAt: -1 }).limit(5),
      // Recently modified parts use isArchived + updatedAt index
      Part.find({ isArchived: { $ne: true } }).sort({ updatedAt: -1 }).limit(5),
      // Recent activity uses indexed createdAt
      withOptionalPopulate(
        AdminAuditLog.find({}).sort({ createdAt: -1 }).limit(10),
        'administrator',
        'name email',
      ),
    ]);

    return res.json({
      success: true,
      data: {
        users,
        admins,
        activeUsers,
        suspendedUsers,
        vehicles,
        diagnostics,
        maintenance,
        serviceRequests,
        partsRequests,
        notifications,
        totalParts,
        availableStock: stockTotals[0]?.quantity || 0,
        lowStockParts,
        outOfStockParts,
        recentlyAddedParts: recentlyAddedParts.map(safePart),
        recentlyModifiedParts: recentlyModifiedParts.map(safePart),
        recentActivity: recentActivity.map(safeAuditRecord),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/parts', async (req, res, next) => {
  const page = parsePage(req.query.page);
  const limit = parseLimit(req.query.limit);
  if (!page || !limit) return sendError(res, 400, 'INVALID_PAGINATION', 'page or limit is invalid');

  const filter = { isArchived: { $ne: true } };
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const search = new RegExp(escapeRegex(req.query.q.trim().slice(0, 100)), 'i');
    filter.$or = [
      { name: search },
      { partId: search },
      { partNumber: search },
      { category: search },
      { description: search },
      { compatibility: search },
    ];
  } else if (req.query.q !== undefined) {
    return sendError(res, 400, 'INVALID_SEARCH', 'q must be a string');
  }
  if (typeof req.query.category === 'string' && req.query.category.trim()) {
    filter.category = req.query.category.trim().slice(0, 80);
  }
  if (typeof req.query.status === 'string' && req.query.status.trim()) {
    if (!['available', 'unavailable', 'discontinued'].includes(req.query.status)) {
      return sendError(res, 400, 'INVALID_STATUS', 'Part status is invalid');
    }
    filter.status = req.query.status;
  }

  try {
    const [parts, total] = await Promise.all([
      Part.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit),
      Part.countDocuments(filter),
    ]);
    return res.json({
      success: true,
      data: {
        parts: parts.map(safePart),
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/parts', async (req, res, next) => {
  const { values, error } = validatePartFields(req.body);
  if (error) return sendError(res, 400, 'INVALID_PART', error);

  try {
    let partId;
    try {
      partId = await generateHumanId('part');
    } catch (idError) {
      return sendError(res, 500, 'HUMAN_ID_GENERATION_FAILED', 'Unable to generate part identifier');
    }

    const part = await runAdminTransaction(async (session) => {
      const duplicate = await Part.findOne({ partNumber: values.partNumber }).session(session);
      if (duplicate) {
        const conflict = new Error('A part with this SKU already exists');
        conflict.statusCode = 409;
        conflict.code = 'DUPLICATE_SKU';
        throw conflict;
      }
      const [created] = await Part.create(
        [{ ...values, partId, stockQuantity: 0, availability: 'out_of_stock', isSampleCatalog: false }],
        { session },
      );
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: 'part.created',
        recordType: 'Part',
        recordId: created._id,
        recordName: created.name,
        humanReadableId: partId,
        newValue: safePart(created),
      });
      return created;
    });
    return res.status(201).json({ success: true, data: { part: safePart(part) } });
  } catch (caught) {
    if (isDuplicateSku(caught)) return sendError(res, 409, 'DUPLICATE_SKU', 'A part with this SKU already exists');
    return next(caught);
  }
});

router.get('/parts/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_PART_ID', 'Part ID is invalid');
  try {
    const part = await Part.findOne({ _id: req.params.id, isArchived: { $ne: true } });
    if (!part) return sendError(res, 404, 'PART_NOT_FOUND', 'Part not found');
    return res.json({ success: true, data: { part: safePart(part) } });
  } catch (error) {
    return next(error);
  }
});

router.patch('/parts/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_PART_ID', 'Part ID is invalid');
  const { values, error } = validatePartFields(req.body, { partial: true });
  if (error) return sendError(res, 400, 'INVALID_PART', error);

  try {
    const part = await runAdminTransaction(async (session) => {
      const current = await Part.findOne({ _id: req.params.id, isArchived: { $ne: true } }).session(session);
      if (!current) return null;
      const previousValue = safePart(current);
      const updated = await Part.findOneAndUpdate(
        { _id: req.params.id, isArchived: { $ne: true } },
        { $set: values },
        { returnDocument: 'after', runValidators: true, session },
      );
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: 'part.updated',
        recordType: 'Part',
        recordId: updated._id,
        recordName: updated.name,
        humanReadableId: updated.partId || updated.partNumber || null,
        previousValue,
        newValue: safePart(updated),
      });
      return updated;
    });
    if (!part) return sendError(res, 404, 'PART_NOT_FOUND', 'Part not found');
    return res.json({ success: true, data: { part: safePart(part) } });
  } catch (caught) {
    if (isDuplicateSku(caught)) return sendError(res, 409, 'DUPLICATE_SKU', 'A part with this SKU already exists');
    return next(caught);
  }
});

router.patch('/parts/:id/stock', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_PART_ID', 'Part ID is invalid');
  if (!isRecord(req.body) || Object.keys(req.body).some((field) => !['operation', 'quantity', 'expectedQuantity', 'reason'].includes(field))) {
    return sendError(res, 400, 'INVALID_STOCK_ADJUSTMENT', 'Request contains unsupported fields');
  }
  const { operation, quantity } = req.body;
  const reason = validateReason(req.body.reason, { required: true });
  if (reason.error) return sendError(res, 400, 'INVALID_REASON', reason.error);
  if (!['increase', 'decrease', 'set'].includes(operation)) {
    return sendError(res, 400, 'INVALID_STOCK_ADJUSTMENT', 'operation must be increase, decrease, or set');
  }
  if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > maximumQuantity || (operation !== 'set' && quantity < 1)) {
    return sendError(res, 400, 'INVALID_QUANTITY', 'quantity must be a valid non-negative integer');
  }
  if (operation === 'set' && (!Number.isSafeInteger(req.body.expectedQuantity) || req.body.expectedQuantity < 0)) {
    return sendError(res, 400, 'INVALID_EXPECTED_QUANTITY', 'expectedQuantity is required for an exact quantity update');
  }
  if (operation !== 'set' && req.body.expectedQuantity !== undefined) {
    return sendError(res, 400, 'INVALID_STOCK_ADJUSTMENT', 'expectedQuantity is only supported for exact quantity updates');
  }

  try {
    const result = await runAdminTransaction(async (session) => {
      const before = await Part.findOne({
        _id: req.params.id,
        isArchived: { $ne: true },
        status: { $ne: 'discontinued' },
      }).session(session);
      if (!before) return { missing: true };

      const filter = {
        _id: req.params.id,
        isArchived: { $ne: true },
        status: { $ne: 'discontinued' },
      };
      let update;
      if (operation === 'increase') {
        filter.stockQuantity = { $lte: maximumQuantity - quantity };
        update = { $inc: { stockQuantity: quantity } };
      } else if (operation === 'decrease') {
        filter.stockQuantity = { $gte: quantity };
        update = { $inc: { stockQuantity: -quantity } };
      } else {
        filter.stockQuantity = req.body.expectedQuantity;
        update = { $set: { stockQuantity: quantity } };
      }

      const updated = await Part.findOneAndUpdate(filter, update, {
        returnDocument: 'after',
        runValidators: true,
        session,
      });
      if (!updated) return { conflict: true };

      const previousQuantity = operation === 'increase'
        ? updated.stockQuantity - quantity
        : operation === 'decrease'
          ? updated.stockQuantity + quantity
          : req.body.expectedQuantity;
      const stockChange = {
        operation,
        previousQuantity,
        newQuantity: updated.stockQuantity,
        reason: reason.value,
      };
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: 'part.stock_adjusted',
        recordType: 'Part',
        recordId: updated._id,
        recordName: updated.name,
        humanReadableId: updated.partId || updated.partNumber || null,
        previousValue: { stockQuantity: previousQuantity },
        newValue: { stockQuantity: updated.stockQuantity },
        reason: reason.value,
      });
      return { part: updated, stockChange };
    });

    if (result.missing) return sendError(res, 404, 'PART_NOT_FOUND', 'Part not found or discontinued');
    if (result.conflict) return sendError(res, 409, 'STOCK_CONFLICT', 'Stock changed or cannot satisfy this adjustment; refresh and try again');
    return res.json({ success: true, data: { part: safePart(result.part), adjustment: result.stockChange } });
  } catch (error) {
    return next(error);
  }
});

router.delete('/parts/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_PART_ID', 'Part ID is invalid');
  if (!isRecord(req.body) || Object.keys(req.body).some((field) => field !== 'reason')) {
    return sendError(res, 400, 'INVALID_DELETE_REQUEST', 'Only a reason may be provided');
  }
  const reason = validateReason(req.body.reason, { required: true });
  if (reason.error) return sendError(res, 400, 'INVALID_REASON', reason.error);

  try {
    const part = await runAdminTransaction(async (session) => {
      const current = await Part.findOne({ _id: req.params.id, isArchived: { $ne: true } }).session(session);
      if (!current) return null;
      const previousValue = safePart(current);
      const archived = await Part.findOneAndUpdate(
        { _id: req.params.id, isArchived: { $ne: true } },
        { $set: { isArchived: true, status: 'discontinued', availability: 'out_of_stock' } },
        { returnDocument: 'after', runValidators: true, session },
      );
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: 'part.deleted',
        recordType: 'Part',
        recordId: archived._id,
        recordName: archived.name,
        humanReadableId: archived.partId || archived.partNumber || null,
        previousValue,
        newValue: { isArchived: true, status: 'discontinued' },
        reason: reason.value,
      });
      return archived;
    });
    if (!part) return sendError(res, 404, 'PART_NOT_FOUND', 'Part not found');
    return res.json({ success: true, data: { part: safePart(part) } });
  } catch (error) {
    return next(error);
  }
});

router.get('/users', async (req, res, next) => {
  const page = parsePage(req.query.page);
  const limit = parseLimit(req.query.limit);
  if (!page || !limit) return sendError(res, 400, 'INVALID_PAGINATION', 'page or limit is invalid');
  const filter = {};
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const search = new RegExp(escapeRegex(req.query.q.trim().slice(0, 100)), 'i');
    filter.$or = [{ name: search }, { email: search }];
  } else if (req.query.q !== undefined) {
    return sendError(res, 400, 'INVALID_SEARCH', 'q must be a string');
  }
  if (req.query.role !== undefined) {
    if (!['admin', 'user'].includes(req.query.role)) return sendError(res, 400, 'INVALID_ROLE', 'role must be admin or user');
    filter.role = req.query.role;
  }
  if (req.query.status !== undefined) {
    if (!['active', 'suspended', 'deleted'].includes(req.query.status)) return sendError(res, 400, 'INVALID_STATUS', 'account status is invalid');
    filter.accountStatus = req.query.status;
  }

  try {
    const [users, total] = await Promise.all([
      User.find(filter).select('name email role accountStatus onboardingCompleted createdAt updatedAt')
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(filter),
    ]);
    return res.json({
      success: true,
      data: { users: users.map(safeUser), page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/users/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_USER_ID', 'User ID is invalid');
  try {
    const user = await User.findById(req.params.id).select('name email role accountStatus onboardingCompleted createdAt updatedAt');
    if (!user) return sendError(res, 404, 'USER_NOT_FOUND', 'User not found');
    const relatedRecords = await countUserRelationships(user._id);
    return res.json({ success: true, data: { user: safeUser(user), relatedRecords } });
  } catch (error) {
    return next(error);
  }
});

router.patch('/users/:id/role', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_USER_ID', 'User ID is invalid');
  if (!isRecord(req.body) || Object.keys(req.body).some((field) => !['role', 'reason'].includes(field)) || !['admin', 'user'].includes(req.body.role)) {
    return sendError(res, 400, 'INVALID_ROLE', 'role must be admin or user');
  }
  const reason = validateReason(req.body.reason);
  if (reason.error) return sendError(res, 400, 'INVALID_REASON', reason.error);
  if (req.params.id === req.user.id && req.body.role !== 'admin') {
    return sendError(res, 403, 'SELF_ROLE_CHANGE_FORBIDDEN', 'You cannot remove your own admin access');
  }

  try {
    const user = await runAdminTransaction(async (session) => {
      const current = await User.findById(req.params.id).session(session);
      if (!current) return null;
      if (current.role === 'admin' && req.body.role !== 'admin') await protectLastActiveAdmin(current, session);
      if (current.role === req.body.role) return current;
      const updated = await User.findOneAndUpdate(
        { _id: current._id, role: current.role },
        { $set: { role: req.body.role } },
        { returnDocument: 'after', runValidators: true, session },
      );
      if (!updated) {
        const conflict = new Error('The user changed before this update could be applied');
        conflict.statusCode = 409;
        conflict.code = 'USER_UPDATE_CONFLICT';
        throw conflict;
      }
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: 'user.role_changed',
        recordType: 'User',
        recordId: updated._id,
        recordName: updated.name,
        humanReadableId: updated.email,
        previousValue: { role: current.role },
        newValue: { role: updated.role },
        reason: reason.value,
      });
      return updated;
    });
    if (!user) return sendError(res, 404, 'USER_NOT_FOUND', 'User not found');
    clearUserCache(req.params.id);
    return res.json({ success: true, data: { user: safeUser(user) } });
  } catch (error) {
    return next(error);
  }
});

router.patch('/users/:id/status', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_USER_ID', 'User ID is invalid');
  if (!isRecord(req.body) || Object.keys(req.body).some((field) => !['status', 'reason'].includes(field)) || !accountStatuses.includes(req.body.status)) {
    return sendError(res, 400, 'INVALID_STATUS', 'status must be active or suspended');
  }
  const reason = validateReason(req.body.reason, { required: req.body.status === 'suspended' });
  if (reason.error) return sendError(res, 400, 'INVALID_REASON', reason.error);
  if (req.params.id === req.user.id && req.body.status !== 'active') {
    return sendError(res, 403, 'SELF_SUSPENSION_FORBIDDEN', 'You cannot suspend your own account');
  }

  try {
    const user = await runAdminTransaction(async (session) => {
      const current = await User.findById(req.params.id).session(session);
      if (!current || current.accountStatus === 'deleted') return null;
      if (req.body.status === current.accountStatus) return current;
      if (req.body.status === 'suspended') await protectLastActiveAdmin(current, session);
      const updated = await User.findOneAndUpdate(
        { _id: current._id, accountStatus: current.accountStatus || 'active' },
        { $set: { accountStatus: req.body.status } },
        { returnDocument: 'after', runValidators: true, session },
      );
      if (!updated) {
        const conflict = new Error('The user changed before this update could be applied');
        conflict.statusCode = 409;
        conflict.code = 'USER_UPDATE_CONFLICT';
        throw conflict;
      }
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: req.body.status === 'suspended' ? 'user.suspended' : 'user.activated',
        recordType: 'User',
        recordId: updated._id,
        recordName: updated.name,
        humanReadableId: updated.email,
        previousValue: { accountStatus: current.accountStatus || 'active' },
        newValue: { accountStatus: updated.accountStatus },
        reason: reason.value,
      });
      return updated;
    });
    if (!user) return sendError(res, 404, 'USER_NOT_FOUND', 'User not found');
    clearUserCache(req.params.id);
    return res.json({ success: true, data: { user: safeUser(user) } });
  } catch (error) {
    return next(error);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return sendError(res, 400, 'INVALID_USER_ID', 'User ID is invalid');
  if (
    !isRecord(req.body) ||
    Object.keys(req.body).some((field) => !['mode', 'confirmEmail', 'reason'].includes(field)) ||
    !['archive', 'permanent'].includes(req.body.mode) ||
    typeof req.body.confirmEmail !== 'string'
  ) {
    return sendError(res, 400, 'INVALID_DELETE_REQUEST', 'mode, confirmEmail, and optional reason are required');
  }
  const reason = validateReason(req.body.reason, { required: true });
  if (reason.error) return sendError(res, 400, 'INVALID_REASON', reason.error);
  if (req.params.id === req.user.id) {
    return sendError(res, 403, 'SELF_DELETION_FORBIDDEN', 'You cannot delete your own account');
  }

  try {
    const result = await runAdminTransaction(async (session) => {
      const current = await User.findById(req.params.id).session(session);
      if (!current) return { missing: true };
      if (req.body.confirmEmail.trim().toLowerCase() !== current.email.toLowerCase()) {
        return { confirmationMismatch: true };
      }
      if (current.accountStatus === 'deleted') return { alreadyDeleted: true };
      await protectLastActiveAdmin(current, session);

      const relatedRecords = await countUserRelationships(current._id, session);
      if (req.body.mode === 'permanent' && relatedRecords > 0) {
        return { hasRelatedRecords: true, relatedRecords };
      }

      if (req.body.mode === 'permanent') {
        await User.deleteOne({ _id: current._id }, { session });
      } else {
        await User.updateOne(
          { _id: current._id, accountStatus: current.accountStatus || 'active' },
          {
            $set: {
              name: 'Deleted user',
              email: `deleted+${current._id.toString()}@deleted.invalid`,
              accountStatus: 'deleted',
            },
            $unset: { password: '' },
          },
          { session },
        );
      }
      await recordAdminAction(session, {
        administrator: req.user.id,
        action: 'user.deleted',
        recordType: 'User',
        recordId: current._id,
        recordName: current.name,
        humanReadableId: current.email,
        previousValue: { role: current.role, accountStatus: current.accountStatus || 'active' },
        newValue: { accountStatus: 'deleted', mode: req.body.mode },
        reason: reason.value,
      });
      return { deleted: true, mode: req.body.mode, relatedRecords };
    });

    if (result.missing) return sendError(res, 404, 'USER_NOT_FOUND', 'User not found');
    if (result.confirmationMismatch) return sendError(res, 400, 'CONFIRMATION_MISMATCH', 'The confirmation email does not match this account');
    if (result.alreadyDeleted) return sendError(res, 409, 'USER_ALREADY_DELETED', 'This account has already been deleted');
    if (result.hasRelatedRecords) {
      return sendError(res, 409, 'USER_HAS_RELATED_RECORDS', 'This account has related records and must be archived instead of permanently deleted', { relatedRecords: result.relatedRecords });
    }
    clearUserCache(req.params.id);
    return res.json({ success: true, data: { deleted: true, mode: result.mode, relatedRecords: result.relatedRecords } });
  } catch (error) {
    return next(error);
  }
});

router.get('/activity', async (req, res, next) => {
  const page = parsePage(req.query.page);
  const limit = parseLimit(req.query.limit, 50);
  if (!page || !limit) return sendError(res, 400, 'INVALID_PAGINATION', 'page or limit is invalid');
  const filter = {};
  if (req.query.action !== undefined) {
    if (typeof req.query.action !== 'string' || req.query.action.length > 80) {
      return sendError(res, 400, 'INVALID_ACTION_FILTER', 'action filter is invalid');
    }
    filter.action = req.query.action;
  }

  try {
    const [records, total] = await Promise.all([
      withOptionalPopulate(
        AdminAuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        'administrator',
        'name email',
      ),
      AdminAuditLog.countDocuments(filter),
    ]);
    return res.json({
      success: true,
      data: { activities: records.map(safeAuditRecord), page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
});

for (const [name, Model] of Object.entries(recordCollections)) {
  router.get(`/${name}`, async (req, res, next) => {
    try {
      let query = Model.find({}).sort({ createdAt: -1 }).limit(100);
      if (Model.schema?.path('owner')) {
        query = withOptionalPopulate(query, 'owner', 'name email');
      }
      if (Model.schema?.path('requestedBy')) {
        query = withOptionalPopulate(query, 'requestedBy', 'name email');
      }
      if (Model.schema?.path('vehicle')) {
        query = withOptionalPopulate(query, 'vehicle', 'vehicleName vehicleId registrationNumber');
      }
      const records = await query;
      return res.json({ success: true, data: { [name]: records.map(safeRecord) } });
    } catch (error) {
      return next(error);
    }
  });
}

module.exports = router;
