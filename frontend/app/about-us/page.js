import Link from "next/link";
import PublicFooter from "../../components/public-footer";
import PublicNavbar from "../../components/public-navbar";

export const metadata = {
  title: "About Us",
  description:
    "Learn about Telfay, a modern fleet management and vehicle maintenance technology platform for vehicle health monitoring, maintenance, parts inventory, and AI-assisted diagnostics.",
};

const journeySteps = [
  {
    phase: "Foundation",
    title: "Centralizing Fleet Records",
    description:
      "Telfay began with a clear goal: replace fragmented spreadsheets and disconnected workshop logs with a single structured workspace for vehicle records.",
  },
  {
    phase: "Operations",
    title: "Maintenance, Service Requests & Parts",
    description:
      "We expanded the platform with maintenance scheduling, work order tracking, service request workflows, and spare parts inventory management.",
  },
  {
    phase: "Intelligence",
    title: "AI-Assisted Diagnostic Triage",
    description:
      "We integrated advisory AI diagnostic analysis to help teams interpret diagnostic trouble codes alongside vehicle and maintenance context.",
  },
  {
    phase: "Connected Platform",
    title: "Web & Mobile Fleet Visibility",
    description:
      "Today, Telfay continues to evolve across web and mobile so fleet operators and maintenance teams can stay aligned from anywhere.",
  },
];

const coreValues = [
  {
    title: "Innovation",
    description:
      "Applying practical technology, including AI-assisted diagnostics, to solve everyday fleet maintenance challenges.",
  },
  {
    title: "Reliability",
    description:
      "Building dependable workflows that fleet operators can trust for daily vehicle tracking and service coordination.",
  },
  {
    title: "Transparency",
    description:
      "Keeping maintenance history, diagnostic records, and administrative audit trails clear and traceable.",
  },
  {
    title: "Customer Focus",
    description:
      "Designing straightforward tools around the real needs of fleet managers, operators, and maintenance teams.",
  },
  {
    title: "Security",
    description:
      "Protecting account and fleet data through authenticated access controls, role-based permissions, and careful engineering.",
  },
  {
    title: "Continuous Improvement",
    description:
      "Iterating steadily on platform stability, usability, and diagnostic capabilities based on operational needs.",
  },
];

const capabilities = [
  {
    title: "Fleet Management",
    description:
      "Organize vehicle profiles, registration numbers, odometer readings, and human-readable vehicle IDs in one centralized registry.",
  },
  {
    title: "Vehicle Health Monitoring",
    description:
      "Track vehicle health status across Healthy, Needs Attention, and Critical states based on active diagnostics and maintenance.",
  },
  {
    title: "Maintenance Management",
    description:
      "Schedule and track upcoming, overdue, and completed maintenance work orders with clear service histories.",
  },
  {
    title: "Parts & Inventory Management",
    description:
      "Maintain a spare-parts catalog, monitor stock levels, process parts requests, and log inventory adjustments.",
  },
  {
    title: "AI-Powered Diagnostics",
    description:
      "Analyze diagnostic trouble codes (DTCs) with advisory AI summaries, possible causes, and recommended inspection steps.",
  },
  {
    title: "Fleet Insights",
    description:
      "Review operational summaries, maintenance trends, and administrative audit logs to support informed decisions.",
  },
];

const differentiators = [
  "Centralized fleet information across vehicles, diagnostics, and service history.",
  "Vehicle health visibility derived from active diagnostic codes and maintenance status.",
  "Organized maintenance tracking with structured work orders and service requests.",
  "AI-assisted diagnostics with automatic provider fallback for resilient advisory support.",
  "Connected fleet management capabilities designed for both web and mobile access.",
];

const milestones = [
  "Built the core Telfay web platform with role-based authentication and fleet vehicle management.",
  "Delivered end-to-end diagnostic logging, maintenance work orders, service requests, and parts inventory workflows.",
  "Implemented platform administration with atomic stock adjustments, human-readable IDs, and readable audit logs.",
  "Added AI-assisted diagnostic analysis with configurable primary and fallback providers.",
  "Established the Telfay Mobile companion application foundation for Android and iOS.",
];

