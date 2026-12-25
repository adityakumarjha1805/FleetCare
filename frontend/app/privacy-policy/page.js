import Link from "next/link";
import PublicFooter from "../../components/public-footer";
import PublicNavbar from "../../components/public-navbar";

export const metadata = {
  title: "Privacy Policy",
  description:
    "Read Telfay's Privacy Policy to understand how account information, vehicle and fleet records, cookies, and AI diagnostic data are processed.",
};

const toc = [
  ["introduction", "1. Introduction"],
  ["information-we-collect", "2. Information We Collect"],
  ["personal-information", "3. Personal Information"],
  ["account-information", "4. Account Information"],
  ["vehicle-fleet-information", "5. Vehicle and Fleet Information"],
  ["how-we-use-information", "6. How We Use Information"],
  ["ai-diagnostic-processing", "7. AI Diagnostic Data Processing"],
  ["cookies-technologies", "8. Cookies and Similar Technologies"],
  ["data-sharing", "9. Data Sharing and Third-Party Services"],
  ["data-storage-security", "10. Data Storage and Security"],
  ["data-retention", "11. Data Retention"],
  ["user-rights", "12. User Rights and Choices"],
  ["account-deletion", "13. Account Deletion and Data Removal"],
  ["childrens-privacy", "14. Children's Privacy and Age Restrictions"],
  ["policy-changes", "15. Changes to This Privacy Policy"],
  ["contact-information", "16. Contact Information"],
];

export default function PrivacyPolicyPage() {
  return (
    <div className="public-page-shell">
      <PublicNavbar />

      <main className="public-main legal-main">
        <header className="legal-header">
          <p className="public-eyebrow">LEGAL DOCUMENTATION</p>
          <h1 className="public-h1">Privacy Policy</h1>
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
          <section id="introduction">
            <h2>1. Introduction</h2>
            <p>
              This Privacy Policy explains how Telfay (&ldquo;[COMPANY_LEGAL_NAME]&rdquo;,
              &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) collects, uses,
              stores, and handles information when you use the Telfay fleet management
              and vehicle maintenance platform.
            </p>
          </section>

          <section id="information-we-collect">
            <h2>2. Information We Collect</h2>
            <p>
              We collect information you provide directly when creating an account,
              registering vehicles, logging diagnostic trouble codes, scheduling
              maintenance, submitting service or parts requests, and managing
              inventory.
            </p>
          </section>

          <section id="personal-information">
            <h2>3. Personal Information</h2>
            <p>
              Personal information collected by Telfay is limited to the details
              needed to operate your account, such as your name and email address.
            </p>
          </section>

          <section id="account-information">
            <h2>4. Account Information</h2>
            <p>
              When you register or sign in, we store your name, normalized email
              address, a hashed representation of your password, account role
              (&ldquo;user&rdquo; or &ldquo;admin&rdquo;), account status, and
              onboarding completion status.
            </p>
          </section>

          <section id="vehicle-fleet-information">
            <h2>5. Vehicle and Fleet Information</h2>
            <p>
              You may store fleet operational records including vehicle names,
              registration numbers, makes, models, years, vehicle types, odometer
              readings, health statuses, diagnostic trouble codes, maintenance
              records, service requests, and parts requests.
            </p>
          </section>

          <section id="how-we-use-information">
            <h2>6. How We Use Information</h2>
            <p>
              We use collected information to authenticate users, scope fleet records
              to authorized accounts, calculate vehicle health status, send workflow
              notifications, generate operational reports, and maintain administrative
              audit logs.
            </p>
          </section>

          <section id="ai-diagnostic-processing">
            <h2>7. AI Diagnostic Data Processing</h2>
            <p>
              When you request AI-assisted diagnostic analysis for a diagnostic record,
              Telfay sends the relevant diagnostic details (such as trouble code,
              description, severity, odometer, and vehicle make/model/year/type, plus
              recent vehicle diagnostic and maintenance context) to our configured AI
              provider (Google Gemini, with automatic fallback to OpenRouter when
              configured) to generate an advisory summary. AI outputs are informational
              only.
            </p>
          </section>

          <section id="cookies-technologies">
            <h2>8. Cookies and Similar Technologies</h2>
            <p>
              Telfay uses an essential <code>httpOnly</code> authentication cookie
              (<code>fleetcareAccessToken</code>) to maintain signed-in sessions and
              browser <code>localStorage</code> to remember your cookie consent
              preferences. For full details, see our{" "}
              <Link href="/cookie-policy">Cookie Policy</Link>.
            </p>
          </section>

          <section id="data-sharing">
            <h2>9. Data Sharing and Third-Party Services</h2>
            <p>
              We do not sell your personal information. Operational data may be
              processed by infrastructure and AI service providers strictly as needed
              to run the platform, including MongoDB database hosting, application
              hosting providers, and AI diagnostic providers (Google Gemini and
              OpenRouter when enabled).
            </p>
          </section>

          <section id="data-storage-security">
            <h2>10. Data Storage and Security</h2>
            <p>
              Account and fleet data are stored in MongoDB. Passwords are hashed
              before storage, authentication cookies are configured as{" "}
              <code>httpOnly</code>, and API endpoints enforce authentication,
              role-based authorization, rate limiting, and origin checks. No system
              can guarantee absolute security.
            </p>
          </section>

          <section id="data-retention">
            <h2>11. Data Retention</h2>
            <p>
              We retain account and fleet records for as long as your account remains
              active or as needed to preserve operational and administrative audit
              history.
            </p>
          </section>

          <section id="user-rights">
            <h2>12. User Rights and Choices</h2>
            <p>
              You can review and update your fleet records within the application,
              manage optional cookie preferences at any time, or request account
              assistance through your platform administrator or the contact channel
              below.
            </p>
          </section>

          <section id="account-deletion">
            <h2>13. Account Deletion and Data Removal</h2>
            <p>
              Platform administrators can archive or permanently delete user accounts.
              Accounts with linked fleet history are archived to preserve operational
              records while removing active login access.
            </p>
          </section>

          <section id="childrens-privacy">
            <h2>14. Children&apos;s Privacy and Age Restrictions</h2>
            <p>
              Telfay is intended for users who are 18 years of age or older. We do not
              knowingly collect personal information from anyone under 18.
            </p>
          </section>

          <section id="policy-changes">
            <h2>15. Changes to This Privacy Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. Updated versions
              will be posted on this page with a revised &ldquo;Last Updated&rdquo;
              date.
            </p>
          </section>

          <section id="contact-information">
            <h2>16. Contact Information</h2>
            <p>
              For privacy-related questions, please contact: [COMPANY_LEGAL_NAME],
              [COMPANY_ADDRESS], [PRIVACY_CONTACT_EMAIL].
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
