import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AUTH_ILLUSTRATIONS } from "@/components/auth/authIllustrations";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const schema = z.object({
  password: z.string().min(8, "At least 8 characters").max(128),
  confirm: z.string(),
}).refine((data) => data.password === data.confirm, {
  message: "Passwords do not match",
  path: ["confirm"],
});

export default function ResetPassword() {
  useDocumentTitle("Reset password");
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showcaseItems = useMemo(
    () => [AUTH_ILLUSTRATIONS[5], AUTH_ILLUSTRATIONS[7], AUTH_ILLUSTRATIONS[0], AUTH_ILLUSTRATIONS[6], AUTH_ILLUSTRATIONS[1], AUTH_ILLUSTRATIONS[2], AUTH_ILLUSTRATIONS[3], AUTH_ILLUSTRATIONS[4]],
    []
  );

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReady(true);
      else if (!window.location.hash.includes("access_token")) {
        setError("This reset link is invalid or has expired. Please request a new one.");
      }
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ password, confirm });
    if (!parsed.success) {
      toast({ title: "Check your password", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast({ title: "Password updated", description: "You are now signed in." });
      navigate("/admin", { replace: true });
    } catch (err: any) {
      toast({ title: "Could not update password", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Set new password"
      description="Create a fresh password and continue right into your workspace."
      showcase={
        <AuthShowcase
          items={showcaseItems}
          autoRotate
          cardTitle="New password"
          cardSubtitle="Secure update"
          cardChip="Update"
          cardPercent={96}
        />
      }
      footer={
        <>
          <span className="auth-footer-label">Need a fresh link?</span>
          <Link to="/forgot-password" className="auth-text-link">Request one</Link>
        </>
      }
    >
      {error ? (
        <div className="auth-state-card">
          <p className="auth-state-title">Link expired</p>
          <p className="auth-state-copy">{error}</p>
          <Button asChild className="auth-secondary-submit">
            <Link to="/forgot-password">Request new link</Link>
          </Button>
        </div>
      ) : !ready ? (
        <div className="auth-loading-state">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Verifying link…</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="auth-form-stack" noValidate>
          <div>
            <Label htmlFor="password" className="auth-field-label">New password</Label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              placeholder="New password"
              className="auth-input auth-password-input"
            />
          </div>
          <div>
            <Label htmlFor="confirm" className="auth-field-label">Confirm password</Label>
            <PasswordInput
              id="confirm"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              autoComplete="new-password"
              placeholder="Confirm password"
              className="auth-input auth-password-input"
            />
          </div>
          <Button type="submit" size="lg" className="auth-submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update password"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
