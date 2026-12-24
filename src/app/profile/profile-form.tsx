"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { AppShell, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { post } from "@/components/live";

type Profile = { full_name: string; phone: string | null; phone_verified: boolean; age: number | null; email: string | null } | null;

export default function ProfileForm({ profile, loginEmail }: { profile: Profile; loginEmail: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const needsDetails = !profile?.phone || !profile?.age; // e.g. first Google sign-in
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const f = new FormData(e.currentTarget);
    try {
      await post("/api/profile", {
        email: f.get("email"),
        ...(f.get("phone") ? { phone: String(f.get("phone")).replace(/[\s-]/g, "") } : {}),
        ...(f.get("age") ? { age: Number(f.get("age")) } : {}),
      });
      toast.success("Profile saved. You can now take tokens and book appointments.");
      window.location.assign("/citizen");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <AppShell
      role="Citizen"
      title="Complete your profile"
      subtitle={needsDetails ? "Add your phone number and age to finish setting up your account." : "An email address is required before you can book an appointment."}
    >
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel title={needsDetails ? "Your details" : "Contact email"}>
          <form method="post" onSubmit={submit} className="space-y-4" noValidate>
            {needsDetails && (
              <div className="grid grid-cols-[1fr_96px] gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone number</Label>
                  <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98xxxxxxxx" defaultValue={profile?.phone ?? ""} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="age">Age</Label>
                  <Input id="age" name="age" type="number" inputMode="numeric" min={1} max={120} defaultValue={profile?.age ?? ""} required />
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email for appointment updates</Label>
              <Input id="email" name="email" type="email" defaultValue={profile?.email ?? loginEmail} required autoComplete="email" />
            </div>
            {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
            <Button type="submit" className="press h-11" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />} Save and continue
            </Button>
          </form>
        </Panel>
        <Panel title="Your account" icon={<ShieldCheck className="size-4" />}>
          <dl className="grid grid-cols-[110px_1fr] gap-y-3 text-sm">
            <dt className="text-muted-foreground">Name</dt><dd>{profile?.full_name}</dd>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>
              {profile?.phone ?? "—"}{" "}
              {profile?.phone && <span className="ml-1 rounded-full bg-blush px-2 py-0.5 text-xs text-cocoa">{profile.phone_verified ? "Verified" : "Not verified"}</span>}
            </dd>
            <dt className="text-muted-foreground">Age</dt><dd>{profile?.age ?? "—"}</dd>
            <dt className="text-muted-foreground">Sign-in email</dt><dd className="break-all">{loginEmail}</dd>
          </dl>
          <p className="mt-5 text-xs text-muted-foreground">Only you and authorised administrators can see these details. Staff at the counter see your token number only.</p>
        </Panel>
      </div>
    </AppShell>
  );
}
