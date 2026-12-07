import VehicleManagement from "../../components/vehicle-management";

export const metadata = {
  title: "Vehicles | Telfay",
  description: "Search, manage, and register vehicles in your Telfay fleet. Add, edit, and track vehicle information including make, model, and registration number.",
  robots: {
    index: false,
    follow: false,
  },
};

export const instant = false;

export default function VehiclesPage() {
  return <VehicleManagement />;
}
