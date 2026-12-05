const mongoose = require('mongoose');
const DiagnosticRecord = require('../models/DiagnosticRecord');
const ServiceRequest = require('../models/ServiceRequest');
const MaintenanceRecord = require('../models/MaintenanceRecord');

/**
 * Compute the vehicle health status based on actual database records.
 *
 * Priority rules (evaluated in order):
 *  1. Critical:
 *     - An active Critical diagnostic trouble code (DTC) exists, OR
 *     - An open High-Priority service request exists.
 *  2. Needs Attention:
 *     - An active Medium diagnostic trouble code exists, OR
 *     - Overdue maintenance exists.
 *  3. Healthy: none of the above.
 *
 * @param {string|ObjectId} vehicleId - The vehicle's MongoDB ObjectId.
 * @returns {Promise<'Critical'|'Needs Attention'|'Healthy'>}
 */
async function computeVehicleStatus(vehicleId) {
  if (!mongoose.isValidObjectId(vehicleId)) {
    return 'Healthy';
  }

  // --- Critical checks ---
  // Active Critical DTC
  const hasCriticalDTC = await DiagnosticRecord.exists({
    vehicle: vehicleId,
    severity: 'Critical',
    status: 'Active',
  });

  // Open High-Priority service request (not Completed or Rejected)
  const hasHighPriorityOpenRequest = await ServiceRequest.exists({
    vehicle: vehicleId,
    priority: 'High',
    status: { $nin: ['Completed', 'Rejected'] },
  });

  if (hasCriticalDTC || hasHighPriorityOpenRequest) {
    return 'Critical';
  }

  // --- Needs Attention checks ---
  // Active Medium DTC
  const hasMediumDTC = await DiagnosticRecord.exists({
    vehicle: vehicleId,
    severity: 'Medium',
    status: 'Active',
  });

  // Overdue maintenance: not completed and due date is in the past
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const hasOverdueMaintenance = await MaintenanceRecord.exists({
    vehicle: vehicleId,
    status: { $ne: 'Completed' },
    maintenanceDate: { $lt: today },
  });

  if (hasMediumDTC || hasOverdueMaintenance) {
    return 'Needs Attention';
  }

  return 'Healthy';
}

module.exports = { computeVehicleStatus };
