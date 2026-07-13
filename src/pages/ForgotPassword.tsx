import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "@/components/Brand";
import { CreditLine } from "@/components/CreditLine";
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
    <div className="min-h-dvh flex flex-col bg-gradient-to-br from-background via-background to-primary-soft/40">
      <header className="container py-6">
        <Button asChild variant="ghost" size="sm" className="gap-2">
          <Link to="/auth"><ChevronLeft className="h-4 w-4" />Back to sign in</Link>
        </Button>
      </header>
      <main className="flex-1 flex items-center justify-center px-4 pb-12 animate-fade-up">
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-7"><Brand size="lg" showText={false} /></div>
          <div className="text-center mb-8">
            <p className="text-xs uppercase tracking-[0.2em] text-primary font-medium mb-2">Account recovery</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Forgot password</h1>
            <p className="text-sm text-muted-foreground mt-2">
              Enter your administration email. We will send a secure reset link.
            </p>
          </div>
          <div className="institutional-card p-6 sm:p-8">
            {sent ? (
              <div className="text-center space-y-3">
                <p className="text-sm text-foreground">A reset link has been sent to <span className="font-medium">{email}</span>.</p>
                <p className="text-xs text-muted-foreground">If you don't see it, check spam. The link expires shortly.</p>
                <Button asChild variant="outline" className="w-full"><Link to="/auth">Return to sign in</Link></Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="name@kvs.gov.in" />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reset link"}
                </Button>
              </form>
            )}
          </div>
          <CreditLine className="mt-6" />
        </div>
      </main>
    </div>
  );
}
