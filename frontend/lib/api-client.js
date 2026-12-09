const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL;
const isProduction = process.env.NODE_ENV === "production";

export const apiBaseUrl = (
  configuredApiUrl || (isProduction ? "" : "http://localhost:5000")
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status, code, retryAfterSeconds = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Request deduplication cache: in-flight GET requests are shared so that
// concurrent components fetching the same URL trigger only one network call.
const inflightRequests = new Map();

// Response cache for GET requests with a short TTL. Avoids refetching the same
// data on repeated navigation between pages (e.g., leaving and returning to
// the dashboard). 30 seconds keeps data fresh while cutting redundant calls.
const RESPONSE_CACHE_TTL_MS = 30 * 1000;
const responseCache = new Map(); // key => { data, expiresAt, userId }

function getRequestKey(path, { method = "GET" } = {}) {
  return `${method}:${path}`;
}

// Current authenticated user ID for cache isolation. Set by auth-api.js on login/logout.
let currentUserId = null;

export function setCachedUserId(userId) {
  currentUserId = userId;
}

export function getCachedUserId() {
  return currentUserId;
}

export function getApiBaseUrl() {
  if (!apiBaseUrl) {
    throw new ApiError(
      "NEXT_PUBLIC_API_URL must be configured for production.",
      0,
      "API_URL_NOT_CONFIGURED",
    );
  }

  let protocol;
  try {
    protocol = new URL(apiBaseUrl).protocol;
  } catch {
    throw new ApiError(
      "NEXT_PUBLIC_API_URL must be a valid URL.",
      0,
      "API_URL_INVALID",
    );
  }

  if (isProduction && protocol !== "https:") {
    throw new ApiError(
      "NEXT_PUBLIC_API_URL must use HTTPS in production.",
      0,
      "API_URL_MUST_USE_HTTPS",
    );
  }

  return apiBaseUrl;
}

export async function apiRequest(path, { method = "GET", body, signal } = {}) {
  if (typeof window === "undefined") {
    throw new ApiError("Authentication is required.", 401, "UNAUTHORIZED");
  }

  // Only cache GET requests without an AbortSignal (signals indicate
  // component-unmount-sensitive requests that should always hit the network).
  const cacheable = method === "GET" && !signal;

  if (cacheable) {
    const key = getRequestKey(path, { method });
    const now = Date.now();

    // Return cached response if still fresh AND belongs to the same user.
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > now && cached.userId === currentUserId) {
      return cached.data;
    }

    // Clear stale cache if user changed.
    if (cached && cached.userId !== currentUserId) {
      responseCache.delete(key);
    }

    // Deduplicate concurrent GET requests for the same path.
    const existing = inflightRequests.get(key);
    if (existing) return existing;

    const request = (async () => {
      try {
        const data = await performApiRequest(path, { method, body, signal });
        responseCache.set(key, { data, expiresAt: now + RESPONSE_CACHE_TTL_MS, userId: currentUserId });
        return data;
      } finally {
        inflightRequests.delete(key);
      }
    })();

    inflightRequests.set(key, request);
    return request;
  }

  return performApiRequest(path, { method, body, signal });
}

/**
 * Clear all cached GET responses (called on logout to prevent stale data
 * from being shown after session ends).
 */
export function clearResponseCache() {
  responseCache.clear();
  inflightRequests.clear();
  currentUserId = null;
}

async function performApiRequest(path, { method = "GET", body, signal } = {}) {
  const response = await fetch(`${getApiBaseUrl()}/api${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    credentials: "include",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(signal ? { signal } : {}),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(
      "The server returned an invalid response. Please try again.",
      response.status,
      "INVALID_RESPONSE",
    );
  }
  if (response.status === 401) {
    window.dispatchEvent(new Event("fleetcare:unauthorized"));
  }

  if (!response.ok || payload?.success !== true) {
    throw new ApiError(
      payload?.error?.message || "Unable to complete the request.",
      response.status,
      payload?.error?.code || "REQUEST_FAILED",
    );
  }

  return payload.data;
}
