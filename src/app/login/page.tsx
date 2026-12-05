"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Info, Loader2 } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabaseBrowser } from "@/lib/supabase/client";
import { brand } from "@/lib/brand";

type Role = "citizen" | "staff" | "admin";
const ROLE_LABEL: Record<Role, string> = { citizen: "Citizen", staff: "Staff", admin: "Administrator" };

function SignIn({ role }: { role: Role }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("password")) });
    if (error) {
      setBusy(false);
      return setErr("Email or password is incorrect.");
    }
    // the tab is only a hint; the server decides the role from trusted records
    const me = await fetch("/api/me", { cache: "no-store" }).then((r) => r.json());
    if (me.role !== role) {
      await sb.auth.signOut();
      setBusy(false);
      return setErr(`This account is not ${role === "admin" ? "an" : "a"} ${ROLE_LABEL[role]} account. Use the matching tab.`);
    }
    router.replace(me.home);
    router.refresh();
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor={`${role}-email`}>Email</Label>
        <Input id={`${role}-email`} name="email" type="email" autoComplete="email" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${role}-password`}>Password</Label>
        <Input id={`${role}-password`} name="password" type="password" autoComplete="current-password" required />
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="submit" className="press h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} Sign in as {ROLE_LABEL[role]}
      </Button>
      {role !== "citizen" && (
        <p className="text-xs text-muted-foreground">
          {ROLE_LABEL[role]} accounts are created by the system administrator. There is no public sign-up.
        </p>
      )}
    </form>
  );
}

function Register() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const r = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      setFields(j.fields ?? {});
      return setErr(j.error ?? "Could not register.");
    }
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) {
      setBusy(false);
      return setErr("Account created. Please sign in.");
    }
    toast.success("Account created");
    router.replace("/profile");
    router.refresh();
  };
  const fe = (k: string) => fields[k]?.[0] && <p className="text-xs text-destructive">{fields[k][0]}</p>;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="r-name">Full name</Label>
        <Input id="r-name" name="fullName" autoComplete="name" required maxLength={80} />
        {fe("fullName")}
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="r-phone">Phone number</Label>
          <Input id="r-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98xxxxxxxx" required />
          {fe("phone")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-age">Age</Label>
          <Input id="r-age" name="age" type="number" inputMode="numeric" min={1} max={120} required />
          {fe("age")}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="r-email">Email (used to sign in)</Label>
        <Input id="r-email" name="email" type="email" autoComplete="email" required />
        {fe("email")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="r-pass">Password (10+ characters)</Label>
        <Input id="r-pass" name="password" type="password" autoComplete="new-password" minLength={10} required />
        {fe("password")}
      </div>
      <p className="flex gap-2 rounded-lg bg-blush/60 p-3 text-xs text-cocoa">
        <Info className="mt-0.5 size-4 shrink-0" />
        Phone OTP verification is not available in this demo because no SMS provider is configured. Your number is saved and shown as unverified.
      </p>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="submit" className="press h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} Create citizen account
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-semibold text-ink">Sign in to {brand.name}</h1>
          <p className="mt-2 text-muted-foreground">Choose how you use the service centre.</p>
          <Tabs defaultValue="citizen" className="mt-8">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="citizen">Citizen</TabsTrigger>
              <TabsTrigger value="staff">Staff</TabsTrigger>
              <TabsTrigger value="admin">Admin</TabsTrigger>
            </TabsList>
            <TabsContent value="citizen" className="mt-6">
              <Tabs defaultValue="in">
                <TabsList className="mb-5 w-full">
                  <TabsTrigger value="in">I have an account</TabsTrigger>
                  <TabsTrigger value="up">Register</TabsTrigger>
                </TabsList>
                <TabsContent value="in"><SignIn role="citizen" /></TabsContent>
                <TabsContent value="up"><Register /></TabsContent>
              </Tabs>
            </TabsContent>
            <TabsContent value="staff" className="mt-6"><SignIn role="staff" /></TabsContent>
            <TabsContent value="admin" className="mt-6"><SignIn role="admin" /></TabsContent>
          </Tabs>
        </div>
        <p className="text-xs text-muted-foreground">
          <Link href="/terms" className="underline-offset-4 hover:underline">Terms</Link> ·{" "}
          <Link href="/privacy" className="underline-offset-4 hover:underline">Privacy Policy</Link>
        </p>
      </div>
      <aside className="relative hidden overflow-hidden bg-cocoa p-12 text-paper lg:flex lg:flex-col lg:justify-end">
        <div aria-hidden className="absolute inset-0 opacity-30 [background:radial-gradient(60%_50%_at_70%_20%,#C39E99,transparent)]" />
        <p className="relative font-display text-5xl leading-tight">{brand.tagline}</p>
        <p className="relative mt-4 max-w-md text-rose">
          Take a token from home, see how many people are ahead of you, and arrive when it is nearly your turn.
        </p>
      </aside>
    </div>
  );
}
