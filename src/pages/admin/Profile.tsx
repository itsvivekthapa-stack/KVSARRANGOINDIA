import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2, Save, KeyRound, Mail, Shield, Eye, EyeOff, Check, X,
  Camera, Pencil, ImagePlus, Trash2, User as UserIcon, LogOut,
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
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useNavigate } from "react-router-dom";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const BUCKET = "profile-media";
const SIGNED_TTL = 60 * 60 * 24 * 7; // 7 days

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

async function signedUrlFor(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || path.startsWith("data:") || path.startsWith("blob:")) return path;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_TTL);
  if (error) return null;
  return data.signedUrl;
}

export default function Profile() {
  useDocumentTitle("Profile");
  const { user, profile, refreshRole, isSuperAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logActivity("Signed out").catch(() => {});
      await signOut();
      toast({ title: "Signed out", description: "You have been securely signed out." });
      navigate("/auth", { replace: true });
    } catch (err: any) {
      toast({ title: "Sign out failed", description: err.message, variant: "destructive" });
      setSigningOut(false);
    }
  };

  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(profile?.name ?? "");
    setTagline(profile?.tagline ?? "");
    (async () => {
      setAvatarUrl(await signedUrlFor(profile?.avatar_url));
      setBannerUrl(await signedUrlFor(profile?.banner_url));
    })();
  }, [profile]);

  const dirty =
    (profile?.name ?? "") !== name.trim() ||
    (profile?.tagline ?? "") !== tagline.trim();

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameParsed = z.string().trim().min(1).max(100).safeParse(name);
    if (!nameParsed.success) return toast({ title: "Enter a valid name", variant: "destructive" });
    const tagParsed = z.string().trim().max(80).safeParse(tagline);
    if (!tagParsed.success) return toast({ title: "Tagline too long", description: "Max 80 characters.", variant: "destructive" });
    setBusy(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ name: nameParsed.data, tagline: tagParsed.data || null } as any)
        .eq("id", user!.id);
      if (error) throw error;
      await logActivity("Profile updated");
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

  const uploadMedia = async (
    file: File,
    kind: "avatar" | "banner",
  ) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Choose an image file", variant: "destructive" });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ title: "Image too large", description: "Max 8 MB.", variant: "destructive" });
      return;
    }
    const setBusyFn = kind === "avatar" ? setUploadingAvatar : setUploadingBanner;
    setBusyFn(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().slice(0, 5);
      const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
      if (upErr) throw upErr;

      const column = kind === "avatar" ? "avatar_url" : "banner_url";
      const prev = kind === "avatar" ? profile?.avatar_url : profile?.banner_url;

      const { error: dbErr } = await supabase
        .from("profiles")
        .update({ [column]: path } as any)
        .eq("id", user.id);
      if (dbErr) throw dbErr;

      // best-effort remove old
      if (prev) await supabase.storage.from(BUCKET).remove([prev]).catch(() => {});

      const signed = await signedUrlFor(path);
      if (kind === "avatar") setAvatarUrl(signed);
      else setBannerUrl(signed);

      await logActivity(`${kind === "avatar" ? "Avatar" : "Banner"} updated`);
      toast({ title: `${kind === "avatar" ? "Profile picture" : "Banner"} updated` });
      refreshRole();
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setBusyFn(false);
    }
  };

  const removeMedia = async (kind: "avatar" | "banner") => {
    if (!user) return;
    const prev = kind === "avatar" ? profile?.avatar_url : profile?.banner_url;
    if (!prev) return;
    const column = kind === "avatar" ? "avatar_url" : "banner_url";
    try {
      const { error } = await supabase.from("profiles").update({ [column]: null } as any).eq("id", user.id);
      if (error) throw error;
      await supabase.storage.from(BUCKET).remove([prev]).catch(() => {});
      if (kind === "avatar") setAvatarUrl(null);
      else setBannerUrl(null);
      toast({ title: `${kind === "avatar" ? "Profile picture" : "Banner"} removed` });
      refreshRole();
    } catch (err: any) {
      toast({ title: "Remove failed", description: err.message, variant: "destructive" });
    }
  };

  const strength = useMemo(() => scorePassword(pwd), [pwd]);
  const strengthLabel = ["Too short", "Weak", "Fair", "Good", "Strong"][strength];
  const strengthColor = ["bg-destructive", "bg-destructive", "bg-amber-500", "bg-primary", "bg-emerald-500"][strength];
  const match = pwd.length > 0 && pwd2.length > 0 ? pwd === pwd2 : null;

  const emailStr = user?.email ?? "";
  const displayName = profile?.name || emailStr.split("@")[0] || "You";
  const displayTagline = profile?.tagline || (isSuperAdmin ? "Primary Administration" : "Administration");
  const createdAt = (user as any)?.created_at ? new Date((user as any).created_at) : null;
  const lastSignIn = profile?.last_login
    ? new Date(profile.last_login)
    : (user as any)?.last_sign_in_at
    ? new Date((user as any).last_sign_in_at)
    : null;
  const daysJoined = createdAt ? Math.max(1, Math.floor((Date.now() - createdAt.getTime()) / 86400000)) : null;
  const lastSignInShort = lastSignIn ? formatDistanceToNow(lastSignIn, { addSuffix: false }).replace("about ", "") : "—";

  const scrollToEdit = () => {
    document.getElementById("personal-details")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => document.getElementById("name")?.focus(), 400);
  };

  return (
    <AdminLayout>
      <PageHeader title="Your profile" subtitle="Your account details, role, and security settings." />

      {/* Hero identity card — full width, responsive */}
      <div className="mb-8">
        <div className="relative w-full rounded-2xl bg-white text-neutral-900 p-2 shadow-[0_16px_40px_-24px_rgba(15,23,42,0.2)] ring-1 ring-neutral-200 overflow-hidden">
          {/* Banner */}
          <div className="relative h-24 sm:h-32 md:h-40 rounded-xl overflow-hidden bg-neutral-100">
            {bannerUrl ? (
              <img src={bannerUrl} alt="Profile banner" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div
                className="absolute inset-0"
                style={{ background: avatarGradient(emailStr || "banner") }}
                aria-hidden
              />
            )}

            {/* Banner controls */}
            <div className="absolute top-2 right-2 flex items-center gap-1">
              {bannerUrl && (
                <button
                  type="button"
                  onClick={() => removeMedia("banner")}
                  className="h-7 w-7 rounded-full bg-white/85 backdrop-blur hover:bg-white transition-colors flex items-center justify-center ring-1 ring-neutral-200 shadow-sm"
                  aria-label="Remove banner"
                >
                  <Trash2 className="h-3 w-3 text-neutral-700" />
                </button>
              )}
              <button
                type="button"
                onClick={() => bannerInput.current?.click()}
                disabled={uploadingBanner}
                className="inline-flex items-center gap-1 rounded-full bg-white/90 backdrop-blur px-2.5 py-1 text-[10px] font-medium ring-1 ring-neutral-200 shadow-sm hover:bg-white transition-colors disabled:opacity-60"
              >
                {uploadingBanner ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3 text-neutral-700" />}
                {bannerUrl ? "Change" : "Add banner"}
              </button>
            </div>
            <input
              ref={bannerInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadMedia(f, "banner");
                e.target.value = "";
              }}
            />
          </div>

          {/* Body row: avatar + info + edit */}
          <div className="px-4 sm:px-6 pt-3 pb-5 flex items-start gap-4">
            {/* Avatar */}
            <div className="relative -mt-10 sm:-mt-12 shrink-0">
              <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-full flex items-center justify-center bg-neutral-100 ring-4 ring-white shadow-md overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Profile" className="h-full w-full object-cover" />
                ) : (
                  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden>
                    <rect width="64" height="64" fill="#e5e7eb" />
                    <circle cx="32" cy="25" r="11" fill="#9ca3af" />
                    <path d="M12 58c2-11 11-17 20-17s18 6 20 17v2H12v-2z" fill="#9ca3af" />
                  </svg>
                )}
              </div>
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                disabled={uploadingAvatar}
                className="absolute -bottom-0.5 -right-0.5 h-7 w-7 rounded-full bg-neutral-900 text-white flex items-center justify-center ring-2 ring-white hover:bg-neutral-700 transition-colors disabled:opacity-60"
                aria-label="Change profile picture"
              >
                {uploadingAvatar ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
              </button>
              <input
                ref={avatarInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadMedia(f, "avatar");
                  e.target.value = "";
                }}
              />
            </div>

            {/* Info */}
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-serif text-lg sm:text-xl font-semibold leading-tight break-words">
                      {displayName}
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-neutral-500 mt-1 break-words">{displayTagline}</p>
                  <p className="mt-1 text-[11px] sm:text-xs text-neutral-400 truncate">{emailStr}</p>
                </div>
                <button
                  type="button"
                  onClick={scrollToEdit}
                  aria-label="Edit profile details"
                  className="h-8 w-8 rounded-full bg-neutral-100 hover:bg-neutral-200 transition-colors flex items-center justify-center ring-1 ring-neutral-200 shrink-0"
                >
                  <Pencil className="h-3.5 w-3.5 text-neutral-700" />
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Personal details */}
        <form id="personal-details" onSubmit={saveDetails} className="institutional-card p-6 sm:p-7 space-y-4 scroll-mt-24">
          <div>
            <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Personal details
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Your name and tagline appear on your profile card and activity logs.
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
            <Label htmlFor="tagline">Tagline <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input
              id="tagline"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={80}
              placeholder="e.g. Vice Principal · Shift II"
            />
            <p className="text-[11px] text-muted-foreground">Shown under your name on the profile card. {tagline.length}/80</p>
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 flex items-center gap-2 text-sm">
              {isSuperAdmin ? (
                <><Shield className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Primary Administration</>
              ) : (
                <><Shield className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Administration</>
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
              <KeyRound className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Change password
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              At least 8 characters with mixed case and a number is recommended.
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

      <div className="mt-6">
        <div className="institutional-card p-6 sm:p-7">
          <h3 className="font-serif text-lg font-semibold">Account details</h3>
          <div className="mt-4 grid sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-muted/30 border border-border px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Joined</p>
              <p className="font-medium mt-1">{createdAt ? format(createdAt, "d MMM yyyy") : "—"}</p>
            </div>
            <div className="rounded-lg bg-muted/30 border border-border px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Last sign-in</p>
              <p className="font-medium mt-1">{lastSignIn ? formatDistanceToNow(lastSignIn, { addSuffix: true }) : "—"}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <div className="institutional-card p-6 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
                <LogOut className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> Sign out
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                End your session on this device. You'll need to sign in again to access the dashboard.
              </p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive shrink-0">
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Sign out of your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    You'll be returned to the sign-in screen. Any unsaved changes on this page will be lost.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {signingOut ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <LogOut className="h-4 w-4 mr-2" />}
                    Sign out
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
