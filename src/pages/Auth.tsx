import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Brand } from "@/components/Brand";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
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
  useDocumentTitle("Sign in");
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate("/admin", { replace: true });
  }, [user, loading, navigate]);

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
          description: "Your account is pending approval by a super admin.",
        });
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: { user: u } } = await supabase.auth.getUser();
        if (u) await supabase.from("profiles").update({ last_login: new Date().toISOString() }).eq("id", u.id);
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
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14 animate-fade-up">
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-6">
            <Brand size="lg" showText={false} />
          </div>
          <div className="text-center mb-7">
            <p className="text-[10px] uppercase tracking-[0.28em] text-primary font-semibold mb-2">
              Administrative Portal
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold">
              {mode === "signin" ? "Admin Sign In" : "Request Admin Access"}
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              {mode === "signin"
                ? "Enter your credentials to access the dashboard."
                : "Your account will be reviewed by a super admin."}
            </p>
          </div>

          <div className="institutional-card p-6 sm:p-8">
            <form onSubmit={handleEmail} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="name">Full name</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mr. R. Sharma" maxLength={100} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@school.in" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {mode === "signin" && (
                    <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <PasswordInput
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  placeholder="••••••••"
                />
              </div>
              <Button type="submit" size="lg" className="w-full bg-foreground text-background hover:bg-foreground/90" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "signin" ? "Sign in" : "Request access"}
              </Button>
            </form>
          </div>

          <div className="flex items-center justify-center gap-5 text-sm text-muted-foreground mt-6">
            <Link to="/" className="hover:text-foreground transition-colors">← Back to home</Link>
            <span className="opacity-40">·</span>
            <button
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="hover:text-foreground transition-colors"
            >
              {mode === "signin" ? "Request access" : "Sign in instead"}
            </button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
