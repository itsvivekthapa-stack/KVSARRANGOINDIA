import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, AlertCircle, Mail, UserCircle2, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AUTH_ILLUSTRATIONS } from "@/components/auth/authIllustrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

type Step = "email" | "confirm" | "sent";
type ProfilePreview = { id: string; name: string; email: string; avatar_url: string | null };

const emailSchema = z.object({ email: z.string().trim().email("Enter a valid email").max(255) });

export default function ForgotPassword() {
  useDocumentTitle("Recover access");
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [profile, setProfile] = useState<ProfilePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showcaseItems = useMemo(() => AUTH_ILLUSTRATIONS, []);

  useEffect(() => {
    const pre = params.get("email");
    if (pre && step === "email") lookup(pre);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lookup = async (value: string) => {
    setError(null);
    const parsed = emailSchema.safeParse({ email: value });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("find_profile_for_recovery", {
        _email: value.trim(),
      });
      if (rpcError) throw rpcError;
      const found = Array.isArray(data) ? data[0] : null;
      if (!found) {
        setError("No account found with that email. Double-check the spelling.");
        return;
      }
      setProfile(found as ProfilePreview);
      setStep("confirm");
    } catch (err: any) {
      setError(err.message ?? "Could not look up account.");
    } finally {
      setBusy(false);
    }
  };

  const sendResetLink = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      // Always send users back to the production app, regardless of where
      // they requested the reset from (preview URL, localhost, etc.)
      const PROD_URL = "https://kvsarrango.web.app";
      const isProd = window.location.origin === PROD_URL;
      const redirectBase = isProd ? window.location.origin : PROD_URL;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(profile.email, {
        redirectTo: `${redirectBase}/reset-password`,
      });
      if (resetError) throw resetError;
      toast({
        title: "Check your inbox",
        description: `We sent a secure reset link to ${profile.email}. If you don't see it, check spam.`,
      });
      setStep("sent");
    } catch (err: any) {
      const msg = err.message ?? "Could not send the reset link.";
      setError(msg);
      toast({ title: "Could not send link", description: msg, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const shellTitle =
    step === "email" ? "Recover access"
      : step === "confirm" ? "Is this you?"
      : "Check your email";

  const shellDesc =
    step === "email" ? "Enter the email tied to your account and we'll help you back in."
      : step === "confirm" ? "Confirm this is your account, then we'll email you a secure sign-in link."
      : `We sent a one-click secure link to ${profile?.email ?? "your inbox"}. Open it on this device to set a new password.`;

  return (
    <AuthShell
      title={shellTitle}
      description={shellDesc}
      backTo="/auth"
      backLabel="Back to sign in"
      showcase={<AuthShowcase items={showcaseItems} autoRotate />}
    >
      {error ? (
        <div role="alert" className="auth-form-error auth-fade-in" style={{ marginBottom: 12 }}>
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      ) : null}

      {step === "email" && (
        <form
          onSubmit={(e) => { e.preventDefault(); lookup(email); }}
          className="auth-form-stack"
          noValidate
        >
          <div className="auth-field">
            <Label htmlFor="email" className="auth-field-label">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="auth-input"
            />
          </div>
          <Button type="submit" size="lg" className="auth-submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Find my account"}
          </Button>
          <div className="auth-inline-switch">
            <span className="auth-footer-label">Remembered it?</span>
            <Link to="/auth" className="auth-text-link">Sign in</Link>
          </div>
        </form>
      )}

      {step === "confirm" && profile && (
        <div className="auth-form-stack auth-fade-in">
          <div className="auth-profile-card">
            <div className="auth-profile-avatar">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.name} />
              ) : (
                <UserCircle2 className="h-10 w-10 text-muted-foreground" />
              )}
            </div>
            <div className="auth-profile-meta">
              <p className="auth-profile-name">{profile.name}</p>
              <p className="auth-profile-email">{profile.email}</p>
            </div>
          </div>
          <Button size="lg" className="auth-submit" onClick={sendResetLink} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : (
              <><Mail className="h-4 w-4 mr-2" /> Yes, email me a secure link</>
            )}
          </Button>
          <button
            type="button"
            className="auth-text-link"
            onClick={() => { setProfile(null); setStep("email"); }}
          >
            Not me — try another email
          </button>
        </div>
      )}

      {step === "sent" && (
        <div className="auth-form-stack auth-fade-in text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50">
            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
          </div>
          <p className="auth-footer-label">
            Didn't get it within 2 minutes? Check your spam folder, then try again.
          </p>
          <Button
            variant="outline"
            className="auth-secondary-submit"
            onClick={sendResetLink}
            disabled={busy}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Resend link"}
          </Button>
          <button type="button" className="auth-text-link" onClick={() => navigate("/auth")}>
            Back to sign in
          </button>
        </div>
      )}
    </AuthShell>
  );
}
