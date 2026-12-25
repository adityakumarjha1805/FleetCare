import Link from "next/link";
import PublicFooter from "../../components/public-footer";
import PublicNavbar from "../../components/public-navbar";

export const metadata = {
  title: "Terms & Conditions",
  description:
    "Review the Terms & Conditions governing access to and use of the Telfay fleet management and AI-assisted diagnostic platform.",
};

const toc = [
  ["introduction", "1. Introduction and Acceptance"],
  ["eligibility", "2. Eligibility and Age Requirements"],
  ["account-registration", "3. Account Registration"],
  ["account-security", "4. Account Security"],
  ["acceptable-use", "5. Acceptable Use"],
  ["user-responsibilities", "6. User Responsibilities"],
  ["fleet-vehicle-info", "7. Fleet and Vehicle Information"],
  ["ai-disclaimer", "8. AI Diagnostic Disclaimer"],
  ["service-availability", "9. Service Availability"],
  ["intellectual-property", "10. Intellectual Property"],
  ["data-privacy", "11. Data and Privacy"],
  ["third-party-services", "12. Third-Party Services"],
  ["suspension-termination", "13. Suspension and Termination"],
  ["limitation-liability", "14. Limitation of Liability"],
  ["changes-to-terms", "15. Changes to Terms"],
  ["governing-law", "16. Governing Law"],
  ["contact-information", "17. Contact Information"],
];

export default function TermsAndConditionsPage() {
  return (
    <div className="public-page-shell">
      <PublicNavbar />

      <main className="public-main legal-main">
        <header className="legal-header">
          <p className="public-eyebrow">LEGAL DOCUMENTATION</p>
          <h1 className="public-h1">Terms &amp; Conditions</h1>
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
            <h2>1. Introduction and Acceptance</h2>
            <p>
              By accessing or using Telfay, operated by [COMPANY_LEGAL_NAME], you
              agree to be bound by these Terms &amp; Conditions. If you do not agree,
              do not use the platform.
            </p>
          </section>

          <section id="eligibility">
            <h2>2. Eligibility and Age Requirements</h2>
            <p>
              You must be at least 18 years of age to register for or sign in to
              Telfay. By checking the age confirmation box during registration or
              sign-in, you confirm that you meet this requirement.
            </p>
          </section>

          <section id="account-registration">
            <h2>3. Account Registration</h2>
            <p>
              You must provide accurate name and email information when creating an
              account and keep your account details up to date.
            </p>
          </section>

          <section id="account-security">
            <h2>4. Account Security</h2>
            <p>
              You are responsible for maintaining the confidentiality of your
              password and for all activity conducted under your account.
            </p>
          </section>

          <section id="acceptable-use">
            <h2>5. Acceptable Use</h2>
            <p>
              You agree not to misuse the platform, attempt unauthorized access to
              other users&apos; fleet records, bypass security controls, or interfere
              with service availability.
            </p>
          </section>

          <section id="user-responsibilities">
            <h2>6. User Responsibilities</h2>
            <p>
              You are solely responsible for the accuracy of vehicle, diagnostic,
              maintenance, and parts data entered into your workspace and for all
              operational decisions made using that data.
            </p>
          </section>

          <section id="fleet-vehicle-info">
            <h2>7. Fleet and Vehicle Information</h2>
            <p>
              You retain responsibility for the fleet and vehicle information you
              submit. Telfay organizes and displays those records to support your
              maintenance workflows.
            </p>
          </section>

          <section id="ai-disclaimer">
            <h2>8. AI Diagnostic Disclaimer</h2>
            <p>
              AI-assisted diagnostic outputs provided by Telfay are strictly
              informational and advisory. They do not constitute a confirmed
              mechanical diagnosis and must not replace physical vehicle inspections or
              advice from a qualified mechanic.
            </p>
          </section>

          <section id="service-availability">
            <h2>9. Service Availability</h2>
            <p>
              Telfay is provided on an &ldquo;as is&rdquo; and &ldquo;as
              available&rdquo; basis. We do not guarantee uninterrupted, error-free, or
              continuous availability.
            </p>
          </section>

          <section id="intellectual-property">
            <h2>10. Intellectual Property</h2>
            <p>
              The Telfay name, interface design, and software components remain the
              property of [COMPANY_LEGAL_NAME] and its licensors.
            </p>
          </section>

          <section id="data-privacy">
            <h2>11. Data and Privacy</h2>
            <p>
              Your use of Telfay is also governed by our{" "}
              <Link href="/privacy-policy">Privacy Policy</Link> and{" "}
              <Link href="/cookie-policy">Cookie Policy</Link>.
            </p>
          </section>

          <section id="third-party-services">
            <h2>12. Third-Party Services</h2>
            <p>
              Certain features, such as AI-assisted diagnostic analysis, rely on
              third-party providers. Telfay is not responsible for third-party
              service outages or external provider terms.
            </p>
          </section>

          <section id="suspension-termination">
            <h2>13. Suspension and Termination</h2>
            <p>
              Platform administrators may suspend or terminate accounts that violate
              these terms or pose a security or operational risk.
            </p>
          </section>

          <section id="limitation-liability">
            <h2>14. Limitation of Liability</h2>
            <p>
              To the extent permitted by applicable law, [COMPANY_LEGAL_NAME] shall
              not be liable for indirect, incidental, or consequential damages,
              vehicle downtime, or mechanical outcomes arising from use of the
              platform.
            </p>
          </section>

          <section id="changes-to-terms">
            <h2>15. Changes to Terms</h2>
            <p>
              We may revise these Terms &amp; Conditions periodically. Continued use
              after updates constitutes acceptance of the revised terms.
            </p>
          </section>

          <section id="governing-law">
            <h2>16. Governing Law</h2>
            <p>
              These Terms &amp; Conditions are governed by the laws of{" "}
              [GOVERNING_JURISDICTION], without regard to conflict-of-law principles.
            </p>
          </section>

          <section id="contact-information">
            <h2>17. Contact Information</h2>
            <p>
              For legal inquiries, contact: [COMPANY_LEGAL_NAME], [COMPANY_ADDRESS],
              [LEGAL_CONTACT_EMAIL].
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
