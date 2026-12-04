import { ApiError, apiRequest } from "./api-client.js";

export class NotificationsApiError extends ApiError {
  constructor(message, status, code) {
    super(message, status, code);
    this.name = "NotificationsApiError";
  }
}

// Short-lived cache for unread notification count to avoid repeated API calls
// on every protected-page navigation (AppShell mounts NotificationCenter on
// every route). 30 seconds is enough to keep the badge accurate while cutting
// redundant network round-trips.
const UNREAD_COUNT_CACHE_TTL_MS = 30 * 1000;
let unreadCountCache = { count: null, fetchedAt: 0 };

async function requestNotifications(path, options = {}) {
  try {
    return await apiRequest(`/notifications${path}`, options);
  } catch (error) {
    if (error instanceof ApiError) {
      throw new NotificationsApiError(error.message, error.status, error.code);
    }
    throw error;
  }
}

export async function fetchNotifications({ signal } = {}) {
  const data = await requestNotifications("", { signal });
  if (!Array.isArray(data?.notifications)) {
    throw new NotificationsApiError(
      "The server returned an invalid notification list.",
      502,
      "INVALID_RESPONSE",
    );
  }
  return data.notifications;
}

export async function fetchUnreadNotificationCount({ signal } = {}) {
  const now = Date.now();
  if (
    unreadCountCache.count !== null &&
    now - unreadCountCache.fetchedAt < UNREAD_COUNT_CACHE_TTL_MS
  ) {
    return unreadCountCache.count;
  }

  const data = await requestNotifications("/unread-count", { signal });
  if (!Number.isInteger(data?.count) || data.count < 0) {
    throw new NotificationsApiError(
      "The server returned an invalid notification count.",
      502,
      "INVALID_RESPONSE",
    );
  }
  unreadCountCache = { count: data.count, fetchedAt: now };
  return data.count;
}

/**
 * Clear the unread count cache (called after marking notifications read).
 */
export function clearUnreadCountCache() {
  unreadCountCache = { count: null, fetchedAt: 0 };
}

export async function markNotificationRead(id) {
  const data = await requestNotifications(`/${id}/read`, { method: "PATCH" });
  return data.notification;
}

export async function markAllNotificationsRead() {
  const data = await requestNotifications("/read-all", {
    method: "POST",
    body: {},
  });
  return data.updated;
}
