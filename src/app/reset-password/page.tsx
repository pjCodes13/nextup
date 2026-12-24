"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Reached from the password-reset email (via /auth/callback, which signs the user in for this one step). */
export default function ResetPasswordPage() {
  const [state, setState] = useState<"checking" | "ready" | "no-session" | "done">("checking");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser().auth.getUser().then(({ data }: { data: { user: unknown } }) => setState(data.user ? "ready" : "no-session"));
  }, []);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pw = String(f.get("password"));
    if (pw.length < 10) return setErr("Use at least 10 characters.");
    if (pw !== String(f.get("confirm"))) return setErr("The two passwords don't match.");
    setBusy(true);
    setErr(null);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(/same/i.test(error.message) ? "Choose a password you haven't used before." : "Could not update your password. Request a new link.");
    setState("done");
  };

  return (
    <div className="flex min-h-dvh flex-col px-6 py-8 sm:px-12">
      <Logo />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
        {state === "checking" && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
        {state === "no-session" && (
          <>
            <h1 className="text-3xl font-semibold text-ink">This link has expired</h1>
            <p className="mt-2 text-muted-foreground">Reset links work once and expire after an hour. Request a new one from the sign-in page.</p>
            <Link href="/login" className="mt-6 text-sm font-medium text-cocoa underline underline-offset-4">Back to sign in</Link>
          </>
        )}
        {state === "ready" && (
          <>
            <h1 className="text-3xl font-semibold text-ink">Set a new password</h1>
            <p className="mt-2 text-muted-foreground">Choose a password with at least 10 characters.</p>
            <form method="post" onSubmit={submit} className="mt-8 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="password">New password</Label>
                <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm">Confirm new password</Label>
                <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
              </div>
              {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
              <Button type="submit" className="press h-11 w-full" disabled={busy}>
                {busy && <Loader2 className="size-4 animate-spin" />} Update password
              </Button>
            </form>
          </>
        )}
        {state === "done" && (
          <>
            <CheckCircle2 className="size-10 text-success" />
            <h1 className="mt-4 text-3xl font-semibold text-ink">Password updated</h1>
            <p className="mt-2 text-muted-foreground">You&apos;re signed in with your new password.</p>
            <button
              onClick={async () => {
                const me = await fetch("/api/me", { cache: "no-store" }).then((r) => r.json());
                window.location.assign(me.home ?? "/login");
              }}
              className="press mt-6 h-11 rounded-lg bg-cocoa px-5 text-sm font-medium text-paper"
            >
              Continue
            </button>
          </>
        )}
      </div>
    </div>
  );
}
