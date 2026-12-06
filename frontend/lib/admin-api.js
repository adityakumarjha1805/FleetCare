import { ApiError, apiRequest } from "./api-client.js";

function assertObject(data, key) {
  if (!data || typeof data[key] !== "object" || data[key] === null) {
    throw new ApiError("The server returned an invalid admin response.", 502, "INVALID_RESPONSE");
  }
  return data[key];
}

function queryString(values = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function fetchAdminSummary() {
  const data = await apiRequest("/admin/summary");
  if (!data || typeof data !== "object") {
    throw new ApiError("The server returned an invalid admin summary.", 502, "INVALID_RESPONSE");
  }
  return data;
}

export async function fetchAdminParts(filters = {}) {
  const data = await apiRequest(`/admin/parts${queryString(filters)}`);
  if (!Array.isArray(data?.parts) || !Number.isInteger(data.total)) {
    throw new ApiError("The server returned an invalid parts list.", 502, "INVALID_RESPONSE");
  }
  return data;
}

export async function createAdminPart(part) {
  const data = await apiRequest("/admin/parts", { method: "POST", body: part });
  return assertObject(data, "part");
}

export async function updateAdminPart(id, changes) {
  const data = await apiRequest(`/admin/parts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: changes,
  });
  return assertObject(data, "part");
}

export async function deleteAdminPart(id, reason) {
  return apiRequest(`/admin/parts/${encodeURIComponent(id)}`, {
    method: "DELETE",
    body: { reason },
  });
}

export async function adjustAdminStock(id, adjustment) {
  const data = await apiRequest(`/admin/parts/${encodeURIComponent(id)}/stock`, {
    method: "PATCH",
    body: adjustment,
  });
  return assertObject(data, "part");
}

export async function fetchAdminUsers(filters = {}) {
  const data = await apiRequest(`/admin/users${queryString(filters)}`);
  if (!Array.isArray(data?.users) || !Number.isInteger(data.total)) {
    throw new ApiError("The server returned an invalid user list.", 502, "INVALID_RESPONSE");
  }
  return data;
}

export async function fetchAdminUser(id) {
  const data = await apiRequest(`/admin/users/${encodeURIComponent(id)}`);
  assertObject(data, "user");
  if (!Number.isInteger(data.relatedRecords)) {
    throw new ApiError("The server returned invalid user relationship details.", 502, "INVALID_RESPONSE");
  }
  return data;
}

export async function updateAdminUserRole(id, role, reason = "") {
  const data = await apiRequest(`/admin/users/${encodeURIComponent(id)}/role`, {
    method: "PATCH",
    body: { role, ...(reason.trim() ? { reason: reason.trim() } : {}) },
  });
  return assertObject(data, "user");
}

export async function updateAdminUserStatus(id, status, reason = "") {
  const data = await apiRequest(`/admin/users/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: { status, ...(reason.trim() ? { reason: reason.trim() } : {}) },
  });
  return assertObject(data, "user");
}

export async function deleteAdminUser(id, { mode, confirmEmail, reason }) {
  return apiRequest(`/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    body: { mode, confirmEmail, reason },
  });
}

export async function fetchAdminActivity(filters = {}) {
  const data = await apiRequest(`/admin/activity${queryString(filters)}`);
  if (!Array.isArray(data?.activities) || !Number.isInteger(data.total)) {
    throw new ApiError("The server returned an invalid activity log.", 502, "INVALID_RESPONSE");
  }
  return data;
}

export async function fetchAdminVehicles() {
  const data = await apiRequest("/admin/vehicles");
  if (!Array.isArray(data?.vehicles)) {
    throw new ApiError("The server returned an invalid vehicles list.", 502, "INVALID_RESPONSE");
  }
  return data.vehicles;
}

export async function fetchAdminServiceRequests() {
  const data = await apiRequest("/admin/serviceRequests");
  if (!Array.isArray(data?.serviceRequests)) {
    throw new ApiError("The server returned an invalid service requests list.", 502, "INVALID_RESPONSE");
  }
  return data.serviceRequests;
}

export async function fetchAdminWorkOrders() {
  const data = await apiRequest("/admin/maintenance");
  if (!Array.isArray(data?.maintenance)) {
    throw new ApiError("The server returned an invalid work orders list.", 502, "INVALID_RESPONSE");
  }
  return data.maintenance;
}
