import { requirePage } from "@/lib/server/auth";
import CitizenDashboard from "./dashboard";

export const metadata = { title: "My queue" };

export default async function CitizenPage() {
  await requirePage("citizen");
  return <CitizenDashboard />;
}
