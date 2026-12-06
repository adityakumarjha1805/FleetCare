const mongoose = require('mongoose');
const Counter = require('../models/Counter');

const ID_CONFIG = {
  vehicle: { prefix: 'VH', digits: 3, yearBased: false },
  part: { prefix: 'PRT', digits: 3, yearBased: false },
  serviceRequest: { prefix: 'SR', digits: 4, yearBased: true },
  workOrder: { prefix: 'WO', digits: 3, yearBased: true },
};

/**
 * Generate a human-readable ID atomically using a MongoDB counter.
 *
 * Supported types: 'vehicle', 'part', 'serviceRequest', 'workOrder'
 *
 * @param {string} type - The record type.
 * @returns {Promise<string>} The generated human-readable ID (e.g. 'VH-001', 'SR-2026-0042', 'WO-2026-019').
 * @throws {Error} If the type is not supported.
 */
async function generateHumanId(type) {
  const config = ID_CONFIG[type];
  if (!config) {
    throw new Error(`Unsupported human ID type: ${type}`);
  }

  const now = new Date();
  const year = now.getUTCFullYear();
  const counterId = config.yearBased
    ? `${type}-${year}`
    : type;

  const counter = await Counter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );

  const seq = counter.seq;
  const paddedSeq = String(seq).padStart(config.digits, '0');

  if (config.yearBased) {
    return `${config.prefix}-${year}-${paddedSeq}`;
  }
  return `${config.prefix}-${paddedSeq}`;
}

module.exports = { generateHumanId, ID_CONFIG };
