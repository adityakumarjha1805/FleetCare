import AIDiagnosticAgent from "../../components/ai-diagnostic-agent";

export const instant = false;

export const metadata = {
  title: "AI Diagnostic Agent | Telfay",
  description:
    "Review clearly labeled sample diagnostic explanations and maintenance suggestions.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AIDiagnosticAgentPage() {
  return <AIDiagnosticAgent />;
}
