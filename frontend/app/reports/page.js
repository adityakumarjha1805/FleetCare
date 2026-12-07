import ReportsManagement from "../../components/reports-management";

export const instant = false;

export const metadata = {
  title: "Reports & Analytics | Telfay",
  description: "View fleet operation reports including maintenance history, diagnostic summaries, and vehicle analytics.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ReportsPage() {
  return <ReportsManagement />;
}
