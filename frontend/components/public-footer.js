"use client";

import Link from "next/link";

export default function PublicFooter() {
  function openCookieSettings() {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("telfay:open-cookie-preferences"));
    }
  }

  return (
    <footer className="new-footer">
      <div>
        <Link href="/" className="new-brand" aria-label="Telfay home">
          <span className="new-brand-mark new-brand-mark-small" aria-hidden="true" />
          <span className="new-brand-wordmark">Telfay</span>
        </Link>
        <p>Clearer fleet operations, all in one place.</p>
        <span>
          © <code>2026</code> Telfay. All rights reserved.
        </span>
      </div>
      <nav className="new-footer-links" aria-label="Legal and company links">
        <Link href="/about-us">About Us</Link>
        <Link href="/privacy-policy">Privacy Policy</Link>
        <Link href="/terms-and-conditions">Terms &amp; Conditions</Link>
        <Link href="/cookie-policy">Cookie Policy</Link>
        <button
          type="button"
          className="new-footer-cookie-btn"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>
      </nav>
    </footer>
  );
}
