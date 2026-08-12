import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AUTH_ILLUSTRATIONS } from "@/components/auth/authIllustrations";
import { GoogleIcon, AppleIcon, FacebookIcon } from "@/components/auth/SocialIcons";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";

import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { M3Loader } from "@/components/ui/m3-loader";

const signinSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address").max(255),
  password: z.string().min(1, "Password is required").max(128),
});
const signupSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  confirmPassword: z.string().min(1, "Please confirm your password"),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type FieldErrors = { email?: string; password?: string; confirmPassword?: string; name?: string; form?: string };

function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Incorrect email or password. Please try again.";
  if (m.includes("email not confirmed")) return "Please confirm your email before signing in.";
  if (m.includes("user already")) return "An account with this email already exists.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a moment and retry.";
  if (m.includes("network")) return "Network error. Check your connection and try again.";
  return message || "Something went wrong. Please try again.";
}

const MAX_ATTEMPTS = 5;

export default function Auth() {
  const navigate = useNavigate();
  const { user, loading, isAdmin, isPending } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);

  const [errors, setErrors] = useState<FieldErrors>({});

  useDocumentTitle(mode === "signin" ? "Sign in" : "Register");

  useEffect(() => {
    if (loading || !user) return;
    if (isAdmin) navigate("/admin", { replace: true });
    else if (isPending) navigate("/pending-approval", { replace: true });
  }, [user, loading, isAdmin, isPending, navigate]);

  useEffect(() => {
    setErrors({});
    setFailedAttempts(0);
  }, [mode]);


  const showcaseItems = useMemo(() => AUTH_ILLUSTRATIONS, []);

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const schema = mode === "signin" ? signinSchema : signupSchema;
    const payload = mode === "signin" ? { email, password } : { email, password, confirmPassword };
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors;
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + "/admin",
            data: { name: name.trim() || email.split("@")[0] },
          },
        });
        if (error) throw error;
        // Supabase returns success with empty identities when the email already exists.
        // In that case the password is NOT updated — warn the user instead of silently failing.
        const identities = (data?.user as any)?.identities;
        if (Array.isArray(identities) && identities.length === 0) {
          const msg = "An account with this email already exists. Please sign in, or reset your password if you forgot it.";
          setErrors({ form: msg });
          toast({ title: "Account already exists", description: msg, variant: "destructive" });
          setMode("signin");
          setPassword("");
          setConfirmPassword("");
          return;
        }
        toast({ title: "Request submitted", description: "Your account is pending approval." });
        setPassword("");
        setConfirmPassword("");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast({ title: "Authenticated", description: "Loading your workspace..." });
        toast({ title: "Authenticated", description: "Verifying credentials..." });
        const { data: { user: signedUser } } = await supabase.auth.getUser();
        if (signedUser) {
          await supabase.from("profiles").update({ last_login: new Date().toISOString() }).eq("id", signedUser.id);
          // Check role to route pending users to the approval queue page.
          const { data: roleRows } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", signedUser.id);
          const roles = (roleRows ?? []).map((r: any) => r.role);
          const isAdminRole = roles.some((r) => r === "admin" || r === "super_admin");
          const isPendingRole = roles.some((r) => r === "pending_admin");
          if (isAdminRole) {
            toast({ title: "Welcome back", description: "Signing you in…" });
            navigate("/admin", { replace: true });
          } else if (isPendingRole || roles.length === 0) {
            toast({ title: "Awaiting approval", description: "Your account is in the admin approval queue." });
            navigate("/pending-approval", { replace: true });
          } else {
            navigate("/admin", { replace: true });
          }
        }
      }
    } catch (err: any) {
      const friendly = mapAuthError(err?.message ?? "");
      if (mode === "signin" && /incorrect email or password/i.test(friendly)) {
        const next = failedAttempts + 1;
        setFailedAttempts(next);
        const remaining = MAX_ATTEMPTS - next;
        if (remaining <= 0) {
          toast({
            title: "Too many failed attempts",
            description: "Redirecting you to password recovery…",
            variant: "destructive",
          });
          setTimeout(() => navigate(`/forgot-password?email=${encodeURIComponent(email)}`), 900);
          setErrors({ form: "Maximum attempts reached. Redirecting to password recovery…" });
        } else {
          setErrors({
            form: `${friendly} You have ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
          });
        }
      } else {
        setErrors({ form: friendly });
      }
      toast({ title: mode === "signin" ? "Sign-in failed" : "Registration failed", description: friendly, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };


  if (loading || user) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center space-y-4 bg-white">
        <M3Loader variant="creative" />
        <div className="text-sm font-medium text-muted-foreground animate-pulse">Authenticating…</div>
      </div>
    );
  }

  return (
    <AuthShell
      title={mode === "signin" ? "Welcome back!" : "Create account"}
      backTo="/"
      backLabel="Back to home"
      description={
        mode === "signin" ? (
          <>
            <span className="auth-desc-full">
              Simplify your workflow and boost your productivity with{" "}
              <strong>KVS ARRANGO</strong>. Get started for free.
            </span>
            <span className="auth-desc-short">
              Sign in to <strong>KVS ARRANGO</strong>.
            </span>
          </>
        ) : (
          <>
            <span className="auth-desc-full">
              Join <strong>KVS ARRANGO</strong> to manage schedules, uploads,
              and administration in one calm workspace.
            </span>
            <span className="auth-desc-short">
              Create your <strong>KVS ARRANGO</strong> account.
            </span>
          </>
        )
      }
      showcase={<AuthShowcase items={showcaseItems} autoRotate />}
    >
      <form onSubmit={handleEmail} className="auth-form-stack auth-fade-in" noValidate>
        {mode === "signup" ? (
          <div className="auth-field">
            <Label htmlFor="name" className="auth-field-label">Full name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((p) => ({ ...p, name: undefined })); }}
              placeholder="Full name"
              maxLength={100}
              aria-invalid={!!errors.name}
              className="auth-input"
            />
            {errors.name ? <p className="auth-field-error"><AlertCircle className="h-3.5 w-3.5" />{errors.name}</p> : null}
          </div>
        ) : null}

        <div className="auth-field">
          <Label htmlFor="email" className="auth-field-label">Email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (errors.email || errors.form) setErrors((p) => ({ ...p, email: undefined, form: undefined })); }}
            required
            autoComplete="email"
            placeholder="Email"
            aria-invalid={!!errors.email}
            className="auth-input"
          />
          {errors.email ? <p className="auth-field-error"><AlertCircle className="h-3.5 w-3.5" />{errors.email}</p> : null}
        </div>

        <div className="auth-field">
          <Label htmlFor="password" className="auth-field-label">Password</Label>
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); if (errors.password || errors.form) setErrors((p) => ({ ...p, password: undefined, form: undefined })); }}
            required
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder="Password"
            aria-invalid={!!errors.password}
            className="auth-input auth-password-input"
          />
          {errors.password ? <p className="auth-field-error"><AlertCircle className="h-3.5 w-3.5" />{errors.password}</p> : null}
        </div>

        {mode === "signup" ? (
          <div className="auth-field">
            <Label htmlFor="confirmPassword" className="auth-field-label">Confirm password</Label>
            <PasswordInput
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); if (errors.confirmPassword || errors.form) setErrors((p) => ({ ...p, confirmPassword: undefined, form: undefined })); }}
              required
              autoComplete="new-password"
              placeholder="Re-enter password"
              aria-invalid={!!errors.confirmPassword}
              className="auth-input auth-password-input"
            />
            {errors.confirmPassword ? <p className="auth-field-error"><AlertCircle className="h-3.5 w-3.5" />{errors.confirmPassword}</p> : null}
          </div>
        ) : null}

        {mode === "signin" ? (
          <div className="auth-forgot-row">
            <Link to="/forgot-password" className="auth-inline-link">
              Forgot Password?
            </Link>
          </div>
        ) : null}

        {errors.form ? (
          <div role="alert" className="auth-form-error auth-fade-in">
            <AlertCircle className="h-4 w-4" />
            <span>{errors.form}</span>
          </div>
        ) : null}

        <Button type="submit" size="lg" className="auth-submit" disabled={busy}>
          {busy ? <M3Loader variant="spinner" size="sm" className="text-white" /> : mode === "signin" ? "Login" : "Register"}
        </Button>

        <div className="auth-inline-switch">
          <span className="auth-footer-label">
            {mode === "signin" ? "Not a member?" : "Already have access?"}
          </span>
          <button
            type="button"
            onClick={() => setMode((c) => (c === "signin" ? "signup" : "signin"))}
            className="auth-text-link"
          >
            {mode === "signin" ? "Register now" : "Sign in"}
          </button>
        </div>
      </form>

      <div className="auth-divider-row">
        <span className="auth-divider-line" />
        <span className="auth-divider-text">or continue with</span>
        <span className="auth-divider-line" />
      </div>

      <div className="auth-social-row" aria-label="Social sign-in options">
        <button type="button" className="auth-social-btn" aria-label="Continue with Google" title="Google sign-in coming soon" disabled>
          <GoogleIcon />
        </button>
        <button type="button" className="auth-social-btn" aria-label="Continue with Apple" disabled>
          <AppleIcon />
        </button>
        <button type="button" className="auth-social-btn" aria-label="Continue with Facebook" disabled>
          <FacebookIcon />
        </button>
      </div>
    </AuthShell>
  );
}
