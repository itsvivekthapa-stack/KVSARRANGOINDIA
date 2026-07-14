import { useEffect, useMemo, useRef, useState } from "react";
import {
  Trash2, ShieldCheck, UserPlus, Mail, MoreVertical,
  ArrowUp, ArrowDown, Search, Crown, Clock, CheckCircle2, XCircle, Bell, Sparkles,
  Eye, EyeOff, Copy, Check,
  MessageSquare,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { motion } from "framer-motion";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import adminsHero from "@/assets/admins-hero-v2.png.asset.json";
import adminsPending from "@/assets/admins-pending.png.asset.json";
import adminsStats from "@/assets/admins-stats.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";

interface AdminRow {
  user_id: string;
  role: "admin" | "super_admin";
  name: string;
  email: string;
  created_at: string;
  last_login: string | null;
  avatar_path: string | null;
  banner_path: string | null;
  tagline: string | null;
}
interface PendingRow {
  user_id: string;
  name: string;
  email: string;
  created_at: string;
  avatar_path: string | null;
  access_note: string | null;
}

const schema = z.object({ email: z.string().trim().email("Enter a valid email").max(255) });
const BUCKET = "profile-media";
const SIGNED_TTL = 60 * 60;

async function signedUrlFor(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_TTL);
  return data?.signedUrl ?? null;
}

/** Stable WhatsApp-style default silhouette. All artwork stays away from the edge so it never clips. */
function DefaultAvatar({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 72 72"
      preserveAspectRatio="xMidYMid meet"
      className={className}
      aria-hidden
    >
      <circle cx="36" cy="36" r="36" fill="#e4e8ed" />
      <circle cx="36" cy="28" r="11" fill="#ffffff" />
      <path
        d="M17 62c2.7-12.8 10.4-19.7 19-19.7S52.3 49.2 55 62H17Z"
        fill="#ffffff"
      />
    </svg>
  );
}

function Avatar({
  url, size = 44, ring = "ring-2 ring-white", imageClassName = "object-cover",
}: { url: string | null; size?: number; ring?: string; imageClassName?: string }) {
  return (
    <div
      className={`shrink-0 rounded-full overflow-hidden bg-white shadow-sm ${ring}`}
      style={{ width: size, height: size, aspectRatio: "1 / 1" }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="eager"
          decoding="async"
          className={`h-full w-full block ${imageClassName}`}
          style={{ objectPosition: "center" }}
        />
      ) : (
        <DefaultAvatar className="h-full w-full" />
      )}
    </div>
  );
}

