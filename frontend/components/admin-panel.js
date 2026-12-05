"use client";

import { useEffect, useState } from "react";
import AppShell from "./app-shell";
import { useAuthSession } from "./auth-guard";
import RouteSkeleton, { SkeletonRows } from "./route-skeleton";
import {
  adjustAdminStock,
  createAdminPart,
  deleteAdminPart,
  deleteAdminUser,
  fetchAdminActivity,
  fetchAdminParts,
  fetchAdminServiceRequests,
  fetchAdminSummary,
  fetchAdminUser,
  fetchAdminUsers,
  fetchAdminVehicles,
  fetchAdminWorkOrders,
  updateAdminPart,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "../lib/admin-api.js";

const sections = [
  ["overview", "Dashboard Overview"],
  ["vehicles", "Vehicles"],
  ["serviceRequests", "Service Requests"],
  ["workOrders", "Work Orders"],
  ["parts", "Parts Inventory"],
  ["stock", "Stock Management"],
  ["users", "User Management"],
  ["activity", "Administrative Activity"],
];

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function formatHumanIdBadge(value) {
  if (!value || OBJECT_ID_PATTERN.test(String(value))) {
    return null;
  }
  return String(value);
}

function sanitizeAuditValue(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeAuditValue);
  if (typeof value !== "object") {
    return OBJECT_ID_PATTERN.test(String(value)) ? undefined : value;
  }
  const cleaned = {};
  for (const [key, entry] of Object.entries(value)) {
    if (["id", "_id", "owner", "administratorId", "recordId"].includes(key)) continue;
    const next = sanitizeAuditValue(entry);
    if (next !== undefined) cleaned[key] = next;
  }
  return cleaned;
}

function formatActivityTitle(item) {
  if (item.summary) return item.summary;
  const actor = item.administratorName || item.administratorEmail || "Administrator";
  const target = formatHumanIdBadge(item.humanReadableId) || item.recordType || "record";
  return `${actor} performed ${item.action} on ${target}`;
}

const emptyPart = {
  name: "",
  sku: "",
  description: "",
  category: "",
  compatibility: "",
  price: "",
  status: "available",
};

function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "—";
}

