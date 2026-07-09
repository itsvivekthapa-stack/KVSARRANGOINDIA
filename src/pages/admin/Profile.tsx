import { useEffect, useMemo, useState } from "react";
import {
  Loader2, Save, KeyRound, Mail, Shield, Crown, Eye, EyeOff, Check, X, Clock, Calendar,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

function avatarGradient(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const a = h % 360;
  const b = (a + 40) % 360;
  return `linear-gradient(135deg, hsl(${a} 70% 55%), hsl(${b} 70% 42%))`;
}

function initials(name: string, email: string) {
  const src = (name || email || "?").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function scorePassword(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(score, 4);
}

export default function Profile() {
  useDocumentTitle("Profile");
  const { user, profile, refreshRole, isSuperAdmin } = useAuth();
  const [name, setName] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);

  useEffect(() => { setName(profile?.name ?? ""); }, [profile]);

  const dirty = (profile?.name ?? "") !== name.trim();

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = z.string().trim().min(1).max(100).safeParse(name);
    if (!parsed.success) return toast({ title: "Enter a valid name", variant: "destructive" });
    setBusy(true);
    try {
      const { error } = await supabase.from("profiles").update({ name: parsed.data }).eq("id", user!.id);
      if (error) throw error;
      await logActivity("Profile updated", `Name set to ${parsed.data}`);
      toast({ title: "Profile saved" });
      refreshRole();
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 6) return toast({ title: "Password too short", description: "Minimum 6 characters.", variant: "destructive" });
    if (pwd !== pwd2) return toast({ title: "Passwords don't match", variant: "destructive" });
    setPwdBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pwd });
      if (error) throw error;
      await logActivity("Password changed");
      toast({ title: "Password updated" });
      setPwd(""); setPwd2("");
    } catch (err: any) {
      toast({ title: "Update failed", description: err.message, variant: "destructive" });
    } finally { setPwdBusy(false); }
  };

  const strength = useMemo(() => scorePassword(pwd), [pwd]);
  const strengthLabel = ["Too short", "Weak", "Fair", "Good", "Strong"][strength];
  const strengthColor = [
    "bg-destructive", "bg-destructive", "bg-amber-500", "bg-primary", "bg-emerald-500",
  ][strength];
  const match = pwd.length > 0 && pwd2.length > 0 ? pwd === pwd2 : null;

  const emailStr = user?.email ?? "";
  const displayName = profile?.name || emailStr.split("@")[0] || "You";
  const createdAt = (user as any)?.created_at ? new Date((user as any).created_at) : null;
  const lastSignIn = (user as any)?.last_sign_in_at ? new Date((user as any).last_sign_in_at) : null;

  return (
    <AdminLayout>
      <PageHeader title="Your profile" subtitle="Your account details, role, and security settings." />

      {/* Identity card */}
      <div className="institutional-card overflow-hidden mb-6">
        <div
          className="h-24 sm:h-28 w-full"
          style={{ background: avatarGradient(emailStr || "profile") }}
          aria-hidden
        />
        <div className="px-5 sm:px-7 pb-6 -mt-10 sm:-mt-12 flex flex-col sm:flex-row sm:items-end gap-4">
          <div
            className="h-20 w-20 sm:h-24 sm:w-24 rounded-full flex items-center justify-center text-white font-semibold text-2xl shrink-0 ring-4 ring-background shadow-md"
            style={{ background: avatarGradient(emailStr || "profile") }}
            aria-hidden
          >
            {initials(profile?.name ?? "", emailStr)}
          </div>
          <div className="min-w-0 flex-1 pt-2 sm:pt-0 sm:pb-2">
            <h2 className="font-serif text-2xl font-semibold truncate">{displayName}</h2>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <Mail className="h-3.5 w-3.5" /> {emailStr}
            </p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {isSuperAdmin ? (
                <Badge className="bg-accent text-accent-foreground hover:bg-accent gap-1">
                  <Crown className="h-3 w-3" /> Super Administrator
                </Badge>
              ) : (
                <Badge variant="secondary" className="gap-1">
                  <Shield className="h-3 w-3" /> Administrator
                </Badge>
              )}
              {createdAt && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Joined {format(createdAt, "d MMM yyyy")}
                </span>
              )}
              {lastSignIn && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Last sign-in {formatDistanceToNow(lastSignIn, { addSuffix: true })}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 max-w-5xl">
        {/* Personal details */}
        <form onSubmit={saveName} className="institutional-card p-6 sm:p-7 space-y-4">
          <div>
            <h3 className="font-serif text-lg font-semibold">Personal details</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Your name appears on activity logs and arrangement history.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email address</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="email" value={emailStr} disabled className="pl-9" />
            </div>
            <p className="text-[11px] text-muted-foreground">Email cannot be changed here.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 flex items-center gap-2 text-sm">
              {isSuperAdmin ? (
                <><Crown className="h-4 w-4 text-accent" /> Super Administrator</>
              ) : (
                <><Shield className="h-4 w-4 text-primary" /> Administrator</>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" className="gap-2" disabled={busy || !dirty}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save changes
            </Button>
            {dirty && !busy && (
              <span className="text-xs text-muted-foreground">Unsaved changes</span>
            )}
          </div>
        </form>

        {/* Password */}
        <form onSubmit={changePassword} className="institutional-card p-6 sm:p-7 space-y-4">
          <div>
            <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" /> Change password
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Choose a strong password with at least 8 characters, mixed case, and a number.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pwd">New password</Label>
            <div className="relative">
              <Input
                id="pwd"
                type={showPwd ? "text" : "password"}
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                aria-label={showPwd ? "Hide password" : "Show password"}
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {pwd.length > 0 && (
              <div className="pt-1">
                <div className="flex gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors ${i < strength ? strengthColor : "bg-muted"}`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Strength: {strengthLabel}</p>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pwd2">Confirm new password</Label>
            <div className="relative">
              <Input
                id="pwd2"
                type={showPwd ? "text" : "password"}
                value={pwd2}
                onChange={(e) => setPwd2(e.target.value)}
                autoComplete="new-password"
                className="pr-9"
              />
              {match !== null && (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                  {match ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <X className="h-4 w-4 text-destructive" />
                  )}
                </div>
              )}
            </div>
            {match === false && (
              <p className="text-[11px] text-destructive">Passwords don't match.</p>
            )}
          </div>
          <Button
            type="submit"
            variant="outline"
            className="gap-2"
            disabled={pwdBusy || pwd.length < 6 || pwd !== pwd2}
          >
            {pwdBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Update password
          </Button>
        </form>
      </div>
    </AdminLayout>
  );
}
