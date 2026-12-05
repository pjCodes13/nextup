"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { CheckCircle2, Loader2, MailCheck } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabaseBrowser } from "@/lib/supabase/client";
import { brand } from "@/lib/brand";
import { LoginPeeps, type PeepRole } from "@/components/login-peeps";

type Role = "citizen" | "staff" | "admin";
const ROLE_LABEL: Record<Role, string> = { citizen: "Citizen", staff: "Staff", admin: "Administrator" };
const callbackUrl = (next?: string) => `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;

function GoogleButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl() } });
        if (error) setBusy(false);
      }}
      className="press flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-input bg-card text-sm font-medium text-ink transition-colors hover:bg-muted disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : (
        <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
        </svg>
      )}
      Continue with Google
    </button>
  );
}

function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (sent) {
    return (
      <div className="space-y-3 rounded-xl bg-blush/60 p-5 text-sm text-cocoa">
        <p className="flex items-center gap-2 font-medium"><MailCheck className="size-4" /> Check your inbox</p>
        <p>If an account exists for that email, we&apos;ve sent a link to reset your password. It works once and expires in an hour.</p>
        <button onClick={onBack} className="font-medium underline underline-offset-4">Back to sign in</button>
      </div>
    );
  }
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get("email")).trim();
        if (!z.string().email().safeParse(email).success) return setErr("Enter a valid email address.");
        setBusy(true);
        setErr(null);
        const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, { redirectTo: callbackUrl("/reset-password") });
        setBusy(false);
        if (error && /rate|seconds/i.test(error.message)) return setErr("Please wait a minute before asking for another link.");
        setSent(true); // same message whether or not the account exists
      }}
    >
      <p className="text-sm text-muted-foreground">Enter your account email and we&apos;ll send you a link to set a new password.</p>
      <div className="space-y-1.5">
        <Label htmlFor="fp-email">Email</Label>
        <Input id="fp-email" name="email" type="email" autoComplete="email" required />
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="submit" className="press h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} Send reset link
      </Button>
      <button type="button" onClick={onBack} className="text-sm text-muted-foreground underline-offset-4 hover:underline">Back to sign in</button>
    </form>
  );
}

function SignIn({ role }: { role: Role }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  if (forgot) return <ForgotPassword onBack={() => setForgot(false)} />;
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(null);
    setUnconfirmed(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const sb = supabaseBrowser();
    const { error } = await sb.auth.signInWithPassword({ email, password: String(f.get("password")) });
    if (error) {
      setBusy(false);
      if (/not confirmed/i.test(error.message)) {
        setUnconfirmed(email);
        return setErr("Please confirm your email first. Check your inbox for the link.");
      }
      return setErr("Email or password is incorrect.");
    }
    // the tab is only a hint; the server decides the role from trusted records
    const me = await fetch("/api/me", { cache: "no-store" }).then((r) => r.json());
    if (me.role !== role) {
      await sb.auth.signOut();
      setBusy(false);
      return setErr(`This account is not ${role === "admin" ? "an" : "a"} ${ROLE_LABEL[role]} account. Use the matching tab.`);
    }
    window.location.assign(me.home); // full navigation: server reads the fresh session cookie
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor={`${role}-email`}>Email</Label>
        <Input id={`${role}-email`} name="email" type="email" autoComplete="email" required />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <Label htmlFor={`${role}-password`}>Password</Label>
          <button type="button" onClick={() => setForgot(true)} className="text-xs text-muted-foreground underline-offset-4 hover:text-ink hover:underline">
            Forgot password?
          </button>
        </div>
        <Input id={`${role}-password`} name="password" type="password" autoComplete="current-password" required />
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {unconfirmed && (
        <button
          type="button"
          disabled={resent}
          onClick={async () => {
            await supabaseBrowser().auth.resend({ type: "signup", email: unconfirmed, options: { emailRedirectTo: callbackUrl() } });
            setResent(true);
          }}
          className="text-sm font-medium text-cocoa underline underline-offset-4 disabled:no-underline disabled:opacity-70"
        >
          {resent ? "Confirmation email sent again" : "Resend confirmation email"}
        </button>
      )}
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

const RegisterSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(80).regex(/^[\p{L} .'-]+$/u, "Use letters only"),
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/, "Enter 10–15 digits, optional +"),
  age: z.coerce.number().int().min(1, "Enter a valid age").max(120, "Enter a valid age"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  password: z.string().min(10, "Use at least 10 characters").max(72),
});

function Register() {
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string[] | undefined>>({});
  const [err, setErr] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo) {
    return (
      <div className="space-y-3 rounded-xl bg-blush/60 p-5 text-sm text-cocoa">
        <p className="flex items-center gap-2 font-medium"><CheckCircle2 className="size-4" /> Confirm your email</p>
        <p>We sent a confirmation link to <span className="font-medium">{sentTo}</span>. Open it on this device to finish creating your account.</p>
        <p className="text-xs text-muted-foreground">No email? Check spam, or sign in and choose &ldquo;Resend confirmation email&rdquo;.</p>
      </div>
    );
  }
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(null);
    setFields({});
    const parsed = RegisterSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) {
      setFields(parsed.error.flatten().fieldErrors);
      return setErr("Check the highlighted fields.");
    }
    const { fullName, phone, age, email, password } = parsed.data;
    setBusy(true);
    // role is always 'citizen' — set by the database trigger, never by this request
    const { data, error } = await supabaseBrowser().auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, phone, age }, emailRedirectTo: callbackUrl() },
    });
    setBusy(false);
    if (error) {
      if (/registered|exists/i.test(error.message)) return setErr("An account with this email already exists. Sign in instead.");
      if (/rate|seconds/i.test(error.message)) return setErr("Too many attempts. Please wait a minute and try again.");
      return setErr("Could not create the account. Please try again.");
    }
    // email confirmation on → no session yet; confirmation off → signed in straight away
    if (data.session) return window.location.assign("/profile");
    setSentTo(email);
  };
  const fe = (k: string) => fields[k]?.[0] && <p className="text-xs text-destructive">{fields[k]![0]}</p>;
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
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="submit" className="press h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} Create citizen account
      </Button>
    </form>
  );
}

/** Shows errors passed back from /auth/callback (expired links, cancelled Google sign-in). */
function CallbackError() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setMsg(new URLSearchParams(window.location.search).get("error")), []);
  if (!msg) return null;
  return <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">{msg}</p>;
}

export default function LoginPage() {
  const [role, setRole] = useState<PeepRole>("citizen");
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-semibold text-ink">Sign in to {brand.name}</h1>
          <p className="mt-2 text-muted-foreground">Choose how you use the service centre.</p>
          <CallbackError />
          <Tabs value={role} onValueChange={(v) => setRole(v as PeepRole)} className="mt-8">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="citizen">Citizen</TabsTrigger>
              <TabsTrigger value="staff">Staff</TabsTrigger>
              <TabsTrigger value="admin">Admin</TabsTrigger>
            </TabsList>
            <TabsContent value="citizen" className="mt-6">
              <GoogleButton />
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or use email<span className="h-px flex-1 bg-border" /></div>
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
      <aside className="relative hidden overflow-hidden bg-cocoa p-12 text-paper lg:flex lg:flex-col lg:justify-center">
        <div aria-hidden className="absolute inset-0 opacity-30 [background:radial-gradient(60%_50%_at_70%_20%,#C39E99,transparent)]" />
        <div className="relative mb-10"><LoginPeeps role={role} /></div>
        <p className="relative font-display text-5xl leading-tight">{brand.tagline}</p>
        <p className="relative mt-4 max-w-md text-rose">
          Take a token from home, see how many people are ahead of you, and arrive when it is nearly your turn.
        </p>
      </aside>
    </div>
  );
}
