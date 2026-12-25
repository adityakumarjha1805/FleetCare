import PublicFooter from "../../components/public-footer";
import PublicNavbar from "../../components/public-navbar";

export const metadata = {
  title: "Cookie Policy",
  description:
    "Learn how Telfay uses essential authentication cookies, browser storage, and optional functional cookie preferences.",
};

const toc = [
  ["what-are-cookies", "1. What Are Cookies?"],
  ["why-we-use-cookies", "2. Why We Use Cookies"],
  ["essential-cookies", "3. Essential Cookies"],
  ["auth-session-cookies", "4. Authentication and Session Cookies"],
  ["functional-cookies", "5. Functional Cookies"],
  ["analytics-cookies", "6. Analytics Cookies"],
  ["third-party-cookies", "7. Third-Party Cookies"],
  ["cookie-duration", "8. Cookie Duration"],
  ["managing-preferences", "9. Managing Cookie Preferences"],
  ["changes-to-policy", "10. Changes to Cookie Policy"],
  ["contact-information", "11. Contact Information"],
];

export default function CookiePolicyPage() {
  return (
    <div className="public-page-shell">
      <PublicNavbar />

      <main className="public-main legal-main">
        <header className="legal-header">
          <p className="public-eyebrow">LEGAL DOCUMENTATION</p>
          <h1 className="public-h1">Cookie Policy</h1>
          <div className="legal-meta">
            <span>Effective Date: [EFFECTIVE_DATE_PLACEHOLDER]</span>
            <span>Last Updated: December 22, 2026</span>
          </div>
        </header>

        <nav className="legal-toc" aria-label="Table of contents">
          <h2>Table of Contents</h2>
          <ol>
            {toc.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`}>{label}</a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="legal-content">
          <section id="what-are-cookies">
            <h2>1. What Are Cookies?</h2>
            <p>
              Cookies are small text files stored by your browser when you visit a
              website. Similar browser storage technologies, such as{" "}
              <code>localStorage</code>, allow web applications to remember settings
              on your device.
            </p>
          </section>

          <section id="why-we-use-cookies">
            <h2>2. Why We Use Cookies</h2>
            <p>
              Telfay uses cookies and browser storage strictly to support secure user
              authentication and to remember your cookie consent preferences.
            </p>
          </section>

          <section id="essential-cookies">
            <h2>3. Essential Cookies</h2>
            <p>
              Essential cookies and storage are required for core platform operation,
              including keeping you signed in securely and remembering your cookie
              preference selection (<code>telfay_cookie_consent_v1</code> in{" "}
              <code>localStorage</code>). Essential cookies are always active.
            </p>
          </section>

          <section id="auth-session-cookies">
            <h2>4. Authentication and Session Cookies</h2>
            <p>
              When you sign in, the Telfay backend sets an <code>httpOnly</code>{" "}
              session cookie named <code>fleetcareAccessToken</code> scoped to{" "}
              <code>/api</code>. This cookie carries your signed JWT session token and
              is not accessible to client-side JavaScript.
            </p>
          </section>

          <section id="functional-cookies">
            <h2>5. Functional Cookies</h2>
            <p>
              Optional functional preferences are disabled by default and are only
              enabled if you choose to accept them in the Cookie Consent banner or
              Cookie Preferences panel.
            </p>
          </section>

          <section id="analytics-cookies">
            <h2>6. Analytics Cookies</h2>
            <p>
              Telfay does not currently use analytics or advertising cookies.
            </p>
          </section>

          <section id="third-party-cookies">
            <h2>7. Third-Party Cookies</h2>
            <p>
              Telfay does not set third-party advertising or tracking cookies.
            </p>
          </section>

          <section id="cookie-duration">
            <h2>8. Cookie Duration</h2>
            <p>
              The <code>fleetcareAccessToken</code> authentication cookie expires
              after 1 hour (or sooner if you sign out). Your cookie consent choice in{" "}
              <code>localStorage</code> persists until you update it or clear browser
              storage.
            </p>
          </section>

          <section id="managing-preferences">
            <h2>9. Managing Cookie Preferences</h2>
            <p>
              You can update your cookie preferences at any time using the
              &ldquo;Cookie Settings&rdquo; button in the website footer, or by
              clearing cookies and site data in your browser settings.
            </p>
          </section>

          <section id="changes-to-policy">
            <h2>10. Changes to Cookie Policy</h2>
            <p>
              We may update this Cookie Policy if our cookie or storage usage
              changes. Any updates will be posted on this page.
            </p>
          </section>

          <section id="contact-information">
            <h2>11. Contact Information</h2>
            <p>
              For questions about this Cookie Policy, contact: [COMPANY_LEGAL_NAME],
              [COMPANY_ADDRESS], [PRIVACY_CONTACT_EMAIL].
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
