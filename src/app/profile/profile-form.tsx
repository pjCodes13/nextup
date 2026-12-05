"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { AppShell, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { post } from "@/components/live";

type Profile = { full_name: string; phone: string; phone_verified: boolean; age: number; email: string | null } | null;

export default function ProfileForm({ profile, loginEmail }: { profile: Profile; loginEmail: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await post("/api/profile", { email: new FormData(e.currentTarget).get("email") });
      toast.success("Profile complete. You can now book appointments.");
      router.replace("/citizen");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <AppShell role="Citizen" title="Complete your profile" subtitle="An email address is required before you can book an appointment.">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Contact email">
          <form onSubmit={submit} className="space-y-4" noValidate>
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
        <Panel title="Your details" icon={<ShieldCheck className="size-4" />}>
          <dl className="grid grid-cols-[110px_1fr] gap-y-3 text-sm">
            <dt className="text-muted-foreground">Name</dt><dd>{profile?.full_name}</dd>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>
              {profile?.phone}{" "}
              <span className="ml-1 rounded-full bg-blush px-2 py-0.5 text-xs text-cocoa">{profile?.phone_verified ? "Verified" : "Not verified"}</span>
            </dd>
            <dt className="text-muted-foreground">Age</dt><dd>{profile?.age}</dd>
          </dl>
          <p className="mt-5 text-xs text-muted-foreground">Only you and authorised administrators can see these details. Staff at the counter see your token number only.</p>
        </Panel>
      </div>
    </AppShell>
  );
}
