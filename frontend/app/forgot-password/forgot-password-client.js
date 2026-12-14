"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getApiBaseUrl } from "../../lib/api-client";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function apiPost(path, body) {
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw new Error(payload?.error?.message || "Request failed. Please try again.");
  }
  return payload.data;
}

export default function ForgotPasswordClient() {
  const router = useRouter();
  const [step, setStep] = useState("email"); // email | notfound | reset
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleCheckEmail(event) {
    event.preventDefault();
    setError("");
    const trimmedEmail = email.trim().toLowerCase();
    if (!emailPattern.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    setIsSubmitting(true);
    try {
      const data = await apiPost("check-email", { email: trimmedEmail });
      if (data.exists) {
        // Request a reset token (sent via email in production).
        await apiPost("request-reset", { email: trimmedEmail }).catch(() => {});
        setStep("reset");
      } else {
        setStep("notfound");
      }
    } catch (err) {
      setError(err.message || "Unable to check email. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleReset(event) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError("Password must be 72 bytes or fewer.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!token.trim()) {
      setError("Enter the reset code sent to your email.");
      return;
    }
    setIsSubmitting(true);
    try {
      await apiPost("reset-password", {
        email: email.trim().toLowerCase(),
        otp: token.trim(),
        password,
      });
      router.replace("/login?reset=success");
    } catch (err) {
      setError(err.message || "Unable to reset password. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="forgot-title">
        <Link className="auth-brand" href="/" aria-label="Telfay">
          <span className="auth-brand-mark" aria-hidden="true" />
          <span className="new-brand-wordmark">Telfay</span>
        </Link>

        <div className="auth-heading">
          <p className="eyebrow">ACCOUNT RECOVERY</p>
          <h1 id="forgot-title">Forgot Password?</h1>
          <p>
            {step === "reset"
              ? "Enter your new password below."
              : step === "notfound"
                ? "We couldn't find that account."
                : "Enter your email to reset your password."}
          </p>
        </div>

        {error && (
          <p className="auth-message auth-error" role="alert">{error}</p>
        )}

        {step === "email" && (
          <form className="auth-form" onSubmit={handleCheckEmail} noValidate>
            <div className="auth-field">
              <label htmlFor="forgot-email">Email</label>
              <input
                autoComplete="email"
                id="forgot-email"
                name="email"
                onChange={(e) => setEmail(e.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            <button className="auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Checking…" : "Continue"}
            </button>
          </form>
        )}

        {step === "notfound" && (
          <div>
            <p className="auth-message" role="alert">
              No account found with this email. Please create an account first.
            </p>
            <Link className="auth-submit" href="/signup" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
              Create account
            </Link>
            <p className="auth-switch">
              <button type="button" onClick={() => { setStep("email"); setError(""); }} style={{ background: "none", border: 0, color: "#00376C", cursor: "pointer", textDecoration: "underline" }}>
                Try a different email
              </button>
            </p>
          </div>
        )}

        {step === "reset" && (
          <form className="auth-form" onSubmit={handleReset} noValidate>
            <div className="auth-field">
              <label htmlFor="reset-token">Reset code</label>
              <input
                autoComplete="one-time-code"
                id="reset-token"
                name="token"
                onChange={(e) => setToken(e.target.value)}
                required
                type="text"
                value={token}
              />
              <small style={{ color: "var(--muted)" }}>Enter the code sent to your email.</small>
            </div>
            <div className="auth-field">
              <label htmlFor="reset-password">New password</label>
              <div className="auth-password-control">
                <input
                  autoComplete="new-password"
                  id="reset-password"
                  name="password"
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  type="button"
                >
                  <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
                    <path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
                    {showPassword ? <path d="m4 4 16 16M10.6 10.6a2 2 0 0 0 2.8 2.8" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" /> : <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" />}
                  </svg>
                </button>
              </div>
            </div>
            <div className="auth-field">
              <label htmlFor="reset-confirm">Confirm password</label>
              <input
                autoComplete="new-password"
                id="reset-confirm"
                name="confirmPassword"
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
              />
            </div>
            <button className="auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Resetting…" : "Reset Password"}
            </button>
          </form>
        )}

        <p className="auth-switch">
          Remember your password? <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
