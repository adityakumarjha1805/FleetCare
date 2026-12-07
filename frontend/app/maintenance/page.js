import MaintenanceManagement from "../../components/maintenance-management";

export const instant = false;

export const metadata = {
  title: "Maintenance | Telfay",
  description:
    "Track and manage vehicle maintenance schedules, overdue service, and completed service records for your fleet.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function MaintenancePage() {
  return <MaintenanceManagement />;
}
