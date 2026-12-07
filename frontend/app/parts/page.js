import PartsManagement from "../../components/parts-management";

export const instant = false;

export const metadata = {
  title: "Parts Management | Telfay",
  description: "Parts catalog and inventory for your fleet. Search, add, and manage replacement parts, components, and consumables.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function PartsPage() {
  return <PartsManagement />;
}
