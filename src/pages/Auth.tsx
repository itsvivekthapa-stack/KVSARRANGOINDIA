import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AUTH_ILLUSTRATIONS } from "@/components/auth/authIllustrations";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(6, "At least 6 characters").max(128),
});

export default function Auth() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useDocumentTitle(mode === "signin" ? "Sign in" : "Request access");

  useEffect(() => {
    if (!loading && user) navigate("/admin", { replace: true });
  }, [user, loading, navigate]);

  const showcaseItems = useMemo(() => {
    if (mode === "signin") return AUTH_ILLUSTRATIONS;
    return [
      AUTH_ILLUSTRATIONS[2],
      AUTH_ILLUSTRATIONS[3],
      AUTH_ILLUSTRATIONS[5],
      AUTH_ILLUSTRATIONS[4],
      AUTH_ILLUSTRATIONS[1],
      AUTH_ILLUSTRATIONS[6],
      AUTH_ILLUSTRATIONS[0],
      AUTH_ILLUSTRATIONS[7],
    ];
  }, [mode]);

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      toast({ title: "Check your details", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + "/admin",
            data: { name: name.trim() || email.split("@")[0] },
          },
        });
        if (error) throw error;
        toast({
          title: "Request submitted",
          description: "Your account is pending approval by primary administration.",
        });
        setPassword("");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: { user: signedUser } } = await supabase.auth.getUser();
        if (signedUser) {
          await supabase.from("profiles").update({ last_login: new Date().toISOString() }).eq("id", signedUser.id);
        }
        navigate("/admin", { replace: true });
      }
    } catch (err: any) {
      toast({ title: "Authentication failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (loading || user) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <AuthShell
      eyebrow={mode === "signin" ? "Secure access" : "Administration onboarding"}
      title={mode === "signin" ? "Welcome back!" : "Create your access request"}
      description={
        mode === "signin"
          ? "Sign in to continue managing arrangements, uploads, and administration tools."
          : "Request administration access with a clean, verified account setup flow."
      }
      showcase={<AuthShowcase items={showcaseItems} autoRotate initialIndex={mode === "signin" ? 0 : 2} />}
      footer={
        <div className="auth-footer-links">
          <span className="auth-footer-label">
            {mode === "signin" ? "Not a member yet?" : "Already have access?"}
          </span>
          <button
            type="button"
            onClick={() => setMode((current) => (current === "signin" ? "signup" : "signin"))}
            className="auth-text-link"
          >
            {mode === "signin" ? "Register now" : "Sign in"}
          </button>
        </div>
      }
    >
      <form onSubmit={handleEmail} className="auth-form-stack">
        {mode === "signup" ? (
          <div className="space-y-2">
            <Label htmlFor="name" className="auth-field-label">Full name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mr. R. Sharma"
              maxLength={100}
              className="auth-input"
            />
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="email" className="auth-field-label">Email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="you@school.in"
            className="auth-input"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="password" className="auth-field-label">Password</Label>
            {mode === "signin" ? (
              <Link to="/forgot-password" className="auth-inline-link">
                Forgot Password?
              </Link>
            ) : null}
          </div>
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder="••••••••"
            className="auth-input auth-password-input"
          />
        </div>

        <Button type="submit" size="lg" className="auth-submit" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "signin" ? "Login" : "Request Access"}
        </Button>
      </form>

      <div className="auth-divider-row">
        <span className="auth-divider-line" />
        <span className="auth-divider-text">or continue with</span>
        <span className="auth-divider-line" />
      </div>

      <div className="auth-social-row" aria-label="Social sign-in options">
        <button type="button" className="auth-social-btn" aria-label="Google sign-in placeholder" title="Google sign-in coming later" disabled>
          G
        </button>
        <button type="button" className="auth-social-btn" aria-label="Apple sign-in placeholder" disabled>
          A
        </button>
        <button type="button" className="auth-social-btn" aria-label="Microsoft sign-in placeholder" disabled>
          M
        </button>
      </div>
    </AuthShell>
  );
}
