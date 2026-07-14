import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, AlertCircle, Mail, ShieldCheck, UserCircle2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AUTH_ILLUSTRATIONS } from "@/components/auth/authIllustrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

type Step = "email" | "confirm" | "otp" | "password" | "done";
type ProfilePreview = { id: string; name: string; email: string; avatar_url: string | null };

const emailSchema = z.object({ email: z.string().trim().email("Enter a valid email").max(255) });
const passwordSchema = z
  .object({
    password: z.string().min(8, "At least 8 characters").max(128),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords do not match", path: ["confirm"] });

export default function ForgotPassword() {
  useDocumentTitle("Recover access");
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [profile, setProfile] = useState<ProfilePreview | null>(null);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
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

  const sendOtp = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: profile.email,
        options: { shouldCreateUser: false },
      });
      if (otpError) throw otpError;
      toast({ title: "Code sent", description: `We emailed a 6-digit code to ${profile.email}.` });
      setStep("otp");
    } catch (err: any) {
      setError(err.message ?? "Could not send the verification code.");
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    if (!profile || otp.length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: vErr } = await supabase.auth.verifyOtp({
        email: profile.email,
        token: otp,
        type: "email",
      });
      if (vErr) throw vErr;
      setStep("password");
    } catch (err: any) {
      setError(err.message?.includes("expired") ? "Code expired. Please request a new one." : "Invalid code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const updatePassword = async () => {
    const parsed = passwordSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: upErr } = await supabase.auth.updateUser({ password });
      if (upErr) throw upErr;
      toast({ title: "Password updated", description: "You are now signed in." });
      setStep("done");
      setTimeout(() => navigate("/admin", { replace: true }), 700);
    } catch (err: any) {
      setError(err.message ?? "Could not update password.");
    } finally {
      setBusy(false);
    }
  };

  const shellTitle =
    step === "email" ? "Recover access"
      : step === "confirm" ? "Is this you?"
      : step === "otp" ? "Verify it's you"
      : step === "password" ? "Set a new password"
      : "All set";

  const shellDesc =
    step === "email" ? "Enter the email tied to your account and we'll help you back in."
      : step === "confirm" ? "Confirm this is your account, then we'll email you a 6-digit code."
      : step === "otp" ? `Enter the 6-digit code sent to ${profile?.email ?? "your inbox"}.`
      : step === "password" ? "Passwords cannot be viewed — create a new one to sign in."
      : "Signing you in…";

  return (
    <AuthShell backTo="/auth" backLabel="Back to Sign In"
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
          <Button size="lg" className="auth-submit" onClick={sendOtp} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Mail className="h-4 w-4 mr-2" /> Yes, send me a code</>}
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

      {step === "otp" && (
        <div className="auth-form-stack auth-fade-in">
          <div className="flex justify-center">
            <InputOTP maxLength={6} value={otp} onChange={setOtp}>
              <InputOTPGroup>
                {Array.from({ length: 6 }).map((_, i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <Button size="lg" className="auth-submit" onClick={verifyOtp} disabled={busy || otp.length !== 6}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><ShieldCheck className="h-4 w-4 mr-2" /> Verify code</>}
          </Button>
          <button type="button" className="auth-text-link" onClick={sendOtp} disabled={busy}>
            Resend code
          </button>
        </div>
      )}

      {step === "password" && (
        <form
          onSubmit={(e) => { e.preventDefault(); updatePassword(); }}
          className="auth-form-stack auth-fade-in"
          noValidate
        >
          <div className="auth-field">
            <Label htmlFor="new-password" className="auth-field-label">New password</Label>
            <PasswordInput
              id="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className="auth-input auth-password-input"
            />
          </div>
          <div className="auth-field">
            <Label htmlFor="confirm-password" className="auth-field-label">Confirm password</Label>
            <PasswordInput
              id="confirm-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              placeholder="Repeat the password"
              className="auth-input auth-password-input"
            />
          </div>
          <Button type="submit" size="lg" className="auth-submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update password & sign in"}
          </Button>
        </form>
      )}

      {step === "done" && (
        <div className="auth-form-stack auth-fade-in text-center">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
          <p className="auth-footer-label">Redirecting to your workspace…</p>
        </div>
      )}
    </AuthShell>
  );
}
