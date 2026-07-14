import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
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

const schema = z.object({ email: z.string().trim().email("Enter a valid email").max(255) });

export default function ForgotPassword() {
  useDocumentTitle("Forgot password");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const showcaseItems = useMemo(
    () => [AUTH_ILLUSTRATIONS[7], AUTH_ILLUSTRATIONS[0], AUTH_ILLUSTRATIONS[4], AUTH_ILLUSTRATIONS[5], AUTH_ILLUSTRATIONS[1], AUTH_ILLUSTRATIONS[2], AUTH_ILLUSTRATIONS[3], AUTH_ILLUSTRATIONS[6]],
    []
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ email });
    if (!parsed.success) {
      toast({ title: "Check your email", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
      toast({ title: "Email sent", description: "Check your inbox for the reset link." });
    } catch (err: any) {
      toast({ title: "Could not send email", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Forgot password?"
      description="Enter the email tied to your account and we'll send you a secure reset link."
      showcase={
        <AuthShowcase
          items={showcaseItems}
          autoRotate
          cardTitle="Recovery link"
          cardSubtitle="Secure reset"
          cardChip="Email"
          cardPercent={72}
        />
      }
      footer={
        <>
          <span className="auth-footer-label">Remembered it?</span>
          <Link to="/auth" className="auth-text-link">Sign in</Link>
        </>
      }
    >
      {sent ? (
        <div className="auth-state-card">
          <p className="auth-state-title">Reset link sent</p>
          <p className="auth-state-copy">
            A secure reset link has been sent to <strong>{email}</strong>.
          </p>
          <p className="auth-state-note">If you don't see it, check spam and try again.</p>
          <Button asChild className="auth-secondary-submit">
            <Link to="/auth">Return to sign in</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="auth-form-stack" noValidate>
          <div>
            <Label htmlFor="email" className="auth-field-label">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="Email"
              className="auth-input"
            />
          </div>
          <Button type="submit" size="lg" className="auth-submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