function PartFormDialog({ part, onClose, onSave }) {
  const [values, setValues] = useState(part ? {
    name: part.name,
    sku: part.sku,
    description: part.description || "",
    category: part.category,
    compatibility: (part.compatibility || []).join("\n"),
    price: part.price ?? "",
    status: part.status || "available",
  } : emptyPart);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...values,
        price: Number(values.price),
        compatibility: values.compatibility.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
      });
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Unable to save this part.");
    } finally {
      setSaving(false);
    }
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="admin-dialog-backdrop">
      <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-part-dialog-title">
        <div className="admin-dialog-heading">
          <h2 id="admin-part-dialog-title">{part ? "Edit spare part" : "Add spare part"}</h2>
          <button type="button" className="admin-icon-button" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        {error && <p className="form-error-summary" role="alert">{error}</p>}
        <form className="admin-form-grid" onSubmit={submit}>
          <label>Part name<input required maxLength={150} value={values.name} onChange={(event) => update("name", event.target.value)} /></label>
          <label>SKU<input required maxLength={80} value={values.sku} onChange={(event) => update("sku", event.target.value)} /></label>
          <label>Category<input required maxLength={80} value={values.category} onChange={(event) => update("category", event.target.value)} /></label>
          <label>Unit price<input required type="number" min="0" max="1000000000" step="0.01" value={values.price} onChange={(event) => update("price", event.target.value)} /></label>
          <label>Status
            <select value={values.status} onChange={(event) => update("status", event.target.value)}>
              <option value="available">Available</option>
              <option value="unavailable">Unavailable</option>
              <option value="discontinued">Discontinued</option>
            </select>
          </label>
          <label className="admin-form-wide">Compatible vehicles <span>(one per line)</span>
            <textarea rows="3" maxLength={4000} value={values.compatibility} onChange={(event) => update("compatibility", event.target.value)} />
          </label>
          <label className="admin-form-wide">Description
            <textarea rows="3" maxLength={1000} value={values.description} onChange={(event) => update("description", event.target.value)} />
          </label>
          <div className="admin-dialog-actions admin-form-wide">
            <button type="button" className="admin-button admin-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="admin-button" disabled={saving}>{saving ? "Saving…" : part ? "Save changes" : "Add part"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function StockDialog({ part, onClose, onSave }) {
  const [operation, setOperation] = useState("increase");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(part, {
        operation,
        quantity: Number(quantity),
        ...(operation === "set" ? { expectedQuantity: part.stockQuantity } : {}),
        reason,
      });
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Unable to adjust stock.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-dialog-backdrop">
      <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-stock-dialog-title">
        <div className="admin-dialog-heading">
          <h2 id="admin-stock-dialog-title">Adjust stock</h2>
          <button type="button" className="admin-icon-button" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        <p className="admin-feedback"><strong>{part.name}</strong>{part.partId ? ` · ${part.partId}` : ""} · SKU {part.sku} · Current stock: {part.stockQuantity}</p>
        {error && <p className="form-error-summary" role="alert">{error}</p>}
        <form className="admin-form-grid" onSubmit={submit}>
          <label>Adjustment
            <select value={operation} onChange={(event) => setOperation(event.target.value)}>
              <option value="increase">Increase stock</option>
              <option value="decrease">Decrease stock</option>
              <option value="set">Set exact quantity</option>
            </select>
          </label>
          <label>{operation === "set" ? "New available quantity" : "Quantity"}
            <input required type="number" min={operation === "set" ? "0" : "1"} max="2147483647" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </label>
          <label className="admin-form-wide">Reason for adjustment
            <textarea required rows="3" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="admin-dialog-actions admin-form-wide">
            <button type="button" className="admin-button admin-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="admin-button" disabled={saving}>{saving ? "Updating…" : "Update stock"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function UserStatusDialog({ user, nextStatus, onClose, onSave }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const suspending = nextStatus === "suspended";

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(user, nextStatus, reason);
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Unable to update account status.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-dialog-backdrop">
      <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-status-dialog-title">
        <div className="admin-dialog-heading">
          <h2 id="admin-status-dialog-title">{suspending ? "Suspend account" : "Activate account"}</h2>
          <button type="button" className="admin-icon-button" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        <p>Update access for <strong>{user.name}</strong> ({user.email}).</p>
        {error && <p className="form-error-summary" role="alert">{error}</p>}
        <form className="admin-form-grid" onSubmit={submit}>
          <label className="admin-form-wide">Reason {suspending ? "(required)" : "(optional)"}
            <textarea rows="3" maxLength={500} required={suspending} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="admin-dialog-actions admin-form-wide">
            <button type="button" className="admin-button admin-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="admin-button" disabled={saving}>{saving ? "Saving…" : suspending ? "Suspend account" : "Activate account"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function UserDeleteDialog({ user, onClose, onSave }) {
  const [confirmEmail, setConfirmEmail] = useState("");
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState("archive");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const permanentAllowed = user.relatedRecords === 0;

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(user, { mode, confirmEmail, reason });
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Unable to delete this account.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-dialog-backdrop">
      <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-delete-dialog-title">
        <div className="admin-dialog-heading">
          <h2 id="admin-delete-dialog-title">Delete user account</h2>
          <button type="button" className="admin-icon-button" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        <p>You are about to delete <strong>{user.name}</strong> ({user.email}). They will immediately lose access. Archiving retains linked history; permanent deletion is available only when there are no linked records.</p>
        <p className="admin-feedback">Linked records: {user.relatedRecords}</p>
        {error && <p className="form-error-summary" role="alert">{error}</p>}
        <form className="admin-form-grid" onSubmit={submit}>
          <label>Deletion method
            <select value={mode} onChange={(event) => setMode(event.target.value)}>
              <option value="archive">Archive account and preserve history</option>
              <option value="permanent" disabled={!permanentAllowed}>Permanently delete account</option>
            </select>
          </label>
          <label>Type the user&apos;s email to confirm
            <input required autoComplete="off" value={confirmEmail} onChange={(event) => setConfirmEmail(event.target.value)} />
          </label>
          <label className="admin-form-wide">Reason for deletion
            <textarea required rows="3" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="admin-dialog-actions admin-form-wide">
            <button type="button" className="admin-button admin-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="admin-button admin-button-danger" disabled={saving || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()}>
              {saving ? "Deleting…" : mode === "archive" ? "Archive account" : "Permanently delete"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="admin-pagination" aria-label="Pagination">
      <button type="button" className="admin-button admin-button-secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="admin-button admin-button-secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  );
}