export default function AboutUsPage() {
  return (
    <div className="public-page-shell">
      <PublicNavbar />

      <main className="public-main">
        {/* Section 1: Company Introduction */}
        <section className="about-hero">
          <div className="about-hero-grid">
            <div>
              <p className="public-eyebrow">ABOUT TELFAY</p>
              <h1 className="public-h1">About Telfay</h1>
              <p className="about-lead">
                Telfay is a modern fleet management and vehicle maintenance technology
                platform built to help fleet operators organize vehicle information,
                monitor fleet health, manage maintenance, and make informed operational
                decisions.
              </p>
              <div className="about-cta-row">
                <Link href="/signup" className="new-primary">
                  Get Started
                </Link>
                <Link href="/login" className="new-secondary">
                  Sign In
                </Link>
              </div>
            </div>

            <div className="about-hero-visual" aria-hidden="true">
              <div className="about-visual-card">
                <span className="about-visual-badge">Telfay Workspace</span>
                <h2>Unified Fleet Operations</h2>
                <ul>
                  <li>Centralized vehicle registry &amp; health status</li>
                  <li>Maintenance work orders &amp; service requests</li>
                  <li>Parts inventory &amp; stock audit trail</li>
                  <li>AI-assisted diagnostic triage</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Our Story & Journey */}
        <section className="public-section">
          <p className="public-eyebrow">OUR STORY &amp; JOURNEY</p>
          <h2>Built for practical fleet operations</h2>
          <p className="public-section-intro">
            Fleet teams often juggle scattered spreadsheets, manual service logs, and
            unclear fault codes. Telfay was created to bring these workflows together in
            one clear, dependable platform.
          </p>
          <div className="about-timeline">
            {journeySteps.map((step) => (
              <article className="about-timeline-item" key={step.phase}>
                <span className="about-timeline-phase">{step.phase}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Section 3: Mission & Vision */}
        <section className="public-section">
          <p className="public-eyebrow">MISSION &amp; VISION</p>
          <div className="about-two-col">
            <article className="public-card public-card-accent">
              <h2>Our Mission</h2>
              <p>
                Simplify fleet operations through intelligent technology, reliable
                vehicle information, and proactive maintenance management.
              </p>
            </article>
            <article className="public-card">
              <h2>Our Vision</h2>
              <p>
                Contribute to a future where fleet operations are smarter, more
                efficient, connected, and data-driven.
              </p>
            </article>
          </div>
        </section>

        {/* Section 4: Our Core Values */}
        <section className="public-section">
          <p className="public-eyebrow">OUR CORE VALUES</p>
          <h2>Principles that guide our platform</h2>
          <div className="about-three-col">
            {coreValues.map((value) => (
              <article className="public-card" key={value.title}>
                <h3>{value.title}</h3>
                <p>{value.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Section 5: What We Do */}
        <section className="public-section">
          <p className="public-eyebrow">WHAT WE DO</p>
          <h2>Core capabilities in Telfay</h2>
          <div className="about-three-col">
            {capabilities.map((item) => (
              <article className="public-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Section 6: Our Unique Selling Proposition */}
        <section className="public-section">
          <p className="public-eyebrow">WHY TELFAY</p>
          <h2>What sets Telfay apart</h2>
          <div className="public-card">
            <ul className="public-check-list">
              {differentiators.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 7: Leadership & Management */}
        <section className="public-section">
          <p className="public-eyebrow">LEADERSHIP &amp; MANAGEMENT</p>
          <h2>Focused on engineering and operational clarity</h2>
          <div className="public-card">
            <p>
              Telfay is developed with a product-first engineering mindset dedicated to
              building reliable fleet software. Rather than overcomplicating daily
              operations, our focus is on delivering clear workflows, accurate data
              models, and dependable tools for fleet managers and maintenance teams.
            </p>
          </div>
        </section>

        {/* Section 8: Achievements & Milestones */}
        <section className="public-section">
          <p className="public-eyebrow">ACHIEVEMENTS &amp; MILESTONES</p>
          <h2>Platform development milestones</h2>
          <div className="public-card">
            <ul className="public-check-list">
              {milestones.map((milestone) => (
                <li key={milestone}>{milestone}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 9: Our Business Approach */}
        <section className="public-section">
          <p className="public-eyebrow">OUR BUSINESS APPROACH</p>
          <h2>How we build and operate</h2>
          <div className="about-three-col">
            <article className="public-card">
              <h3>Understanding Customer Needs</h3>
              <p>Designing features around real fleet maintenance and diagnostic workflows.</p>
            </article>
            <article className="public-card">
              <h3>Building Practical Solutions</h3>
              <p>Keeping interfaces clean, responsive, and easy to adopt without clutter.</p>
            </article>
            <article className="public-card">
              <h3>Prioritizing Reliability &amp; Protection</h3>
              <p>Safeguarding operational records with structured validation and access controls.</p>
            </article>
          </div>
        </section>

        {/* Section 10: Future Goals & Commitment */}
        <section className="public-section about-cta-banner">
          <div>
            <p className="public-eyebrow">FUTURE GOALS &amp; COMMITMENT</p>
            <h2>Committed to smarter fleet operations</h2>
            <p>
              We are committed to continuously improving fleet management, enhancing
              AI-assisted diagnostics, expanding mobile capabilities, streamlining
              maintenance workflows, delivering clearer operational insights, and
              maintaining secure, reliable technology.
            </p>
          </div>
          <div className="about-cta-row">
            <Link href="/signup" className="new-primary">
              Create your workspace
            </Link>
            <Link href="/privacy-policy" className="new-secondary">
              Privacy Policy
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
