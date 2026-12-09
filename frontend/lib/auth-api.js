import { ApiError, clearResponseCache, getApiBaseUrl, setCachedUserId } from "./api-client.js";

let currentUserRequest;

// In-memory session cache to avoid repeated /api/auth/me calls during navigation.
// The session is persistent (JWT is 3d) so a 5-minute cache is safe and
// eliminates redundant session checks on normal navigation.
const SESSION_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedUser = null;
let cachedUserAt = 0;

async function requestAuth(path, body) {
  const baseUrl = getApiBaseUrl();

  let response;
  try {
    response = await fetch(`${baseUrl}/api/auth/${path}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      credentials: "include",
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(
      "Unable to reach Telfay. Check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }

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

  if (!response.ok || payload?.success !== true) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    throw new ApiError(
      payload?.error?.message || "Unable to complete the request.",
      response.status,
      payload?.error?.code || "REQUEST_FAILED",
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
    );
  }

  return payload.data;
}

function assertUser(user) {
  if (
    !user ||
    typeof user !== "object" ||
    typeof user.id !== "string" ||
    typeof user.name !== "string" ||
    typeof user.email !== "string"
  ) {
    throw new ApiError(
      "The server returned an invalid user profile.",
      502,
      "INVALID_RESPONSE",
    );
  }
  return {
    ...user,
    onboardingCompleted:
      typeof user.onboardingCompleted === "boolean"
        ? user.onboardingCompleted
        : true,
  };
}

export async function registerUser({ name, email, password }) {
  const data = await requestAuth("register", { name, email, password });
  return assertUser(data?.user);
}

export function getAuthErrorMessage(error) {
  return error instanceof ApiError
    ? error.message
    : "Unable to continue. Please try again.";
}

export async function loginUser({ email, password }) {
  const start = Date.now();
  const data = await requestAuth("login", { email, password });
  const user = assertUser(data?.user);
  // Populate session cache so the immediate post-login navigation skips /api/auth/me.
  cachedUser = user;
  cachedUserAt = Date.now();
  setCachedUserId(user.id);
  const totalMs = Date.now() - start;
  console.log(
    JSON.stringify({
      event: 'frontend_login_complete',
      stage: 'login',
      totalMs,
      role: user.role,
    }),
  );
  window.dispatchEvent(
    new CustomEvent("fleetcare:session-authenticated", { detail: { user } }),
  );
  return user;
}

export async function completeOnboarding() {
  try {
    const data = await requestAuth("onboarding/complete", {});
    const user = assertUser(data?.user);
    cachedUser = user;
    cachedUserAt = Date.now();
    window.dispatchEvent(
      new CustomEvent("fleetcare:onboarding-completed", { detail: { user } }),
    );
    return user;
  } catch (error) {
    if (error.status === 401) {
      window.dispatchEvent(new Event("fleetcare:unauthorized"));
    }
    throw error;
  }
}

export function fetchCurrentUser() {
  const start = Date.now();
  if (typeof window === "undefined") {
    return Promise.reject(
      new ApiError("Authentication is required.", 401, "UNAUTHORIZED"),
    );
  }

  // Return cached session if still fresh (avoids repeated /api/auth/me hits).
  const now = Date.now();
  if (cachedUser && now - cachedUserAt < SESSION_CACHE_TTL_MS) {
    console.log(
      JSON.stringify({
        event: 'frontend_session_cached',
        stage: 'session',
        totalMs: Date.now() - start,
        cacheHit: true,
      }),
    );
    return Promise.resolve(cachedUser);
  }

  if (currentUserRequest) return currentUserRequest;

  const request = (async () => {
    const baseUrl = getApiBaseUrl();
    let response;
    try {
      response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: {
          Accept: "application/json",
        },
        credentials: "include",
      });
    } catch {
      throw new ApiError(
        "Unable to verify your session. Check your connection and try again.",
        0,
        "NETWORK_ERROR",
      );
    }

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

    if (!response.ok || payload?.success !== true) {
      // Clear stale cache on auth failure.
      cachedUser = null;
      cachedUserAt = 0;
      throw new ApiError(
        payload?.error?.message || "Unable to verify your session.",
        response.status,
        payload?.error?.code || "REQUEST_FAILED",
      );
    }

    const user = assertUser(payload.data?.user);
    cachedUser = user;
    cachedUserAt = Date.now();
    setCachedUserId(user.id);
    const totalMs = Date.now() - start;
    console.log(
      JSON.stringify({
        event: 'frontend_session_fetched',
        stage: 'session',
        totalMs,
        cacheHit: false,
      }),
    );
    return user;
  })();

  currentUserRequest = request.finally(() => {
    currentUserRequest = null;
  });
  return currentUserRequest;
}

/**
 * Clear the cached session (called on logout or explicit session end).
 */
export function getCachedUserId() {
  return cachedUser?.id || null;
}

export function clearSessionCache() {
  cachedUser = null;
  cachedUserAt = 0;
  setCachedUserId(null);
}

export async function logoutUser() {
  let backendError = null;
  try {
    await requestAuth("logout");
  } catch (error) {
    if (error.status === 401) {
      window.dispatchEvent(new Event("fleetcare:unauthorized"));
    } else {
      backendError = error;
    }
  }

  // Always clear local authentication state, even if backend logout fails.
  clearSessionCache();
  clearResponseCache();
  window.dispatchEvent(new Event("fleetcare:session-ended"));

  if (backendError) {
    throw backendError;
  }
}