export default function AdminPanel() {
  const [section, setSection] = useState("overview");
  const { user: currentUser } = useAuthSession();
  const [summary, setSummary] = useState(null);
  const [vehiclesList, setVehiclesList] = useState([]);
  const [serviceRequestsList, setServiceRequestsList] = useState([]);
  const [workOrdersList, setWorkOrdersList] = useState([]);
  const [partsData, setPartsData] = useState({ parts: [], page: 1, pages: 0, total: 0 });
  const [usersData, setUsersData] = useState({ users: [], page: 1, pages: 0, total: 0 });
  const [activityData, setActivityData] = useState({ activities: [], page: 1, pages: 0, total: 0 });
  const [partFilters, setPartFilters] = useState({ q: "", status: "", page: 1 });
  const [userFilters, setUserFilters] = useState({ q: "", role: "", status: "", page: 1 });
  const [partSearch, setPartSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [partStatusFilter, setPartStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [partDialog, setPartDialog] = useState(null);
  const [stockPart, setStockPart] = useState(null);
  const [deletePart, setDeletePart] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);
  const [statusUser, setStatusUser] = useState(null);
  const [userDetails, setUserDetails] = useState(null);

  async function refreshSummary() {
    setSummary(await fetchAdminSummary());
  }

  useEffect(() => {
    let active = true;
    fetchAdminSummary()
      .then((nextSummary) => {
        if (!active) return;
        setSummary(nextSummary);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load admin dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (section !== "vehicles") return undefined;
    let active = true;
    fetchAdminVehicles()
      .then((data) => {
        if (active) setVehiclesList(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load vehicles.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section]);

  useEffect(() => {
    if (section !== "serviceRequests") return undefined;
    let active = true;
    fetchAdminServiceRequests()
      .then((data) => {
        if (active) setServiceRequestsList(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load service requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section]);

  useEffect(() => {
    if (section !== "workOrders") return undefined;
    let active = true;
    fetchAdminWorkOrders()
      .then((data) => {
        if (active) setWorkOrdersList(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load work orders.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section]);

  useEffect(() => {
    if (section !== "parts" && section !== "stock") return undefined;
    let active = true;
    fetchAdminParts({ ...partFilters, limit: 50 })
      .then((data) => {
        if (active) setPartsData(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load inventory.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, partFilters]);

  useEffect(() => {
    if (section !== "users") return undefined;
    let active = true;
    fetchAdminUsers({ ...userFilters, limit: 50 })
      .then((data) => {
        if (active) setUsersData(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load users.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, userFilters]);

  useEffect(() => {
    if (section !== "activity") return undefined;
    let active = true;
    fetchAdminActivity({ page: activityData.page, limit: 50 })
      .then((data) => {
        if (active) setActivityData(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load administrative activity.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, activityData.page]);

  async function savePart(values) {
    if (partDialog.part) {
      await updateAdminPart(partDialog.part.id, values);
      setStatus(`${values.name} was updated.`);
    } else {
      await createAdminPart(values);
      setStatus(`${values.name} was added to inventory.`);
    }
    setError("");
    setPartFilters((current) => ({ ...current, page: 1 }));
    await refreshSummary();
  }

  async function saveStock(part, adjustment) {
    const data = await adjustAdminStock(part.id, adjustment);
    setStatus(`${part.name} stock updated from ${data.adjustment.previousQuantity} to ${data.adjustment.newQuantity}.`);
    setError("");
    await refreshSummary();
    setPartFilters((current) => ({ ...current }));
  }

  async function removePart() {
    if (!deletePart?.reason?.trim()) {
      setError("Enter a reason before removing this part.");
      return;
    }
    await deleteAdminPart(deletePart.part.id, deletePart.reason);
    setStatus(`${deletePart.part.name} was removed from active inventory.`);
    setDeletePart(null);
    setError("");
    await refreshSummary();
    setPartFilters((current) => ({ ...current }));
  }

  async function changeRole(user, role) {
    const updated = await updateAdminUserRole(user.id, role);
    setUsersData((current) => ({
      ...current,
      users: current.users.map((item) => item.id === updated.id ? updated : item),
    }));
    setStatus(`${user.name}'s role was updated.`);
    setError("");
    await refreshSummary();
  }

  async function changeStatus(user, nextStatus, reason) {
    const updated = await updateAdminUserStatus(user.id, nextStatus, reason);
    setUsersData((current) => ({
      ...current,
      users: current.users.map((item) => item.id === updated.id ? updated : item),
    }));
    setStatus(`${user.name}'s account is now ${updated.accountStatus}.`);
    setError("");
    await refreshSummary();
  }

  async function startUserDelete(user) {
    setError("");
    try {
      const details = await fetchAdminUser(user.id);
      setDeleteUser({ ...details.user, relatedRecords: details.relatedRecords });
    } catch (requestError) {
      setError(requestError.message || "Unable to load user details.");
    }
  }

  async function removeUser(user, values) {
    await deleteAdminUser(user.id, values);
    setStatus(values.mode === "archive" ? `${user.name}'s account was archived.` : `${user.name}'s account was permanently deleted.`);
    setDeleteUser(null);
    setError("");
    setUsersData((current) => ({
      ...current,
      users: current.users.filter((item) => item.id !== user.id),
      total: Math.max(0, current.total - 1),
    }));
    await refreshSummary();
  }

  async function toggleUserDetails(user) {
    if (userDetails?.id === user.id) {
      setUserDetails(null);
      return;
    }
    try {
      setUserDetails({ loading: true, id: user.id });
      const details = await fetchAdminUser(user.id);
      setUserDetails({ ...details.user, relatedRecords: details.relatedRecords });
    } catch (requestError) {
      setUserDetails(null);
      setError(requestError.message || "Unable to load user details.");
    }
  }

  async function handleRoleChange(user, role) {
    try {
      await changeRole(user, role);
    } catch (requestError) {
      setError(requestError.message || "Unable to update the user role.");
    }
  }

  const dashboardMetrics = [
    ["Total registered users", summary?.users],
    ["Active users", summary?.activeUsers],
    ["Suspended users", summary?.suspendedUsers],
    ["Spare parts", summary?.totalParts],
    ["Available stock", summary?.availableStock],
    ["Low-stock parts", summary?.lowStockParts],
    ["Out-of-stock parts", summary?.outOfStockParts],
  ];

  return (
    <AppShell title="Admin panel">
      <div className="admin-page">
        <section className="admin-hero">
          <p className="eyebrow">PLATFORM ADMINISTRATION</p>
          <h1>Telfay Admin Panel</h1>
          <p>Manage platform users and spare-parts inventory with a complete audit trail.</p>
        </section>

        <nav className="admin-section-nav" aria-label="Administration sections">
          {sections.map(([key, label]) => (
            <button
              type="button"
              key={key}
              className={section === key ? "active" : ""}
              aria-current={section === key ? "page" : undefined}
              onClick={() => {
                setSection(key);
                setLoading(key !== "overview");
                setError("");
                setStatus("");
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        {error && <p className="form-error-summary" role="alert">{error}</p>}
        {status && <p className="form-success-summary" role="status">{status}</p>}

        {loading && !summary ? (
          <RouteSkeleton variant="admin" />
        ) : null}
        {section === "overview" && summary && (
          <>
            <section className="admin-metric-grid" aria-label="Live platform statistics">
              {dashboardMetrics.map(([label, value]) => (
                <article className="admin-metric-card" key={label}>
                  <span>{label}</span>
                  <strong>{Number(value || 0).toLocaleString()}</strong>
                </article>
              ))}
            </section>
            <section className="admin-dashboard-grid">
              <section className="admin-panel-card" aria-labelledby="admin-recent-parts-title">
                <h2 id="admin-recent-parts-title">Recently added parts</h2>
                {summary.recentlyAddedParts?.length ? (
                  <div className="admin-compact-list">
                    {summary.recentlyAddedParts.map((part) => (
                      <article key={part.id}><strong>{part.name}</strong><span>{part.partId ? `${part.partId} · ` : ""}{part.sku} · {formatDate(part.createdAt)}</span></article>
                    ))}
                  </div>
                ) : <p className="admin-feedback">No inventory records yet.</p>}
              </section>
              <section className="admin-panel-card" aria-labelledby="admin-updated-parts-title">
                <h2 id="admin-updated-parts-title">Recently modified inventory</h2>
                {summary.recentlyModifiedParts?.length ? (
                  <div className="admin-compact-list">
                    {summary.recentlyModifiedParts.map((part) => (
                      <article key={part.id}><strong>{part.name}</strong><span>{part.partId ? `${part.partId} · ` : ""}{part.sku} · {formatDate(part.updatedAt)}</span></article>
                    ))}
                  </div>
                ) : <p className="admin-feedback">No modified inventory records.</p>}
              </section>
              <section className="admin-panel-card admin-dashboard-wide" aria-labelledby="admin-recent-activity-title">
                <h2 id="admin-recent-activity-title">Recent administrative activity</h2>
                {summary.recentActivity?.length ? (
                  <div className="admin-activity-list">
                    {summary.recentActivity.map((item) => {
                      const displayId = formatHumanIdBadge(item.humanReadableId);
                      return (
                        <article key={item.id}>
                          <strong>{formatActivityTitle(item)}</strong>
                          <span>{item.recordType}{displayId ? ` · ${displayId}` : ""} · {item.administratorName || item.administratorEmail || "Administrator"} · {formatDate(item.createdAt)}</span>
                          {item.reason && <small>Reason: {item.reason}</small>}
                        </article>
                      );
                    })}
                  </div>
                ) : <p className="admin-feedback">No administrative actions have been recorded.</p>}
              </section>
            </section>
          </>
        )}

        {section === "vehicles" && (
          <section className="admin-panel-card" aria-labelledby="admin-vehicles-title">
            <div className="admin-panel-heading">
              <div><h2 id="admin-vehicles-title">Fleet vehicles</h2><p>{vehiclesList.length} vehicle records</p></div>
            </div>
            {loading ? <div className="admin-skeleton-status" role="status" aria-label="Loading vehicles"><span className="sr-only">Loading vehicles…</span><SkeletonRows count={5} /></div> : vehiclesList.length === 0 ? <p className="admin-feedback">No vehicles recorded yet.</p> : (
              <div className="admin-table-wrap">
                <table className="admin-data-table">
                  <thead><tr><th>Vehicle ID</th><th>Vehicle / Reg.</th><th>Make &amp; model</th><th>Type</th><th>Health</th><th>Owner</th></tr></thead>
                  <tbody>
                    {vehiclesList.map((vehicle) => (
                      <tr key={vehicle.id}>
                        <td><strong>{vehicle.vehicleId || "Legacy record"}</strong></td>
                        <td><strong>{vehicle.vehicleName || "—"}</strong><span>{vehicle.registrationNumber || "—"}</span></td>
                        <td>{vehicle.make || "—"} {vehicle.model || ""}{vehicle.year ? ` (${vehicle.year})` : ""}</td>
                        <td>{vehicle.vehicleType || "—"}</td>
                        <td><span className="admin-status-pill">{vehicle.healthStatus || "Healthy"}</span></td>
                        <td><strong>{vehicle.ownerName || "—"}</strong>{vehicle.ownerEmail && <span>{vehicle.ownerEmail}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {section === "serviceRequests" && (
          <section className="admin-panel-card" aria-labelledby="admin-requests-title">
            <div className="admin-panel-heading">
              <div><h2 id="admin-requests-title">Service requests</h2><p>{serviceRequestsList.length} service request records</p></div>
            </div>
            {loading ? <div className="admin-skeleton-status" role="status" aria-label="Loading service requests"><span className="sr-only">Loading service requests…</span><SkeletonRows count={5} /></div> : serviceRequestsList.length === 0 ? <p className="admin-feedback">No service requests recorded yet.</p> : (
              <div className="admin-table-wrap">
                <table className="admin-data-table">
                  <thead><tr><th>Request ID</th><th>Vehicle</th><th>Service type</th><th>Priority</th><th>Status</th><th>Owner</th></tr></thead>
                  <tbody>
                    {serviceRequestsList.map((req) => (
                      <tr key={req.id}>
                        <td><strong>{req.serviceRequestId || "Legacy record"}</strong></td>
                        <td><strong>{req.vehicleName || "Vehicle unavailable"}</strong><span>{req.vehicleHumanId ? `${req.vehicleHumanId} · ` : ""}{req.registrationNumber || "—"}</span></td>
                        <td>{req.serviceType || "—"}</td>
                        <td>{req.priority || "—"}</td>
                        <td><span className="admin-status-pill">{req.status || "—"}</span></td>
                        <td><strong>{req.ownerName || "—"}</strong>{req.ownerEmail && <span>{req.ownerEmail}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {section === "workOrders" && (
          <section className="admin-panel-card" aria-labelledby="admin-work-orders-title">
            <div className="admin-panel-heading">
              <div><h2 id="admin-work-orders-title">Work orders</h2><p>{workOrdersList.length} maintenance work order records</p></div>
            </div>
            {loading ? <div className="admin-skeleton-status" role="status" aria-label="Loading work orders"><span className="sr-only">Loading work orders…</span><SkeletonRows count={5} /></div> : workOrdersList.length === 0 ? <p className="admin-feedback">No work orders recorded yet.</p> : (
              <div className="admin-table-wrap">
                <table className="admin-data-table">
                  <thead><tr><th>Work Order ID</th><th>Vehicle</th><th>Type</th><th>Scheduled date</th><th>Status</th><th>Owner</th></tr></thead>
                  <tbody>
                    {workOrdersList.map((wo) => (
                      <tr key={wo.id}>
                        <td><strong>{wo.workOrderId || "Legacy record"}</strong></td>
                        <td><strong>{wo.vehicleName || "Vehicle unavailable"}</strong><span>{wo.vehicleHumanId ? `${wo.vehicleHumanId} · ` : ""}{wo.registrationNumber || "—"}</span></td>
                        <td>{wo.type || "—"}</td>
                        <td>{formatDate(wo.maintenanceDate)}</td>
                        <td><span className="admin-status-pill">{wo.status || "—"}</span></td>
                        <td><strong>{wo.ownerName || "—"}</strong>{wo.ownerEmail && <span>{wo.ownerEmail}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {(section === "parts" || section === "stock") && (
          <section className="admin-panel-card" aria-labelledby="admin-parts-title">
            <div className="admin-panel-heading">
              <div><h2 id="admin-parts-title">{section === "stock" ? "Stock management" : "Parts inventory"}</h2><p>{partsData.total} active inventory records</p></div>
              {section === "parts" && <button type="button" className="admin-button" onClick={() => setPartDialog({ part: null })}>Add part</button>}
            </div>
            <form className="admin-filter-bar" onSubmit={(event) => { event.preventDefault(); setLoading(true); setPartFilters({ q: partSearch.trim(), status: partStatusFilter, page: 1 }); }}>
              <label>Search inventory<input type="search" value={partSearch} onChange={(event) => setPartSearch(event.target.value)} placeholder="Name, SKU, category, vehicle" /></label>
              <label>Availability
                <select value={partStatusFilter} onChange={(event) => setPartStatusFilter(event.target.value)}>
                  <option value="">All statuses</option>
                  <option value="available">Available</option>
                  <option value="unavailable">Unavailable</option>
                  <option value="discontinued">Discontinued</option>
                </select>
              </label>
              <button type="submit" className="admin-button admin-button-secondary">Search</button>
            </form>
            {loading ? <div className="admin-skeleton-status" role="status" aria-label="Loading inventory"><span className="sr-only">Loading inventory…</span><SkeletonRows count={5} /></div> : partsData.parts.length === 0 ? <p className="admin-feedback">No matching inventory records.</p> : (
              <div className="admin-table-wrap">
                <table className="admin-data-table">
                  <thead><tr><th>Part / SKU</th><th>Category / Compatibility</th><th>Stock</th><th>Unit price</th><th>Status</th><th>Created / Updated</th><th>Actions</th></tr></thead>
                  <tbody>
                    {partsData.parts.map((part) => (
                      <tr key={part.id}>
                        <td><strong>{part.name}</strong><span>{part.partId ? `${part.partId} · ` : ""}{part.sku}</span><small>{part.description}</small></td>
                        <td>{part.category}<span>{part.compatibility?.join(", ") || "No compatibility details"}</span></td>
                        <td><strong>{part.stockQuantity}</strong></td>
                        <td>{part.price === null || part.price === undefined ? "—" : new Intl.NumberFormat("en", { style: "currency", currency: "USD" }).format(part.price)}</td>
                        <td><span className={`admin-status-pill admin-status-${part.status}`}>{part.status}</span></td>
                        <td><span>Created {formatDate(part.createdAt)}</span><span>Updated {formatDate(part.updatedAt)}</span></td>
                        <td>
                          <div className="admin-row-actions">
                            <button type="button" className="admin-button admin-button-secondary" onClick={() => setStockPart(part)}>Adjust stock</button>
                            {section === "parts" && <>
                              <button type="button" className="admin-button admin-button-secondary" onClick={() => setPartDialog({ part })}>Edit</button>
                              <button type="button" className="admin-button admin-button-danger" onClick={() => setDeletePart({ part, reason: "" })}>Remove</button>
                            </>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination page={partsData.page || 1} pages={partsData.pages || 0} onChange={(page) => { setLoading(true); setPartFilters((current) => ({ ...current, page })); }} />
          </section>
        )}

        {section === "users" && (
          <section className="admin-panel-card" aria-labelledby="admin-users-title">
            <div className="admin-panel-heading">
              <div><h2 id="admin-users-title">User management</h2><p>{usersData.total} registered accounts</p></div>
            </div>
            <form className="admin-filter-bar" onSubmit={(event) => { event.preventDefault(); setLoading(true); setUserFilters({ q: userSearch.trim(), role: userRoleFilter, status: userStatusFilter, page: 1 }); }}>
              <label>Search users<input type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Name or email" /></label>
              <label>Role<select value={userRoleFilter} onChange={(event) => setUserRoleFilter(event.target.value)}><option value="">All roles</option><option value="user">User</option><option value="admin">Admin</option></select></label>
              <label>Account status<select value={userStatusFilter} onChange={(event) => setUserStatusFilter(event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="deleted">Deleted</option></select></label>
              <button type="submit" className="admin-button admin-button-secondary">Search</button>
            </form>
            {loading ? <div className="admin-skeleton-status" role="status" aria-label="Loading users"><span className="sr-only">Loading users…</span><SkeletonRows count={5} /></div> : usersData.users.length === 0 ? <p className="admin-feedback">No matching users.</p> : (
              <div className="admin-user-list">
                {usersData.users.map((user) => {
                  const isSelf = user.id === currentUser?.id;
                  const detailsOpen = userDetails?.id === user.id;
                  return (
                    <article className="admin-user-card" key={user.id}>
                      <div className="admin-user-row">
                        <div className="admin-user-identity"><strong>{user.name}{isSelf ? " (you)" : ""}</strong><span>{user.email}</span><small>Joined {formatDate(user.createdAt)}</small></div>
                        <div className="admin-user-controls">
                          <label>Role<select aria-label={`Role for ${user.name}`} value={user.role} disabled={isSelf || user.accountStatus === "deleted"} onChange={(event) => handleRoleChange(user, event.target.value)}><option value="user">User</option><option value="admin">Admin</option></select></label>
                          <span className={`admin-status-pill admin-status-${user.accountStatus}`}>{user.accountStatus}</span>
                          <button type="button" className="admin-button admin-button-secondary" onClick={() => toggleUserDetails(user)}>{detailsOpen ? "Hide details" : "Details"}</button>
                          {!isSelf && user.accountStatus !== "deleted" && <>
                            <button type="button" className="admin-button admin-button-secondary" onClick={() => setStatusUser({ user, nextStatus: user.accountStatus === "suspended" ? "active" : "suspended" })}>{user.accountStatus === "suspended" ? "Activate" : "Suspend"}</button>
                            <button type="button" className="admin-button admin-button-danger" onClick={() => startUserDelete(user)}>Delete</button>
                          </>}
                        </div>
                      </div>
                      {detailsOpen && (
                        <div className="admin-user-details">
                          {userDetails.loading ? <p className="admin-feedback">Loading account details…</p> : <>
                            <span>Email: {user.email}</span>
                            <span>Role: {user.role}</span>
                            <span>Created: {formatDate(user.createdAt)}</span>
                            <span>Last updated: {formatDate(user.updatedAt)}</span>
                            <span>Linked historical records: {userDetails.relatedRecords}</span>
                          </>}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
            <Pagination page={usersData.page || 1} pages={usersData.pages || 0} onChange={(page) => { setLoading(true); setUserFilters((current) => ({ ...current, page })); }} />
          </section>
        )}

        {section === "activity" && (
          <section className="admin-panel-card" aria-labelledby="admin-activity-title">
            <div className="admin-panel-heading"><div><h2 id="admin-activity-title">Administrative activity</h2><p>Append-only history of administrator changes.</p></div></div>
            {loading ? <div className="admin-skeleton-status" role="status" aria-label="Loading activity"><span className="sr-only">Loading activity…</span><SkeletonRows count={5} /></div> : activityData.activities.length === 0 ? <p className="admin-feedback">No administrative actions have been recorded.</p> : (
              <div className="admin-activity-list">
                {activityData.activities.map((item) => {
                  const displayId = formatHumanIdBadge(item.humanReadableId);
                  return (
                    <article key={item.id}>
                      <div><strong>{formatActivityTitle(item)}</strong><span>{item.recordType}{displayId ? ` · ${displayId}` : ""}</span></div>
                      <small>By {item.administratorName || item.administratorEmail || "Administrator"} · {formatDate(item.createdAt)}</small>
                      {item.reason && <p>Reason: {item.reason}</p>}
                      <details><summary>Change details</summary><pre>{JSON.stringify({ previous: sanitizeAuditValue(item.previousValue), next: sanitizeAuditValue(item.newValue) }, null, 2)}</pre></details>
                    </article>
                  );
                })}
              </div>
            )}
            <Pagination page={activityData.page || 1} pages={activityData.pages || 0} onChange={(page) => { setLoading(true); setActivityData((current) => ({ ...current, page })); }} />
          </section>
        )}

        {partDialog && <PartFormDialog part={partDialog.part} onClose={() => setPartDialog(null)} onSave={savePart} />}
        {stockPart && <StockDialog part={stockPart} onClose={() => setStockPart(null)} onSave={saveStock} />}
        {deletePart && (
          <div className="admin-dialog-backdrop">
            <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-part-delete-title">
              <div className="admin-dialog-heading"><h2 id="admin-part-delete-title">Remove spare part</h2><button type="button" className="admin-icon-button" onClick={() => setDeletePart(null)} aria-label="Close dialog">×</button></div>
              <p>Remove <strong>{deletePart.part.name}</strong> (SKU {deletePart.part.sku}) from active inventory? Historical requests will be preserved and the part will be archived as discontinued.</p>
              <label>Reason for removal<textarea rows="3" maxLength={500} required value={deletePart.reason} onChange={(event) => setDeletePart((current) => ({ ...current, reason: event.target.value }))} /></label>
              <div className="admin-dialog-actions"><button type="button" className="admin-button admin-button-secondary" onClick={() => setDeletePart(null)}>Cancel</button><button type="button" className="admin-button admin-button-danger" onClick={removePart} disabled={!deletePart.reason.trim()}>Remove part</button></div>
            </section>
          </div>
        )}
        {statusUser && <UserStatusDialog user={statusUser.user} nextStatus={statusUser.nextStatus} onClose={() => setStatusUser(null)} onSave={changeStatus} />}
        {deleteUser && <UserDeleteDialog user={deleteUser} onClose={() => setDeleteUser(null)} onSave={removeUser} />}
      </div>
    </AppShell>
  );
}
