"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { fetchCurrentUser } from "../lib/auth-api";
import { getSafeReturnPath } from "../lib/safe-return-path";
import RouteSkeleton from "./route-skeleton";

const publicPaths = new Set([
  "/",
  "/about-us",
  "/privacy-policy",
  "/terms-and-conditions",
  "/cookie-policy",
  "/login",
  "/signin",
  "/signup",
  "/register",
  "/forgot-password",
]);
const AuthSessionContext = createContext({ user: null });

export function useAuthSession() {
  return useContext(AuthSessionContext);
}

export default function AuthGuard({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sessionStatus, setSessionStatus] = useState("checking");
  const [guardError, setGuardError] = useState("");
  const [user, setUser] = useState(null);
  const authSession = useMemo(() => ({ user }), [user]);
  const validationId = useRef(0);
  const isPublicPath = publicPaths.has(pathname);
  // Track whether we have already performed an initial session verification.
  // Prevents redundant /api/auth/me calls on navigation between protected pages.
  const hasVerified = useRef(false);

  const verifySession = useCallback(async () => {
    const requestId = ++validationId.current;
    setSessionStatus("checking");
    setGuardError("");
    try {
      const currentUser = await fetchCurrentUser();
      if (requestId === validationId.current) {
        setUser(currentUser);
        setSessionStatus("authenticated");
        hasVerified.current = true;
      }
    } catch (error) {
      if (requestId !== validationId.current) return;
      if (error.status === 401) {
        setSessionStatus("unauthenticated");
        hasVerified.current = true;
        return;
      }
      setGuardError(error.message || "Unable to verify your session right now.");
      setSessionStatus("error");
      hasVerified.current = true;
    }
  }, []);

  useEffect(() => {
    if (isPublicPath) return undefined;
    // Only verify once initially. Subsequent navigations between protected paths
    // rely on the session cache in fetchCurrentUser (5-minute TTL).
    if (!hasVerified.current) {
      const timer = window.setTimeout(verifySession, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isPublicPath, verifySession]);

  useEffect(() => {
    function handleUnauthorized() {
      validationId.current += 1;
      setUser(null);
      setSessionStatus("unauthenticated");
      hasVerified.current = true;
    }
    function handleAuthenticated(event) {
      validationId.current += 1;
      setUser(event.detail?.user || null);
      setSessionStatus("authenticated");
      hasVerified.current = true;
    }
    function handleSessionEnded() {
      validationId.current += 1;
      setUser(null);
      setSessionStatus("unauthenticated");
      hasVerified.current = true;
    }
    window.addEventListener("fleetcare:unauthorized", handleUnauthorized);
    window.addEventListener("fleetcare:session-authenticated", handleAuthenticated);
    window.addEventListener("fleetcare:session-ended", handleSessionEnded);
    return () => {
      window.removeEventListener("fleetcare:unauthorized", handleUnauthorized);
      window.removeEventListener("fleetcare:session-authenticated", handleAuthenticated);
      window.removeEventListener("fleetcare:session-ended", handleSessionEnded);
    };
  }, []);

  useEffect(() => {
    if (sessionStatus === "unauthenticated" && !isPublicPath) {
      const returnPath = getSafeReturnPath(pathname);
      router.replace(returnPath ? `/login?next=${encodeURIComponent(returnPath)}` : "/login");
      return;
    }
    // Redirect authenticated users away from protected paths (dashboard, service-requests, etc.)
    // but allow them on truly public content pages (/about-us, /, /login, /signin, /signup, /register, /forgot-password)
    const protectedPaths = ["/dashboard", "/vehicles", "/diagnostics", "/maintenance", "/parts", "/reports", "/admin"];
    const isProtectedPath = protectedPaths.some((p) => pathname.startsWith(p));
    if (sessionStatus === "authenticated" && user && isPublicPath && !isProtectedPath && pathname !== "/") {
      const returnPath = getSafeReturnPath(new URLSearchParams(window.location.search).get("next"));
      router.replace(returnPath || "/dashboard");
    }
  }, [isPublicPath, pathname, router, sessionStatus, user]);

  if (isPublicPath) {
    return (
      <AuthSessionContext.Provider value={authSession}>
        {children}
      </AuthSessionContext.Provider>
    );
  }
  if (sessionStatus === "error") {
    return (
      <main className="auth-route-loading">
        <section className="auth-guard-error" role="alert">
          <h1>Unable to verify your session</h1>
          <p>{guardError}</p>
          <button className="auth-submit" onClick={verifySession} type="button">Try again</button>
          <Link href="/login">Go to sign in</Link>
        </section>
      </main>
    );
  }
  if (sessionStatus !== "authenticated") {
    return (
      <RouteSkeleton variant="session" />
    );
  }
  return (
    <AuthSessionContext.Provider value={authSession}>
      {children}
    </AuthSessionContext.Provider>
  );
}
