const variants = {
  session: { title: "Checking your session", layout: "dashboard" },
  dashboard: { title: "Loading dashboard", layout: "dashboard" },
  table: { title: "Loading records", layout: "table" },
  parts: { title: "Loading parts", layout: "cards" },
  reports: { title: "Loading reports", layout: "reports" },
  admin: { title: "Loading administration", layout: "admin" },
  agent: { title: "Loading diagnostic agent", layout: "agent" },
  agentResults: { title: "Loading saved diagnostic records", layout: "agent-results" },
  auth: { title: "Loading sign-in form", layout: "auth" },
  home: { title: "Loading Telfay", layout: "home" },
};

function SkeletonBlock({ className = "" }) {
  return <span className={`route-skeleton-block ${className}`} aria-hidden="true" />;
}

export function SkeletonRows({ count = 5 }) {
  return (
    <div className="route-skeleton-rows" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="route-skeleton-row" key={index}>
          <SkeletonBlock className="route-skeleton-avatar" />
          <div className="route-skeleton-row-copy">
            <SkeletonBlock className="route-skeleton-line" />
            <SkeletonBlock className="route-skeleton-line route-skeleton-line-short" />
          </div>
          <SkeletonBlock className="route-skeleton-line route-skeleton-line-action" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div className="route-skeleton-cards" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="route-skeleton-card" key={index}>
          <SkeletonBlock className="route-skeleton-line route-skeleton-line-short" />
          <SkeletonBlock className="route-skeleton-value" />
          <SkeletonBlock className="route-skeleton-line" />
        </div>
      ))}
    </div>
  );
}

export default function RouteSkeleton({ variant = "table" }) {
  const config = variants[variant] || variants.table;

  return (
    <section
      className={`route-skeleton route-skeleton-${config.layout}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={config.title}
    >
      <span className="sr-only">{config.title}…</span>
      <div className="route-skeleton-content" aria-hidden="true">
        {config.layout === "auth" ? (
          <section className="route-skeleton-auth-card">
            <SkeletonBlock className="route-skeleton-logo" />
            <SkeletonBlock className="route-skeleton-heading" />
            <SkeletonBlock className="route-skeleton-line" />
            <SkeletonBlock className="route-skeleton-input" />
            <SkeletonBlock className="route-skeleton-input" />
            <SkeletonBlock className="route-skeleton-button" />
          </section>
        ) : (
          <>
            {config.layout !== "agent-results" && (
              <header className="route-skeleton-heading-group">
                <SkeletonBlock className="route-skeleton-line route-skeleton-line-short" />
                <SkeletonBlock className="route-skeleton-heading" />
                <SkeletonBlock className="route-skeleton-line route-skeleton-line-wide" />
              </header>
            )}
            {config.layout === "dashboard" && (
              <>
                <SkeletonCards />
                <div className="route-skeleton-panels">
                  <section className="route-skeleton-panel"><SkeletonRows count={3} /></section>
                  <section className="route-skeleton-panel"><SkeletonRows count={3} /></section>
                </div>
              </>
            )}
            {config.layout === "table" && (
              <>
                <SkeletonCards count={3} />
                <section className="route-skeleton-panel">
                  <SkeletonBlock className="route-skeleton-toolbar" />
                  <SkeletonRows />
                </section>
              </>
            )}
            {config.layout === "cards" && (
              <>
                <SkeletonBlock className="route-skeleton-toolbar" />
                <SkeletonCards count={6} />
                <section className="route-skeleton-panel"><SkeletonRows count={3} /></section>
              </>
            )}
            {config.layout === "reports" && (
              <>
                <SkeletonBlock className="route-skeleton-toolbar" />
                <SkeletonCards count={5} />
                <div className="route-skeleton-panels">
                  <section className="route-skeleton-panel route-skeleton-chart" />
                  <section className="route-skeleton-panel route-skeleton-chart" />
                  <section className="route-skeleton-panel route-skeleton-chart" />
                  <section className="route-skeleton-panel route-skeleton-chart" />
                </div>
              </>
            )}
            {config.layout === "admin" && (
              <>
                <SkeletonBlock className="route-skeleton-toolbar" />
                <SkeletonCards count={5} />
                <section className="route-skeleton-panel"><SkeletonRows /></section>
              </>
            )}
            {config.layout === "agent" && (
              <div className="route-skeleton-panels">
                <section className="route-skeleton-panel route-skeleton-chart" />
                <section className="route-skeleton-panel route-skeleton-chart" />
              </div>
            )}
            {config.layout === "agent-results" && (
              <div className="route-skeleton-panels">
                <section className="route-skeleton-panel route-skeleton-chart" />
                <section className="route-skeleton-panel route-skeleton-chart" />
              </div>
            )}
            {config.layout === "home" && (
              <div className="route-skeleton-panels">
                <section className="route-skeleton-panel route-skeleton-chart" />
                <section className="route-skeleton-panel route-skeleton-chart" />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