export default function Admins() {
  useDocumentTitle("Manage Administration");
  const { isSuperAdmin, user } = useAuth();
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [avatarMap, setAvatarMap] = useState<Record<string, string | null>>({});
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "super_admin">("admin");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "super_admin">("all");
  const [addOpen, setAddOpen] = useState(false);
  const [detail, setDetail] = useState<AdminRow | null>(null);
  const [detailBanner, setDetailBanner] = useState<string | null>(null);
  const [showUserId, setShowUserId] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState(false);
  const pendingRef = useRef<HTMLDivElement | null>(null);

  const [approving, setApproving] = useState<PendingRow | null>(null);
  const [approveRole, setApproveRole] = useState<"admin" | "super_admin">("admin");
  const [rejecting, setRejecting] = useState<PendingRow | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectingBusy, setRejectingBusy] = useState(false);

  const load = async () => {
    const [{ data: roles, error: rolesError }, { data: profs, error: profilesError }] = await Promise.all([
      supabase.from("user_roles").select("user_id, role, created_at"),
      supabase.from("profiles").select("id, name, email, created_at, last_login, avatar_url, banner_url, tagline, access_status, access_note, access_requested_at"),
    ]);
    if (rolesError || profilesError || !roles || !profs) {
      setRows([]);
      setPending([]);
      toast({ title: "Couldn't load administration", description: rolesError?.message ?? profilesError?.message, variant: "destructive" });
      return;
    }
    const profById = new Map((profs ?? []).map((p: any) => [p.id, p]));

    const dedup = new Map<string, AdminRow>();
    for (const r of roles as Array<{ user_id: string; role: string; created_at: string }>) {
      const p: any = profById.get(r.user_id);
      if (!p) continue;
      if (r.role === "pending_admin") continue;
      const existing = dedup.get(r.user_id);
      const newRole = (existing?.role === "super_admin" ? "super_admin" : r.role) as "admin" | "super_admin";
      dedup.set(r.user_id, {
        user_id: r.user_id,
        role: newRole,
        name: p?.name ?? "—",
        email: p?.email ?? "—",
        created_at: r.created_at,
        last_login: p?.last_login ?? null,
        avatar_path: p?.avatar_url ?? null,
        banner_path: p?.banner_url ?? null,
        tagline: p?.tagline ?? null,
      });
    }
    const pendingMap = new Map<string, PendingRow>();
    for (const p of profs as any[]) {
      if (p.access_status !== "pending" || dedup.has(p.id)) continue;
      pendingMap.set(p.id, {
        user_id: p.id,
        name: p.name ?? "—",
        email: p.email ?? "—",
        created_at: p.access_requested_at ?? p.created_at,
        avatar_path: p.avatar_url ?? null,
        access_note: p.access_note ?? null,
      });
    }
    const admins = [...dedup.values()].sort((a, b) => a.name.localeCompare(b.name));
    const pends = [...pendingMap.values()].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    setRows(admins);
    setPending(pends);

    // Resolve signed URLs for avatars in parallel.
    const all = [...admins, ...pends];
    const entries = await Promise.all(
      all.map(async (r) => [r.user_id, await signedUrlFor(r.avatar_path)] as const)
    );
    setAvatarMap(Object.fromEntries(entries));
  };
  useEffect(() => { load(); }, []);

  // Load banner when opening detail
  useEffect(() => {
    let cancel = false;
    (async () => {
      setDetailBanner(null);
      if (detail?.banner_path) {
        const u = await signedUrlFor(detail.banner_path);
        if (!cancel) setDetailBanner(u);
      }
    })();
    return () => { cancel = true; };
  }, [detail]);

  const setRoleAtomic = async (userId: string, newRole: "admin" | "super_admin") => {
    const { error } = await (supabase as any).rpc("set_user_role", { _target: userId, _new_role: newRole });
    if (error) throw error;
  };

  const grant = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ email });
    if (!parsed.success) return toast({ title: "Invalid email", variant: "destructive" });
    setBusy(true);
    try {
      const { data: prof } = await supabase.from("profiles").select("id, name").eq("email", email.trim().toLowerCase()).maybeSingle();
      if (!prof) {
        toast({ title: "User not found", description: "This email has not registered yet.", variant: "destructive" });
        return;
      }
      await setRoleAtomic(prof.id, role);
      await logActivity("Admin role granted", `${role} → ${email}`);
      toast({ title: "Administration added", description: `${prof.name || email} is now ${role === "super_admin" ? "Primary Administration" : "Administration"}.` });
      setEmail(""); setAddOpen(false); load();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const confirmApprove = async () => {
    if (!approving) return;
    try {
      await setRoleAtomic(approving.user_id, approveRole);
      await logActivity("Admin approved", `${approveRole} → ${approving.email}`);
      toast({ title: "Approved", description: `${approving.name || approving.email} is now ${approveRole === "super_admin" ? "Primary Administration" : "Administration"}.` });
      setApproving(null); setApproveRole("admin"); load();
    } catch (err: any) { toast({ title: "Failed", description: err.message, variant: "destructive" }); }
  };

  const reject = async () => {
    if (!rejecting) return;
    setRejectingBusy(true);
    try {
      const { error } = await (supabase as any).rpc("reject_admin_access", {
        _target: rejecting.user_id,
        _reason: rejectionReason.trim(),
      });
      if (error) throw error;
      await logActivity("Admin request rejected", rejecting.email);
      toast({ title: "Request rejected", description: `${rejecting.name || rejecting.email} can submit a new request after two minutes.` });
      setRejecting(null);
      setRejectionReason("");
      await load();
    } catch (err: any) {
      toast({ title: "Couldn't reject request", description: err.message, variant: "destructive" });
    } finally {
      setRejectingBusy(false);
    }
  };

  const changeRole = async (row: AdminRow, newRole: "admin" | "super_admin") => {
    if (row.user_id === user?.id && row.role === "super_admin" && newRole === "admin") {
      return toast({ title: "Action blocked", description: "You cannot demote yourself.", variant: "destructive" });
    }
    try {
      await setRoleAtomic(row.user_id, newRole);
      await logActivity("Role changed", `${row.email} → ${newRole}`);
      toast({ title: "Role updated", description: `${row.name || row.email} is now ${newRole === "super_admin" ? "Primary Administration" : "Administration"}.` });
      load();
    } catch (err: any) { toast({ title: "Failed", description: err.message, variant: "destructive" }); }
  };

  const revoke = async (row: AdminRow) => {
    if (row.user_id === user?.id) {
      return toast({ title: "Action blocked", description: "You cannot remove yourself.", variant: "destructive" });
    }
    const { error } = await supabase.from("user_roles").delete().eq("user_id", row.user_id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Admin removed", row.email);
    toast({ title: "Removed", description: row.email });
    load();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (roleFilter !== "all" && r.role !== roleFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q);
    });
  }, [rows, query, roleFilter]);

  const superCount = rows.filter((r) => r.role === "super_admin").length;
  const adminCount = rows.length - superCount;

  const openNotifications = () => {
    if (pending.length > 0) {
      setApproveRole("admin");
      setApproving(pending[0]);
      requestAnimationFrame(() => pendingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      return;
    }
    toast({ title: "No pending requests", description: "New admin requests will appear here." });
  };

  const readOnly = !isSuperAdmin;


  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px]">
          {/* Hero */}
          <section className="upload-hero relative h-[210px] overflow-hidden rounded-lg sm:h-[280px] lg:h-[330px]">
            <img
              src={assetUrl(adminsHero)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[62%_50%] sm:object-center"
              draggable={false}
              loading="eager"
              decoding="async"
            />
            <div className="upload-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full flex-col justify-end gap-4 p-5 sm:p-8 lg:p-10">
              <h1 className="max-w-[12ch] font-serif text-[32px] font-semibold leading-[0.98] text-[hsl(var(--upload-on-dark))] sm:text-[48px] lg:text-[56px]">
                Administration
              </h1>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setAddOpen(true)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-[hsl(var(--upload-ink))] shadow-md transition hover:bg-white/90 sm:h-12 sm:px-6"
                  >
                    <UserPlus className="h-4 w-4" /> Add administration
                  </button>
                )}
                {readOnly && (
                  <span className="inline-flex h-11 items-center gap-2 rounded-lg bg-white/15 px-4 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur sm:h-12">
                    <Eye className="h-4 w-4" /> View only
                  </span>
                )}
                {!readOnly && pending.length > 0 && (
                  <button
                    type="button"
                    onClick={openNotifications}
                    className="relative inline-flex h-11 items-center gap-2 rounded-lg bg-white/15 px-4 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25 sm:h-12"
                  >
                    <Bell className="h-4 w-4" />
                    {pending.length} pending
                    <span className="ml-1 h-2 w-2 rounded-full bg-[#ff8fa3]" />
                  </button>
                )}
              </div>

            </div>
          </section>

          {/* Wide overview keeps the artwork useful and avoids dashboard-chip clutter. */}
          <section className="upload-panel relative mt-4 overflow-hidden rounded-lg sm:mt-6">
            <div className="grid min-h-[220px] lg:grid-cols-[minmax(0,0.92fr)_minmax(420px,1.08fr)]">
              <div className="relative z-10 flex flex-col justify-between p-5 sm:p-7 lg:p-8">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))]">
                    <ShieldCheck className="h-[18px] w-[18px]" />
                  </span>
                  <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Overview</h2>
                </div>

                <div className="mt-7 grid grid-cols-3 divide-x divide-[hsl(var(--upload-border))] sm:mt-9">
                  <div className="pr-3 sm:pr-5">
                    <p className="font-serif text-[32px] font-semibold leading-none text-[hsl(var(--upload-ink))] tabular-nums sm:text-[42px]">{rows.length}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[hsl(var(--upload-muted))] sm:text-xs">Total</p>
                  </div>
                  <div className="px-3 sm:px-5">
                    <p className="font-serif text-[32px] font-semibold leading-none text-[hsl(var(--upload-accent))] tabular-nums sm:text-[42px]">{superCount}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[hsl(var(--upload-muted))] sm:text-xs">Primary</p>
                  </div>
                  <div className="pl-3 sm:pl-5">
                    <p className="font-serif text-[32px] font-semibold leading-none text-[hsl(var(--upload-ink))] tabular-nums sm:text-[42px]">{adminCount}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[hsl(var(--upload-muted))] sm:text-xs">Administration</p>
                  </div>
                </div>
              </div>

              <div className="relative min-h-[230px] overflow-hidden border-t border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-ink))] sm:min-h-[290px] lg:min-h-0 lg:border-l lg:border-t-0">
                <img
                  src={assetUrl(adminsStats)}
                  alt="Administration workspace illustration"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,hsl(var(--upload-ink)/0.28)_0%,transparent_45%)]" aria-hidden />
                {!readOnly && pending.length > 0 && (
                  <button
                    type="button"
                    onClick={openNotifications}
                    className="absolute bottom-4 left-4 inline-flex h-10 items-center gap-2 rounded-lg border border-[hsl(var(--upload-on-dark)/0.22)] bg-[hsl(var(--upload-ink)/0.76)] px-3.5 text-xs font-semibold text-[hsl(var(--upload-on-dark))] shadow-lg backdrop-blur-md transition hover:bg-[hsl(var(--upload-ink)/0.9)] sm:bottom-5 sm:left-5"
                  >
                    <Bell className="h-3.5 w-3.5" /> {pending.length} pending
                  </button>
                )}
              </div>
            </div>
          </section>

          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
            {/* Main: list */}
            <div className="upload-panel rounded-lg p-4 sm:p-6 lg:p-7">
              <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))]">
                    <ShieldCheck className="h-[18px] w-[18px]" />
                  </span>
                  <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Team</h2>
                </div>
                <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as any)}>
                  <SelectTrigger className="h-10 w-full rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] text-sm sm:w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    <SelectItem value="super_admin">Primary Administration</SelectItem>
                    <SelectItem value="admin">Administration</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="relative mb-4 sm:mb-5">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--upload-muted))]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search administrators…"
                  className="h-11 w-full rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] pl-10 pr-3 text-sm text-[hsl(var(--upload-ink))] placeholder:text-[hsl(var(--upload-muted))] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--upload-accent))]/30"
                />
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-field))] p-10 text-center text-sm text-[hsl(var(--upload-muted))]">
                  {rows.length === 0 ? "No administrators yet." : "No one matches your filters."}
                </div>
              ) : (
                <motion.ul layout className="grid gap-3 sm:grid-cols-2">
                  {filtered.map((r, index) => {
                    const isSelf = r.user_id === user?.id;
                    return (
                      <motion.li
                        key={r.user_id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(index * 0.025, 0.18), duration: 0.28 }}
                      >
                        <motion.div
                          role="button"
                          tabIndex={0}
                          onClick={() => setDetail(r)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setDetail(r);
                            }
                          }}
                          className="group relative flex w-full items-start gap-3 overflow-hidden rounded-lg border border-[hsl(var(--upload-border))] bg-white p-4 text-left transition-all duration-300 hover:border-[hsl(var(--upload-accent))]/40 hover:shadow-[0_10px_24px_-16px_rgba(60,90,170,0.35)] sm:p-5"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.995 }}
                        >
                          <Avatar url={avatarMap[r.user_id] ?? null} size={52} ring="ring-1 ring-[hsl(var(--upload-border))]" />
                          <div className="min-w-0 flex-1 pr-7">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="line-clamp-2 break-words font-serif text-[15px] font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-[17px]">
                                {r.name || "—"}
                              </h3>
                              {isSelf && (
                                <span className="shrink-0 rounded-md border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[hsl(var(--upload-accent))]">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate font-sans text-[12px] text-[hsl(var(--upload-muted))] sm:text-[13px]">{r.email}</p>
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                              {r.role === "super_admin" ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--upload-accent))]">
                                  <Crown className="h-3 w-3" /> Primary
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--upload-muted))]">
                                  <ShieldCheck className="h-3 w-3" /> Administration
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[hsl(var(--upload-muted))]">
                                <Clock className="h-3 w-3" />
                                {r.last_login ? formatDistanceToNow(new Date(r.last_login), { addSuffix: true }) : "Never"}
                              </span>
                            </div>
                          </div>
                          {!readOnly && (
                          <div onClick={(e) => e.stopPropagation()} className="absolute right-2 top-3 sm:right-3 sm:top-4">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="flex h-8 w-8 items-center justify-center rounded-md text-[hsl(var(--upload-muted))] transition hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-accent))]"
                                  aria-label="Actions"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                {r.role === "admin" && (
                                  <DropdownMenuItem onClick={() => changeRole(r, "super_admin")}>
                                    <ArrowUp className="mr-2 h-4 w-4" /> Promote to Primary Administration
                                  </DropdownMenuItem>
                                )}
                                {r.role === "super_admin" && (
                                  <DropdownMenuItem onClick={() => changeRole(r, "admin")} disabled={isSelf}>
                                    <ArrowDown className="mr-2 h-4 w-4" /> Demote to Administration
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => revoke(r)} disabled={isSelf} className="text-destructive focus:text-destructive">
                                  <Trash2 className="mr-2 h-4 w-4" /> Remove access
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          )}
                        </motion.div>
                      </motion.li>
                    );
                  })}
                </motion.ul>
              )}
            </div>

            {/* Requests use the second illustration as a real visual, not a tiny badge. */}
            <aside className="xl:sticky xl:top-6 xl:self-start">
              <div ref={pendingRef} className="upload-panel scroll-mt-24 overflow-hidden rounded-lg">
                {pending.length === 0 ? (
                  <div className="relative overflow-hidden">
                    <div className="relative h-[240px] bg-[hsl(var(--upload-ink))] sm:h-[290px] xl:h-[255px]">
                      <img
                        src={assetUrl(adminsPending)}
                        alt="Administration request illustration"
                        className="absolute inset-0 h-full w-full object-cover object-center"
                        draggable={false}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 xl:px-5">
                      <div>
                        <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))]">Requests</h2>
                        <p className="mt-1 text-xs text-[hsl(var(--upload-muted))]">All caught up</p>
                      </div>
                      <span className="flex h-10 min-w-10 items-center justify-center rounded-lg bg-[hsl(var(--upload-soft))] px-3 font-serif text-xl font-semibold text-[hsl(var(--upload-accent))] tabular-nums">0</span>
                    </div>
                  </div>
                ) : (
                  <div className="relative">
                    <div className="relative h-[210px] overflow-hidden bg-[hsl(var(--upload-ink))] sm:h-[260px] xl:h-[220px]">
                      <img src={assetUrl(adminsPending)} alt="Administration requests" className="absolute inset-0 h-full w-full object-cover object-center" draggable={false} loading="lazy" decoding="async" />
                      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-[linear-gradient(0deg,hsl(var(--upload-ink)/0.88)_0%,transparent_100%)] px-4 pb-4 pt-14 text-[hsl(var(--upload-on-dark))] sm:px-5">
                        <h2 className="font-serif text-xl font-semibold">Requests</h2>
                        <span className="flex h-8 min-w-8 items-center justify-center rounded-md bg-[hsl(var(--upload-on-dark)/0.16)] px-2 text-sm font-semibold backdrop-blur">{pending.length}</span>
                      </div>
                    </div>
                    <ul className="divide-y divide-[hsl(var(--upload-border))]">
                      {pending.map((p) => (
                        <li key={p.user_id} className="px-4 py-3 sm:px-5">
                          <div className="flex items-start gap-2.5">
                            <Avatar url={avatarMap[p.user_id] ?? null} size={36} ring="ring-1 ring-white" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-[hsl(var(--upload-ink))]">{p.name || "—"}</p>
                              <p className="truncate text-[11px] text-[hsl(var(--upload-muted))]">{p.email}</p>
                              {p.access_note && (
                                <p className="mt-2 line-clamp-3 rounded-md bg-[hsl(var(--upload-field))] p-2 text-[11px] leading-relaxed text-[hsl(var(--upload-ink))]">
                                  <MessageSquare className="mr-1 inline h-3 w-3 text-[hsl(var(--upload-accent))]" />
                                  {p.access_note}
                                </p>
                              )}
                            </div>
                          </div>
                          {!readOnly && (
                          <div className="mt-2.5 flex gap-2">
                            <button
                              type="button"
                              onClick={() => { setApproveRole("admin"); setApproving(p); }}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[hsl(var(--upload-ink))] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[hsl(226_45%_28%)]"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => { setRejecting(p); setRejectionReason(""); }}
                              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[hsl(var(--upload-border))] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[hsl(var(--upload-muted))] transition hover:bg-[hsl(var(--upload-soft))]"
                              aria-label="Reject"
                            >
                              <XCircle className="h-3 w-3" />
                            </button>
                          </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>



      {/* Add administrator dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] overflow-hidden rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] p-0 shadow-[0_24px_70px_-34px_hsl(var(--upload-ink)/0.65)] sm:max-w-lg">
          <div className="relative overflow-hidden border-b border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] px-5 pb-6 pt-7 sm:px-7">
            <div className="relative flex items-start gap-3 pr-7">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--upload-panel))] text-[hsl(var(--upload-accent))] shadow-sm">
                <UserPlus className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-1">
                <DialogTitle className="font-serif text-[24px] leading-tight text-[hsl(var(--upload-ink))] sm:text-[28px]">Add administrator</DialogTitle>
                <DialogDescription className="text-[13px] text-[hsl(var(--upload-muted))] sm:text-sm">
                  Grant access to a registered staff account.
                </DialogDescription>
              </DialogHeader>
            </div>
          </div>
          <form onSubmit={grant} className="space-y-5 px-5 sm:px-7 py-5 sm:py-6">
            <div className="space-y-2">
              <Label htmlFor="add-email" className="text-xs font-semibold text-[hsl(var(--upload-ink))]">Email address</Label>
              <Input
                id="add-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@kvs.gov.in"
                required
                className="h-12 rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] px-4 text-[hsl(var(--upload-ink))] focus-visible:ring-[hsl(var(--upload-accent))]/30"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-[hsl(var(--upload-ink))]">Access level</Label>
              <RadioGroup value={role} onValueChange={(v) => setRole(v as any)} className="grid grid-cols-1 gap-2.5">
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-all ${role === "admin" ? "border-[hsl(var(--upload-accent))] bg-[hsl(var(--upload-soft))] shadow-sm" : "border-[hsl(var(--upload-border))] hover:bg-[hsl(var(--upload-field))]"}`}>
                  <RadioGroupItem value="admin" className="mt-0.5" />
                  <div>
                    <p className="font-medium text-sm flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" /> Administration
                    </p>
                    <p className="text-xs text-[hsl(var(--upload-muted))]">Manage and publish arrangements.</p>
                  </div>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-all ${role === "super_admin" ? "border-[hsl(var(--upload-accent))] bg-[hsl(var(--upload-soft))] shadow-sm" : "border-[hsl(var(--upload-border))] hover:bg-[hsl(var(--upload-field))]"}`}>
                  <RadioGroupItem value="super_admin" className="mt-0.5" />
                  <div>
                    <p className="font-medium text-sm flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5" /> Primary Administration
                    </p>
                    <p className="text-xs text-[hsl(var(--upload-muted))]">Full access including administration management.</p>
                  </div>
                </label>
              </RadioGroup>
            </div>
            <DialogFooter className="gap-2 sm:gap-2 sm:space-x-0">
              <Button type="button" variant="outline" className="h-11 rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))]" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" className="upload-submit h-11 gap-2 rounded-lg" disabled={busy}>
                <UserPlus className="h-4 w-4" /> Grant access
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve dialog */}
      <Dialog open={!!approving} onOpenChange={(o) => !o && setApproving(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[490px] gap-0 overflow-hidden rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] p-0 shadow-[0_24px_80px_-36px_hsl(var(--upload-ink)/0.75)]">
          <div className="relative overflow-visible border-b border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] px-5 pb-16 pt-8 sm:px-8">
            <DialogHeader className="relative text-center space-y-1 pr-6">
              <DialogTitle className="font-serif text-[24px] leading-tight text-[hsl(var(--upload-ink))] sm:text-[28px]">Assign role</DialogTitle>
              <DialogDescription className="text-[13px] text-[hsl(var(--upload-muted))]">
                {approving ? `Choose access for ${approving.name || approving.email}.` : ""}
              </DialogDescription>
            </DialogHeader>
            {approving && (
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full bg-[hsl(var(--upload-panel))] p-1.5 shadow-md ring-1 ring-[hsl(var(--upload-border))]">
                <Avatar url={avatarMap[approving.user_id] ?? null} size={66} ring="" />
              </div>
            )}
          </div>
          <div className="px-5 sm:px-7 pt-12 pb-5 sm:pb-6">
            <RadioGroup value={approveRole} onValueChange={(v) => setApproveRole(v as any)} className="space-y-3">
              {approving?.access_note && (
                <div className="rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] p-3.5 text-left">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-[hsl(var(--upload-muted))]"><MessageSquare className="h-3.5 w-3.5" /> Request note</p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[hsl(var(--upload-ink))]">{approving.access_note}</p>
                </div>
              )}
              <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-all ${approveRole === "admin" ? "border-[hsl(var(--upload-accent))] bg-[hsl(var(--upload-soft))] shadow-sm" : "border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] hover:bg-[hsl(var(--upload-field))]"}`}>
                <RadioGroupItem value="admin" className="mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Administration</p>
                  <p className="text-xs leading-relaxed text-[hsl(var(--upload-muted))]">Can manage and publish arrangements.</p>
                </div>
              </label>
              <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-all ${approveRole === "super_admin" ? "border-[hsl(var(--upload-accent))] bg-[hsl(var(--upload-soft))] shadow-sm" : "border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] hover:bg-[hsl(var(--upload-field))]"}`}>
                <RadioGroupItem value="super_admin" className="mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm flex items-center gap-1.5"><Crown className="h-3.5 w-3.5" /> Primary Administration</p>
                  <p className="text-xs leading-relaxed text-[hsl(var(--upload-muted))]">Full access including administration management.</p>
                </div>
              </label>
            </RadioGroup>
            <div className="mt-5 space-y-2">
              <Button className="upload-submit h-11 w-full rounded-lg" onClick={confirmApprove}>
                Approve as {approveRole === "super_admin" ? "Primary Administration" : "Administration"}
              </Button>
              <Button variant="outline" className="h-11 w-full rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))]" onClick={() => setApproving(null)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reject request dialog */}
      <Dialog open={!!rejecting} onOpenChange={(open) => { if (!open && !rejectingBusy) { setRejecting(null); setRejectionReason(""); } }}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[460px] rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))]">
          <DialogHeader className="text-left">
            <DialogTitle className="font-serif text-2xl text-[hsl(var(--upload-ink))]">Reject access request</DialogTitle>
            <DialogDescription>
              {rejecting ? `Send ${rejecting.name || rejecting.email} a clear reason so they can improve their next request.` : ""}
            </DialogDescription>
          </DialogHeader>
          {rejecting?.access_note && (
            <div className="rounded-lg bg-[hsl(var(--upload-field))] p-3 text-[13px] leading-relaxed text-[hsl(var(--upload-ink))]">
              <span className="font-semibold">Their note: </span>{rejecting.access_note}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="rejection-reason">Reason (optional)</Label>
            <Textarea
              id="rejection-reason"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value.slice(0, 500))}
              placeholder="Briefly explain why access was not approved."
              rows={4}
              className="resize-none rounded-lg"
            />
            <p className="text-right text-[11px] text-[hsl(var(--upload-muted))]">{rejectionReason.length}/500</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => { setRejecting(null); setRejectionReason(""); }} disabled={rejectingBusy}>Cancel</Button>
            <Button variant="destructive" onClick={reject} disabled={rejectingBusy}>
              {rejectingBusy ? "Rejecting…" : "Reject request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Profile detail dialog */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[480px] gap-0 overflow-visible rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] p-0 shadow-[0_24px_80px_-36px_hsl(var(--upload-ink)/0.78)] max-h-[calc(100vh-1rem)]">
          <DialogTitle className="sr-only">Administration profile details</DialogTitle>
          {detail && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
            >
              <div className="max-h-[calc(100vh-1rem)] overflow-y-auto rounded-lg bg-[hsl(var(--upload-panel))]">
              {/* Banner */}
              <div className="relative h-24 overflow-visible border-b border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] sm:h-32">
                {detailBanner && (
                  <div
                    className="absolute inset-0"
                    style={{ backgroundImage: `url(${detailBanner})`, backgroundSize: "cover", backgroundPosition: "center" }}
                  />
                )}
              </div>
              <div className="px-5 sm:px-8 pb-5 sm:pb-7 flex flex-col items-center text-center">
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.05, type: "spring", stiffness: 300, damping: 20 }}
                  className="relative z-10 -mt-12 rounded-full bg-[hsl(var(--upload-panel))] p-1.5 shadow-[0_12px_30px_-18px_hsl(var(--upload-ink)/0.55)] ring-1 ring-[hsl(var(--upload-border))] sm:-mt-14"
                >
                  <Avatar url={avatarMap[detail.user_id] ?? null} size={88} ring="" />
                </motion.div>

                <p className="mt-3 max-w-full break-words font-serif text-[22px] font-semibold leading-[1.08] text-[hsl(var(--upload-ink))] sm:text-[26px]">
                  {detail.name || "—"}
                </p>
                <p className="mt-1 flex max-w-full items-start justify-center gap-1 break-all text-[12px] leading-relaxed text-[hsl(var(--upload-muted))] sm:text-xs">
                  <Mail className="h-3 w-3 shrink-0" />
                  <span className="break-all max-w-[290px] sm:max-w-[340px]">{detail.email}</span>
                </p>

                {detail.tagline && (
                  <p className="mt-2 max-w-sm break-words text-[13px] italic text-[hsl(var(--upload-muted))]">"{detail.tagline}"</p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5 justify-center">
                  {detail.role === "super_admin" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--upload-soft-strong))] px-2.5 py-1 text-[11px] font-medium text-[hsl(var(--upload-accent))]">
                      <Crown className="h-3 w-3" /> Primary Administration
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--upload-soft))] px-2.5 py-1 text-[11px] font-medium text-[hsl(var(--upload-ink))]">
                      <ShieldCheck className="h-3 w-3" /> Administration
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--upload-field))] px-2.5 py-1 text-[11px] text-[hsl(var(--upload-muted))]">
                    <Clock className="h-3 w-3" />
                    {detail.last_login ? formatDistanceToNow(new Date(detail.last_login), { addSuffix: true }) : "Never signed in"}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5 w-full text-left">
                  <div className="min-w-0 rounded-lg bg-[hsl(var(--upload-field))] p-3.5">
                    <p className="text-[10px] uppercase tracking-wide text-[hsl(var(--upload-muted))]">Joined</p>
                    <p className="mt-1 font-medium text-[13px]">{format(new Date(detail.created_at), "d MMM yyyy")}</p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-[hsl(var(--upload-field))] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] uppercase tracking-wide text-[hsl(var(--upload-muted))]">User ID</p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={showUserId ? "Hide user ID" : "Show user ID"}
                          onClick={() => setShowUserId((v) => !v)}
                          className="rounded-md p-1 text-[hsl(var(--upload-muted))] transition hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))]"
                        >
                          {showUserId ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          aria-label="Copy user ID"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(detail.user_id);
                              setCopiedUserId(true);
                              setTimeout(() => setCopiedUserId(false), 1500);
                            } catch {}
                          }}
                          className="rounded-md p-1 text-[hsl(var(--upload-muted))] transition hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))]"
                        >
                          {copiedUserId ? <Check className="h-3.5 w-3.5 text-[hsl(var(--upload-accent))]" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 font-mono text-[11px] break-all leading-snug">
                      {showUserId ? detail.user_id : `${detail.user_id.slice(0, 8)}••••••••`}
                    </p>
                  </div>
                </div>

                {!readOnly && (
                  <div className="mt-5 grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 w-full">
                    {detail.role === "admin" && (
                      <Button variant="outline" size="sm" className="rounded-full h-10 text-xs" onClick={() => { changeRole(detail, "super_admin"); setDetail(null); }}>
                        <ArrowUp className="h-4 w-4 mr-1.5" /> Promote
                      </Button>
                    )}
                    {detail.role === "super_admin" && detail.user_id !== user?.id && (
                      <Button variant="outline" size="sm" className="rounded-full h-10 text-xs" onClick={() => { changeRole(detail, "admin"); setDetail(null); }}>
                        <ArrowDown className="h-4 w-4 mr-1.5" /> Demote
                      </Button>
                    )}
                    {detail.user_id !== user?.id && (
                      <Button
                        size="sm"
                        className="rounded-full h-10 text-xs bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                        onClick={() => { revoke(detail); setDetail(null); }}
                      >
                        <Trash2 className="h-4 w-4 mr-1.5" /> Remove
                      </Button>
                    )}
                  </div>
                )}
              </div>
              </div>
            </motion.div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

