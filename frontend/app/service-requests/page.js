import ServiceRequestManagement from "../../components/service-request-management";

export const instant = false;

export const metadata = {
  title: "Service Requests | Telfay",
  description:
    "Create and manage service requests for your fleet vehicles. Track work orders, assign technicians, and monitor service progress.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ServiceRequestsPage() {
  return <ServiceRequestManagement />;
}
