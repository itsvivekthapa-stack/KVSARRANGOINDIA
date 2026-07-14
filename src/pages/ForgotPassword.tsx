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
  const [imgError, setImgError] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showcaseItems = useMemo(() => AUTH_ILLUSTRATIONS, []);

  // Auto-lookup if email came from redirect
  useEffect(() => {
    if (params.get("email") && step === "email") {
      lookup(params.get("email") as string);
    }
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
      const { data, error: profileError } = await supabase.functions.invoke("recovery-profile", {
        body: { email: value.trim() },
      });
      if (profileError) throw profileError;
      const found = data?.profile ?? null;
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

  const sendRecoveryLink = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      const publicOrigin = window.location.hostname.endsWith("lovableproject.com")
        ? "https://kvsarrango.lovable.app"
        : window.location.origin;
      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(profile.email, {
        redirectTo: `${publicOrigin}/reset-password`,
      });
      if (recoveryError) throw recoveryError;
      toast({ title: "Reset link sent", description: `Check ${profile.email} for your secure password-reset link.` });
      setStep("sent");
    } catch (err: any) {
      setError(err.message ?? "Could not send the password-reset link.");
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
      : step === "confirm" ? "Confirm this is your account, then we'll email a secure reset link."
      : `We sent a password-reset link to ${profile?.email ?? "your inbox"}.`;

  const handleBack = () => {
    setError(null);
    if (step === "email") {
      navigate("/auth");
      return;
    }
    if (step === "sent") {
      setStep("confirm");
      return;
    }
    setProfile(null);
    setImgError(false);
    setStep("email");
  };

  return (
    <AuthShell onBack={handleBack} backLabel={step === "email" ? "Back to Sign In" : "Back"}
      title={shellTitle}
      description={shellDesc}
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
              {profile.avatar_url && !imgError ? (
                <img src={profile.avatar_url} alt={profile.name} onError={() => setImgError(true)} />
              ) : (
                <UserCircle2 className="h-10 w-10 text-muted-foreground" />
              )}
            </div>
            <div className="auth-profile-meta">
              <p className="auth-profile-name">{profile.name}</p>
              <p className="auth-profile-email">{profile.email}</p>
            </div>
          </div>
          <Button size="lg" className="auth-submit" onClick={sendRecoveryLink} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Mail className="h-4 w-4 mr-2" /> Yes, send reset link</>}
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
        <div className="auth-form-stack auth-fade-in auth-recovery-sent">
          <span className="auth-success-icon"><CheckCircle2 aria-hidden="true" /></span>
          <p className="auth-state-copy">Open the email titled <strong>Reset your KVS Arrango password</strong> and use the secure link. Check Spam if it is not in your inbox.</p>
          <Button size="lg" className="auth-submit" onClick={sendRecoveryLink} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Resend reset link"}
          </Button>
          <Link to="/auth" className="auth-text-link">Return to sign in</Link>
        </div>
      )}
    </AuthShell>
  );
}
