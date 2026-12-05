import { requirePage } from "@/lib/server/auth";
import DisplayBoard from "./board";

export const metadata = { title: "Public display" };

// Staff-only. The feed contains token and counter numbers, never personal data.
export default async function DisplayPage({ searchParams }: { searchParams: Promise<{ centreId?: string }> }) {
  const v = await requirePage("staff");
  const { centreId } = await searchParams;
  const id = centreId && v.centres.includes(centreId) ? centreId : v.centres[0];
  if (!id) return <p className="p-10">No centre assigned.</p>;
  return <DisplayBoard centreId={id} />;
}
