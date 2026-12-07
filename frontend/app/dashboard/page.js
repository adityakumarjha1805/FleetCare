import Dashboard from "../dashboard-client";

export const instant = false;

export const metadata = {
  title: "Dashboard | Telfay",
  description: "Telfay fleet management dashboard.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DashboardPage() {
  return <Dashboard />;
}
