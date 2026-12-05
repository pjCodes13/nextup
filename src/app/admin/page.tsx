import { requirePage } from "@/lib/server/auth";
import AdminDashboard from "./dashboard";

export const metadata = { title: "Administration" };

export default async function AdminPage() {
  await requirePage("admin");
  return <AdminDashboard />;
}
