import AdminPanel from "../../components/admin-panel";

export const metadata = {
  title: "Admin Panel | Telfay",
  description: "Platform administration dashboard for user management, part inventory, and system oversight.",
  robots: {
    index: false,
    follow: false,
  },
};

export const instant = false;

export default function AdminPage() {
  return <AdminPanel />;
}
