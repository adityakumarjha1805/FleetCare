"use client";

import Link from "next/link";

export default function PublicNavbar({ isHome = false }) {
  return (
    <header className="new-topbar">
      <nav className="new-nav" aria-label="Primary navigation">
        <Link href="/" className="new-brand" aria-label="Telfay homepage">
          <span className="new-brand-mark" aria-hidden="true" />
          <span className="new-brand-wordmark">Telfay</span>
        </Link>
        <div className="new-nav-links">
          {isHome ? (
            <>
              <a href="#features">Features</a>
              <a href="#workflow-story">How it works</a>
            </>
          ) : (
            <>
              <Link href="/#features">Features</Link>
              <Link href="/#workflow-story">How it works</Link>
            </>
          )}
          <Link href="/about-us">About Us</Link>
        </div>
        <div className="new-nav-actions">
          <Link href="/login" className="new-signin">
            Sign In
          </Link>
          <Link href="/signup" className="new-primary new-primary-small">
            Get Started{" "}
          </Link>
        </div>
      </nav>
    </header>
  );
}
