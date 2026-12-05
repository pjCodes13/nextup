import { requirePage } from "@/lib/server/auth";
import ProfileForm from "./profile-form";

export const metadata = { title: "Complete your profile" };

export default async function ProfilePage() {
  const v = await requirePage("citizen");
  const { data } = await v.sb.from("profiles").select("full_name, phone, phone_verified, age, email").eq("id", v.user.id).single();
  return <ProfileForm profile={data} loginEmail={v.user.email ?? ""} />;
}
