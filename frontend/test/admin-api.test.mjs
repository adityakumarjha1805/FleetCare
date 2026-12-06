import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
const {
  fetchAdminActivity,
  fetchAdminServiceRequests,
  fetchAdminSummary,
  fetchAdminUsers,
  fetchAdminVehicles,
  fetchAdminWorkOrders,
  updateAdminUserRole,
} = await import("../lib/admin-api.js");
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = {};
});

test("admin API loads platform summary and users with cookie credentials", async () => {
  const calls = [];
  globalThis.window = {};
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/summary")) {
      return { ok: true, status: 200, json: async () => ({ success: true, data: { users: 2, vehicles: 1 } }) };
    }
    return { ok: true, status: 200, json: async () => ({ success: true, data: { users: [], total: 0 } }) };
  };
  assert.equal((await fetchAdminSummary()).users, 2);
  assert.deepEqual(await fetchAdminUsers(), { users: [], total: 0 });
  assert.equal(calls.every(({ options }) => options.credentials === "include"), true);
});

test("admin API sends role updates to the protected endpoint", async () => {
  let request;
  globalThis.window = {};
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => ({ success: true, data: { user: { id: "u1", role: "admin" } } }) };
  };
  const user = await updateAdminUserRole("u1", "admin");
  assert.equal(user.role, "admin");
  assert.equal(request.options.method, "PATCH");
  assert.deepEqual(JSON.parse(request.options.body), { role: "admin" });
});

test("admin API loads human-readable vehicles, service requests, work orders, and activity", async () => {
  globalThis.window = {};
  globalThis.fetch = async (url) => {
    if (url.endsWith("/admin/vehicles")) {
      return { ok: true, status: 200, json: async () => ({ success: true, data: { vehicles: [{ id: "1", vehicleId: "VH-001" }] } }) };
    }
    if (url.endsWith("/admin/serviceRequests")) {
      return { ok: true, status: 200, json: async () => ({ success: true, data: { serviceRequests: [{ id: "2", serviceRequestId: "SR-2026-0042" }] } }) };
    }
    if (url.endsWith("/admin/maintenance")) {
      return { ok: true, status: 200, json: async () => ({ success: true, data: { maintenance: [{ id: "3", workOrderId: "WO-2026-019" }] } }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          activities: [{ id: "4", summary: "Aditya Jha updated Engine Air Filter stock: 0 → 15 units", humanReadableId: "PRT-001" }],
          total: 1,
        },
      }),
    };
  };

  assert.equal((await fetchAdminVehicles())[0].vehicleId, "VH-001");
  assert.equal((await fetchAdminServiceRequests())[0].serviceRequestId, "SR-2026-0042");
  assert.equal((await fetchAdminWorkOrders())[0].workOrderId, "WO-2026-019");
  assert.equal((await fetchAdminActivity()).activities[0].humanReadableId, "PRT-001");
});
