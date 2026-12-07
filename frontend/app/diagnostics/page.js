import DiagnosticManagement from "../../components/diagnostic-management";

export const instant = false;

export const metadata = {
  title: "Diagnostics | Telfay",
  description:
    "Review and manage vehicle diagnostic records, fault codes, and analysis results for your fleet.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DiagnosticsPage() {
  return <DiagnosticManagement />;
}
