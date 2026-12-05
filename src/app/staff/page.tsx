import { requirePage } from "@/lib/server/auth";
import StaffDashboard from "./dashboard";

export const metadata = { title: "Staff desk" };

export default async function StaffPage() {
  const v = await requirePage("staff");
  if (!v.centres.length) {
    return <p className="p-10 text-center">Your staff account is not assigned to a service centre yet. Ask an administrator.</p>;
  }
  return <StaffDashboard />;
}
