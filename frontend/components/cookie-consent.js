"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const CONSENT_STORAGE_KEY = "telfay_cookie_consent_v1";

function readStoredConsent() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.essential === true) {
      return {
        essential: true,
        functional: Boolean(parsed.functional),
        updatedAt: parsed.updatedAt || null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredConsent(functional) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        essential: true,
        functional: Boolean(functional),
        updatedAt: new Date().toISOString(),
      }),
    );
  } catch {
    // Ignore storage quota / privacy-mode errors without breaking the UI.
  }
}

export default function CookieConsent() {
  const [showBanner, setShowBanner] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [functionalEnabled, setFunctionalEnabled] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const existing = readStoredConsent();
      if (!existing) {
        setShowBanner(true);
      } else {
        setFunctionalEnabled(existing.functional);
      }
    }, 0);

    function handleOpenPreferences() {
      const current = readStoredConsent();
      setFunctionalEnabled(current ? current.functional : false);
      setShowPreferences(true);
      setShowBanner(false);
    }

    window.addEventListener("telfay:open-cookie-preferences", handleOpenPreferences);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("telfay:open-cookie-preferences", handleOpenPreferences);
    };
  }, []);

  function acceptAll() {
    setFunctionalEnabled(true);
    writeStoredConsent(true);
    setShowBanner(false);
    setShowPreferences(false);
  }

  function rejectOptional() {
    setFunctionalEnabled(false);
    writeStoredConsent(false);
    setShowBanner(false);
    setShowPreferences(false);
  }

  function savePreferences() {
    writeStoredConsent(functionalEnabled);
    setShowBanner(false);
    setShowPreferences(false);
  }

  if (!showBanner && !showPreferences) {
    return null;
  }

  return (
    <>
      {showBanner && (
        <aside
          className="cookie-banner"
          role="region"
          aria-label="Cookie consent"
        >
          <div className="cookie-banner-content">
            <p className="cookie-banner-text">
              We use cookies to provide essential website functionality and improve
              your experience. You can manage your cookie preferences at any time.{" "}
              <Link href="/cookie-policy" className="cookie-banner-link">
                Read our Cookie Policy
              </Link>
              .
            </p>
            <div className="cookie-banner-actions">
              <button
                type="button"
                className="cookie-btn cookie-btn-secondary"
                onClick={rejectOptional}
              >
                Reject Optional Cookies
              </button>
              <button
                type="button"
                className="cookie-btn cookie-btn-secondary"
                onClick={() => setShowPreferences(true)}
              >
                Manage Preferences
              </button>
              <button
                type="button"
                className="cookie-btn cookie-btn-primary"
                onClick={acceptAll}
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {showPreferences && (
        <div
          className="cookie-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-preferences-title"
        >
          <div className="cookie-modal">
            <div className="cookie-modal-header">
              <h2 id="cookie-preferences-title">Cookie Preferences</h2>
              <button
                type="button"
                className="cookie-modal-close"
                onClick={() => {
                  setShowPreferences(false);
                  if (!readStoredConsent()) setShowBanner(true);
                }}
                aria-label="Close cookie preferences"
              >
                ×
              </button>
            </div>

            <p className="cookie-modal-intro">
              Choose which optional cookies you allow. Essential cookies remain active
              to support authentication and core security.{" "}
              <Link href="/cookie-policy" className="cookie-banner-link">
                Learn more
              </Link>
              .
            </p>

            <div className="cookie-pref-list">
              <div className="cookie-pref-item">
                <div>
                  <h3>Essential Cookies</h3>
                  <p>
                    Required for authentication sessions and core platform security.
                  </p>
                </div>
                <span className="cookie-always-active">Always Active</span>
              </div>

              <label className="cookie-pref-item cookie-pref-toggle" htmlFor="cookie-functional-toggle">
                <div>
                  <h3>Functional Cookies</h3>
                  <p>
                    Optional preferences that remember non-essential UI choices.
                  </p>
                </div>
                <input
                  id="cookie-functional-toggle"
                  type="checkbox"
                  checked={functionalEnabled}
                  onChange={(event) => setFunctionalEnabled(event.target.checked)}
                />
              </label>
            </div>

            <div className="cookie-modal-actions">
              <button
                type="button"
                className="cookie-btn cookie-btn-secondary"
                onClick={rejectOptional}
              >
                Reject Optional
              </button>
              <button
                type="button"
                className="cookie-btn cookie-btn-primary"
                onClick={savePreferences}
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
