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

  const daysJoined = createdAt ? Math.max(1, Math.floor((Date.now() - createdAt.getTime()) / 86400000)) : null;
  const lastSignInShort = lastSignIn ? formatDistanceToNow(lastSignIn, { addSuffix: false }).replace("about ", "") : "—";
  const scrollToEdit = () => {
    document.getElementById("personal-details")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => document.getElementById("name")?.focus(), 400);
  };

  return (
    <AdminLayout>
      <PageHeader title="Your profile" subtitle="Your account details, role, and security settings." />

      {/* Hero identity card — reference-styled */}
      <div className="mb-8 flex justify-center">
        <div className="relative w-full max-w-md rounded-[28px] bg-neutral-900 text-neutral-50 p-3 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.5)] ring-1 ring-white/5">
          {/* Aurora banner */}
          <div className="relative h-32 rounded-[20px] overflow-hidden">
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(120% 90% at 10% 20%, #f97316 0%, transparent 55%), radial-gradient(100% 80% at 80% 10%, #ec4899 0%, transparent 60%), radial-gradient(120% 100% at 60% 90%, #6366f1 0%, transparent 60%), linear-gradient(135deg, #1e1b4b, #0f172a)",
              }}
              aria-hidden
            />
            <div className="absolute inset-0 mix-blend-overlay opacity-40" style={{ background: "radial-gradient(60% 40% at 30% 30%, #fff 0%, transparent 60%)" }} aria-hidden />

            {/* Role pill (top-right) */}
            <div className="absolute top-3 right-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-900/70 backdrop-blur px-2.5 py-1 text-[11px] font-medium ring-1 ring-white/10">
                {isSuperAdmin ? <Crown className="h-3 w-3 text-amber-300" /> : <Shield className="h-3 w-3 text-sky-300" />}
                {isSuperAdmin ? "Super" : "Admin"}
              </span>
            </div>

            {/* Avatar (bottom-left, overlapping) */}
            <div className="absolute -bottom-8 left-4">
              <div
                className="h-16 w-16 rounded-full flex items-center justify-center text-white font-semibold text-lg ring-4 ring-neutral-900 shadow-lg"
                style={{ background: avatarGradient(emailStr || "profile") }}
                aria-hidden
              >
                {initials(profile?.name ?? "", emailStr)}
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="pt-11 px-3 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-semibold truncate">{displayName}</h2>
                <p className="text-[13px] text-neutral-400 truncate">{isSuperAdmin ? "Super Administrator" : "Administrator"}</p>
              </div>
              <button
                type="button"
                onClick={scrollToEdit}
                aria-label="Edit profile"
                className="h-9 w-9 rounded-full bg-neutral-800 hover:bg-neutral-700 transition-colors flex items-center justify-center ring-1 ring-white/10 shrink-0"
              >
                <KeyRound className="h-4 w-4 text-neutral-200" />
              </button>
            </div>

            {/* Stat pills */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="flex items-center gap-2 rounded-2xl bg-neutral-800/60 px-3 py-2.5 ring-1 ring-white/5">
                <span className="h-7 w-7 rounded-full bg-amber-400/15 text-amber-300 flex items-center justify-center">
                  <Crown className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[13px] font-semibold truncate">{isSuperAdmin ? "Super" : "Admin"}</p>
                  <p className="text-[10px] text-neutral-400">Role</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-neutral-800/60 px-3 py-2.5 ring-1 ring-white/5">
                <span className="h-7 w-7 rounded-full bg-sky-400/15 text-sky-300 flex items-center justify-center">
                  <Calendar className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[13px] font-semibold truncate">{daysJoined ?? "—"}</p>
                  <p className="text-[10px] text-neutral-400">Days in</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-neutral-800/60 px-3 py-2.5 ring-1 ring-white/5">
                <span className="h-7 w-7 rounded-full bg-fuchsia-400/15 text-fuchsia-300 flex items-center justify-center">
                  <Clock className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[13px] font-semibold truncate">{lastSignInShort}</p>
                  <p className="text-[10px] text-neutral-400">Last seen</p>
                </div>
              </div>
            </div>

            {/* CTA */}
            <button
              type="button"
              onClick={scrollToEdit}
              className="mt-3 w-full rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 transition-colors py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(59,130,246,0.6)]"
            >
              Edit profile
            </button>

            <p className="mt-3 text-[11px] text-neutral-500 text-center flex items-center justify-center gap-1.5">
              <Mail className="h-3 w-3" /> {emailStr}
            </p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 max-w-5xl">
        {/* Personal details */}
        <form id="personal-details" onSubmit={saveName} className="institutional-card p-6 sm:p-7 space-y-4 scroll-mt-24">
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
