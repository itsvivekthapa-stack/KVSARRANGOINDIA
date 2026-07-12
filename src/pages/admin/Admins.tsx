import { useEffect, useMemo, useRef, useState } from "react";
import {
  Trash2, ShieldCheck, UserPlus, Mail, MoreVertical,
  ArrowUp, ArrowDown, Search, Crown, Clock, CheckCircle2, XCircle, Bell, Sparkles,
  Eye, EyeOff, Copy, Check,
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

/* ─────────── Unified pastel palette — matches SaaS illustration (blue/green/amber/pink) ─────────── */
const PASTELS = [
  { bg: "bg-[#EAF1FF]", ink: "text-[#2b4a8a]", chip: "bg-[#c7d8ff]/70", dot: "bg-[#4c7cf0]" },
  { bg: "bg-[#E6F5EC]", ink: "text-[#1f6a3a]", chip: "bg-[#b7e3c7]/70", dot: "bg-[#2fa668]" },
  { bg: "bg-[#FFF3D6]", ink: "text-[#8a5a1c]", chip: "bg-[#ffe19a]/70", dot: "bg-[#e5a638]" },
  { bg: "bg-[#FFE1EC]", ink: "text-[#8a2a55]", chip: "bg-[#ffb8d0]/70", dot: "bg-[#e5588a]" },
];

export default function Admins() {
  useDocumentTitle("Manage Admins");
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
  const pendingRef = useRef<HTMLElement | null>(null);

  const [approving, setApproving] = useState<PendingRow | null>(null);
  const [approveRole, setApproveRole] = useState<"admin" | "super_admin">("admin");

  const load = async () => {
    const { data: roles } = await supabase.from("user_roles").select("user_id, role, created_at");
    if (!roles) { setRows([]); setPending([]); return; }
    const ids = [...new Set(roles.map((r) => r.user_id))];
    if (ids.length === 0) { setRows([]); setPending([]); return; }
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, name, email, last_login, avatar_url, banner_url, tagline")
      .in("id", ids);
    const profById = new Map((profs ?? []).map((p: any) => [p.id, p]));

    const dedup = new Map<string, AdminRow>();
    const pendingMap = new Map<string, PendingRow>();
    for (const r of roles as Array<{ user_id: string; role: string; created_at: string }>) {
      const p: any = profById.get(r.user_id);
      if (!p) continue;
      if (r.role === "pending_admin") {
        if (!dedup.has(r.user_id) && !pendingMap.has(r.user_id)) {
          pendingMap.set(r.user_id, {
            user_id: r.user_id,
            name: p?.name ?? "—",
            email: p?.email ?? "—",
            created_at: r.created_at,
            avatar_path: p?.avatar_url ?? null,
          });
        }
        continue;
      }
      pendingMap.delete(r.user_id);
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
      toast({ title: "Admin added", description: `${prof.name || email} is now ${role === "super_admin" ? "Super Admin" : "Admin"}.` });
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
      toast({ title: "Approved", description: `${approving.name || approving.email} is now ${approveRole === "super_admin" ? "Super Admin" : "Admin"}.` });
      setApproving(null); setApproveRole("admin"); load();
    } catch (err: any) { toast({ title: "Failed", description: err.message, variant: "destructive" }); }
  };

  const reject = async (row: PendingRow) => {
    const { error } = await (supabase.from("user_roles") as any)
      .delete().eq("user_id", row.user_id).eq("role", "pending_admin");
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Admin request rejected", row.email);
    toast({ title: "Rejected", description: row.email });
    load();
  };

  const changeRole = async (row: AdminRow, newRole: "admin" | "super_admin") => {
    if (row.user_id === user?.id && row.role === "super_admin" && newRole === "admin") {
      return toast({ title: "Action blocked", description: "You cannot demote yourself.", variant: "destructive" });
    }
    try {
      await setRoleAtomic(row.user_id, newRole);
      await logActivity("Role changed", `${row.email} → ${newRole}`);
      toast({ title: "Role updated", description: `${row.name || row.email} is now ${newRole === "super_admin" ? "Super Admin" : "Admin"}.` });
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

  if (!isSuperAdmin) {
    return (
      <AdminLayout>
        <div className="rounded-3xl bg-white p-10 text-center text-muted-foreground shadow-sm">
          Only super administrators can manage admin accounts.
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      {/* Soft blue ambient background — matches SaaS illustration */}
      <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 px-3 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-8 sm:pb-10 min-h-full bg-gradient-to-b from-[#eaf0fb] via-[#f2f5fc] to-[#f7f9fd]">
        {/* Decorative dots */}
        <div className="pointer-events-none absolute top-6 left-1/3 h-2 w-2 rounded-full bg-[#a8c0ef]" />
        <div className="pointer-events-none absolute top-24 right-16 h-1.5 w-1.5 rounded-full bg-[#c9dcfb]" />

        {/* Big white container card */}
        <div className="relative rounded-[20px] sm:rounded-[28px] bg-white/95 shadow-[0_20px_60px_-30px_rgba(60,90,170,0.28)] ring-1 ring-black/5 overflow-hidden">
          {/* Top bar */}
          <div className="px-3 sm:px-8 pt-4 sm:pt-6 pb-4 sm:pb-5 flex items-center gap-2 sm:gap-4">
            <div className="flex-1 min-w-0 relative">
              <Search className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search administrators…"
                className="w-full h-10 sm:h-11 rounded-full bg-neutral-100/80 border-0 pl-10 sm:pl-11 pr-3 sm:pr-4 text-sm placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#b8ccf5] transition"
              />
            </div>
            <button
              type="button"
              onClick={openNotifications}
              className="relative h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-full bg-neutral-100/80 flex items-center justify-center text-neutral-700 hover:bg-neutral-200 transition"
              aria-label={pending.length > 0 ? `Open ${pending.length} pending admin request${pending.length === 1 ? "" : "s"}` : "No pending admin requests"}
            >
              <Bell className="h-4 w-4" />
              {pending.length > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ff4d6d] opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#ff4d6d] ring-2 ring-white" />
                </span>
              )}
            </button>
            <div className="hidden sm:block">
              <Avatar url={avatarMap[user?.id ?? ""] ?? null} size={44} ring="ring-2 ring-white shadow" />
            </div>
          </div>

          {/* Hero banner — SaaS illustration + minimal heading */}
          <div className="px-3 sm:px-8">
            <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[linear-gradient(120deg,#eef3ff_0%,#f4f7fd_55%,#eaf6ef_100%)] ring-1 ring-black/[0.04] shadow-[0_12px_36px_-24px_rgba(60,90,170,0.25)]">
              <div aria-hidden className="pointer-events-none absolute -top-20 -left-10 h-64 w-64 rounded-full bg-[#cfdcfa]/50 blur-3xl" />
              <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-[#cdeadd]/50 blur-3xl" />

              <div className="relative grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] items-center gap-4 sm:gap-6 p-5 sm:p-8">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 ring-1 ring-black/5 px-3 py-1 text-[11px] font-medium text-neutral-600 backdrop-blur">
                    <Sparkles className="h-3 w-3 text-[#4c7cf0]" /> Admin console
                  </span>
                  <h1 className="mt-3 font-sans text-[28px] leading-[1.05] sm:text-[46px] sm:leading-[1.02] font-extrabold tracking-[-0.02em] text-neutral-900">
                    Administrators.
                  </h1>
                  <button
                    type="button"
                    onClick={() => setAddOpen(true)}
                    className="mt-5 sm:mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-neutral-900 text-white h-11 sm:h-12 px-5 sm:px-6 text-sm font-medium shadow-[0_10px_24px_-14px_rgba(0,0,0,0.55)] hover:bg-neutral-800 transition-colors"
                  >
                    <UserPlus className="h-4 w-4" />
                    Add administrator
                  </button>
                </div>
                <div className="relative flex items-center justify-center lg:justify-end">
                  <img
                    src={adminsHero.url}
                    alt=""
                    className="block w-full max-w-[280px] sm:max-w-[360px] md:max-w-[420px] h-auto select-none drop-shadow-[0_20px_28px_rgba(60,90,170,0.18)]"
                    draggable={false}
                    loading="eager"
                    decoding="async"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Snapshot stats — unified soft-neutral cards, colored accent dots */}
          <div className="px-3 sm:px-8 mt-4 sm:mt-6">
            <div className="rounded-2xl sm:rounded-3xl bg-white ring-1 ring-black/5 p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <p className="font-serif text-base sm:text-lg font-semibold">
                  {format(new Date(), "MMMM yyyy")}
                </p>
                <span className="text-[11px] sm:text-xs text-neutral-500">{format(new Date(), "EEEE")}</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <MiniStat label="Total" value={rows.length} pastel={0} />
                <MiniStat label="Super" value={superCount} pastel={1} />
                <MiniStat label="Admins" value={adminCount} pastel={2} />
                <MiniStat label="Pending" value={pending.length} pastel={3} />
              </div>
            </div>
          </div>



          {/* Pending requests */}
          {pending.length > 0 && (
            <section ref={pendingRef} className="scroll-mt-24 px-3 sm:px-8 mt-5 sm:mt-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-neutral-900">
                  Pending requests
                </h2>
                <span className="text-[11px] sm:text-xs text-neutral-500">{pending.length} waiting</span>
              </div>
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {pending.map((p, i) => {
                  const pal = PASTELS[i % PASTELS.length];
                  return (
                    <div key={p.user_id} className={`relative rounded-2xl sm:rounded-3xl ${pal.bg} p-3.5 sm:p-5 overflow-hidden`}>
                      <div className="flex items-start gap-3">
                        <Avatar url={avatarMap[p.user_id] ?? null} size={44} ring="ring-2 ring-white" />
                        <div className="min-w-0 flex-1">
                          <p className={`font-serif text-base sm:text-lg font-semibold leading-tight break-words line-clamp-2 ${pal.ink}`}>
                            {p.name || "—"}
                          </p>
                          <p className="text-[11px] sm:text-xs text-neutral-700/80 truncate mt-0.5 flex items-center gap-1">
                            <Mail className="h-3 w-3 shrink-0" /> <span className="truncate">{p.email}</span>
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-neutral-700/70 mt-1">
                            Requested {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => { setApproveRole("admin"); setApproving(p); }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-neutral-900 text-white text-xs font-medium px-3.5 py-1.5 hover:bg-neutral-800 transition"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reject(p)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/70 text-neutral-800 text-xs font-medium px-3 py-1.5 hover:bg-white transition"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Administrators list */}
          <section className="px-3 sm:px-8 mt-5 sm:mt-6 pb-6 sm:pb-8">
            <div className="flex items-center justify-between mb-3 gap-2">
              <h2 className="font-serif text-lg sm:text-xl font-semibold text-neutral-900">
                Administrators
              </h2>
              <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as any)}>
                <SelectTrigger className="h-9 w-32 sm:w-36 rounded-full bg-neutral-100/80 border-0 text-xs sm:text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="super_admin">Super Admin</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-3xl bg-neutral-50 p-10 text-center text-sm text-neutral-500">
                {rows.length === 0 ? "No administrators yet." : "No one matches your filters."}
              </div>
            ) : (
              <motion.ul layout className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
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
                        className="group relative w-full text-left rounded-xl bg-white border border-[#e5e1d8] hover:border-[#d1cdc9] shadow-[0_2px_4px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_16px_-4px_rgba(28,25,23,0.06)] transition-all duration-300 p-4 sm:p-5 flex items-start gap-3 sm:gap-4 overflow-hidden"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.995 }}
                      >
                        <Avatar url={avatarMap[r.user_id] ?? null} size={56} ring="ring-1 ring-[#e5e1d8]" />
                        <div className="min-w-0 flex-1 pr-7">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="font-serif text-[15px] sm:text-[17px] font-semibold text-[#1c1917] leading-tight break-words line-clamp-2">
                              {r.name || "—"}
                            </h3>
                            {isSelf && (
                              <span className="text-[10px] uppercase tracking-wide rounded-md bg-[#f5f2ed] text-[#78716c] px-1.5 py-0.5 shrink-0 border border-[#e5e1d8]">You</span>
                            )}
                          </div>
                          <p className="font-sans text-[12px] sm:text-[13px] text-[#78716c] truncate mt-0.5">{r.email}</p>
                          <div className="mt-3 flex items-center gap-x-3 gap-y-1.5 flex-wrap">
                            {r.role === "super_admin" ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#e5e1d8] bg-[#fbfaf7] text-[#57534e] text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
                                <Crown className="h-3 w-3" /> Super Admin
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#e5e1d8] bg-[#fbfaf7] text-[#57534e] text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
                                <ShieldCheck className="h-3 w-3" /> Admin
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#a8a29e]">
                              <Clock className="h-3 w-3" />
                              {r.last_login
                                ? formatDistanceToNow(new Date(r.last_login), { addSuffix: true })
                                : "Never logged in"}
                            </span>
                          </div>
                        </div>
                        <div onClick={(e) => e.stopPropagation()} className="absolute top-3 right-2 sm:top-4 sm:right-3">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="h-8 w-8 rounded-md flex items-center justify-center text-[#a39e8e] hover:text-[#1c1917] hover:bg-[#f5f2ed] transition"
                                aria-label="Actions"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              {r.role === "admin" && (
                                <DropdownMenuItem onClick={() => changeRole(r, "super_admin")}>
                                  <ArrowUp className="h-4 w-4 mr-2" /> Promote to Super Admin
                                </DropdownMenuItem>
                              )}
                              {r.role === "super_admin" && (
                                <DropdownMenuItem onClick={() => changeRole(r, "admin")} disabled={isSelf}>
                                  <ArrowDown className="h-4 w-4 mr-2" /> Demote to Admin
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => revoke(r)}
                                disabled={isSelf}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="h-4 w-4 mr-2" /> Remove access
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </motion.div>
                    </motion.li>
                  );
                })}
              </motion.ul>
            )}
          </section>
        </div>
      </div>

      {/* Add administrator dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-lg rounded-[24px] sm:rounded-[30px] p-0 overflow-hidden border-0 bg-white shadow-[0_24px_70px_-34px_rgba(25,20,60,0.65)]">
          <div className="relative bg-[linear-gradient(180deg,#f7f2ea_0%,#efe8dc_100%)] px-5 sm:px-7 pt-7 pb-6 overflow-hidden border-b border-[#e8e0d1]">
            <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#c9a84c]/40 to-transparent" />
            <div className="relative flex items-start gap-3 pr-7">
              <div className="h-11 w-11 rounded-2xl bg-white/90 shadow-sm flex items-center justify-center shrink-0">
                <UserPlus className="h-5 w-5 text-neutral-900" />
              </div>
              <DialogHeader className="text-left space-y-1">
                <DialogTitle className="font-serif text-[24px] sm:text-[28px] leading-tight text-neutral-950">Add administrator</DialogTitle>
                <DialogDescription className="text-[13px] sm:text-sm text-neutral-700">
                  Grant access to a registered staff account.
                </DialogDescription>
              </DialogHeader>
            </div>
          </div>
          <form onSubmit={grant} className="space-y-5 px-5 sm:px-7 py-5 sm:py-6">
            <div className="space-y-2">
              <Label htmlFor="add-email" className="text-xs uppercase tracking-wide text-neutral-500">Email address</Label>
              <Input
                id="add-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@kvs.gov.in"
                required
                className="h-12 rounded-2xl border-neutral-200 bg-neutral-50 px-4 focus-visible:ring-[#c9b8ff]"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-neutral-500">Access level</Label>
              <RadioGroup value={role} onValueChange={(v) => setRole(v as any)} className="grid grid-cols-1 gap-2.5">
                <label className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-all ${role === "admin" ? "border-[#a0e0b8] bg-[#f1fbf5] shadow-sm" : "border-neutral-200 hover:bg-neutral-50"}`}>
                  <RadioGroupItem value="admin" className="mt-0.5" />
                  <div>
                    <p className="font-medium text-sm flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" /> Admin
                    </p>
                    <p className="text-xs text-neutral-500">Manage and publish arrangements.</p>
                  </div>
                </label>
                <label className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-all ${role === "super_admin" ? "border-[#c9b8ff] bg-[#f4f0ff] shadow-sm" : "border-neutral-200 hover:bg-neutral-50"}`}>
                  <RadioGroupItem value="super_admin" className="mt-0.5" />
                  <div>
                    <p className="font-medium text-sm flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5" /> Super Admin
                    </p>
                    <p className="text-xs text-neutral-500">Full access including admin management.</p>
                  </div>
                </label>
              </RadioGroup>
            </div>
            <DialogFooter className="gap-2 sm:gap-2 sm:space-x-0">
              <Button type="button" variant="outline" className="rounded-full h-11 bg-[#fbfaf6]" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-full h-11 gap-2 bg-neutral-900 hover:bg-neutral-800" disabled={busy}>
                <UserPlus className="h-4 w-4" /> Grant access
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve dialog */}
      <Dialog open={!!approving} onOpenChange={(o) => !o && setApproving(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[490px] rounded-[28px] sm:rounded-[32px] p-0 overflow-hidden border-0 bg-[#fffdf8] shadow-[0_24px_80px_-36px_rgba(20,18,35,0.75)] gap-0">
          <div className="relative bg-[linear-gradient(180deg,#f7f2ea_0%,#efe8dc_100%)] px-5 sm:px-8 pt-8 pb-16 overflow-visible border-b border-[#e8e0d1]">
            <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#c9a84c]/40 to-transparent" />
            <DialogHeader className="relative text-center space-y-1 pr-6">
              <DialogTitle className="font-serif text-[24px] sm:text-[28px] leading-tight text-neutral-950">Assign role</DialogTitle>
              <DialogDescription className="text-[13px] text-neutral-700">
                {approving ? `Choose access for ${approving.name || approving.email}.` : ""}
              </DialogDescription>
            </DialogHeader>
            {approving && (
              <div className="absolute left-1/2 bottom-0 translate-y-1/2 -translate-x-1/2 rounded-full bg-[#fffdf8] p-1.5 shadow-md ring-1 ring-black/5">
                <Avatar url={avatarMap[approving.user_id] ?? null} size={66} ring="" />
              </div>
            )}
          </div>
          <div className="px-5 sm:px-7 pt-12 pb-5 sm:pb-6">
            <RadioGroup value={approveRole} onValueChange={(v) => setApproveRole(v as any)} className="space-y-3">
              <label className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all ${approveRole === "admin" ? "border-[#d2c1ff] bg-[#f4f0ff] shadow-sm" : "border-neutral-200 bg-white hover:bg-neutral-50"}`}>
                <RadioGroupItem value="admin" className="mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Admin</p>
                  <p className="text-xs text-neutral-500 leading-relaxed">Can manage and publish arrangements.</p>
                </div>
              </label>
              <label className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all ${approveRole === "super_admin" ? "border-[#d2c1ff] bg-[#f4f0ff] shadow-sm" : "border-neutral-200 bg-white hover:bg-neutral-50"}`}>
                <RadioGroupItem value="super_admin" className="mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm flex items-center gap-1.5"><Crown className="h-3.5 w-3.5" /> Super Admin</p>
                  <p className="text-xs text-neutral-500 leading-relaxed">Full access including admin management.</p>
                </div>
              </label>
            </RadioGroup>
            <div className="mt-5 space-y-2">
              <Button className="w-full rounded-full h-11 bg-neutral-900 hover:bg-neutral-800" onClick={confirmApprove}>
                Approve as {approveRole === "super_admin" ? "Super Admin" : "Admin"}
              </Button>
              <Button variant="outline" className="w-full rounded-full h-11 bg-[#fffdf8]" onClick={() => setApproving(null)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Profile detail dialog */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[480px] rounded-[28px] sm:rounded-[34px] p-0 overflow-visible max-h-[calc(100vh-1rem)] gap-0 border-0 bg-white shadow-[0_24px_80px_-36px_rgba(20,18,35,0.78)]">
          <DialogTitle className="sr-only">Administrator profile details</DialogTitle>
          {detail && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
            >
              <div className="max-h-[calc(100vh-1rem)] overflow-y-auto rounded-[28px] sm:rounded-[34px] bg-white">
              {/* Banner */}
              <div className="relative h-24 sm:h-32 overflow-visible bg-[linear-gradient(180deg,#f7f2ea_0%,#efe8dc_100%)] border-b border-[#e8e0d1]">
                <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#c9a84c]/40 to-transparent" />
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
                  className="relative z-10 -mt-12 sm:-mt-14 rounded-full bg-white p-1.5 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.55)] ring-1 ring-black/5"
                >
                  <Avatar url={avatarMap[detail.user_id] ?? null} size={88} ring="" />
                </motion.div>

                <p className="mt-3 font-serif text-[22px] sm:text-[26px] font-semibold leading-[1.08] break-words max-w-full text-neutral-950">
                  {detail.name || "—"}
                </p>
                <p className="mt-1 text-[12px] sm:text-xs text-neutral-500 break-all flex items-start gap-1 justify-center max-w-full leading-relaxed">
                  <Mail className="h-3 w-3 shrink-0" />
                  <span className="break-all max-w-[290px] sm:max-w-[340px]">{detail.email}</span>
                </p>

                {detail.tagline && (
                  <p className="mt-2 text-[13px] text-neutral-600 italic break-words max-w-sm">"{detail.tagline}"</p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5 justify-center">
                  {detail.role === "super_admin" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e8deff] text-[#4b3ea8] text-[11px] font-medium px-2.5 py-1">
                      <Crown className="h-3 w-3" /> Super Admin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#cff0dc] text-[#1f6a3a] text-[11px] font-medium px-2.5 py-1">
                      <ShieldCheck className="h-3 w-3" /> Admin
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 text-neutral-600 text-[11px] px-2.5 py-1">
                    <Clock className="h-3 w-3" />
                    {detail.last_login ? formatDistanceToNow(new Date(detail.last_login), { addSuffix: true }) : "Never signed in"}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5 w-full text-left">
                  <div className="rounded-2xl bg-neutral-50 p-3.5 min-w-0">
                    <p className="text-[10px] uppercase tracking-wide text-neutral-500">Joined</p>
                    <p className="mt-1 font-medium text-[13px]">{format(new Date(detail.created_at), "d MMM yyyy")}</p>
                  </div>
                  <div className="rounded-2xl bg-neutral-50 p-3.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] uppercase tracking-wide text-neutral-500">User ID</p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={showUserId ? "Hide user ID" : "Show user ID"}
                          onClick={() => setShowUserId((v) => !v)}
                          className="p-1 rounded-md text-neutral-500 hover:text-neutral-800 hover:bg-neutral-200/70 transition"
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
                          className="p-1 rounded-md text-neutral-500 hover:text-neutral-800 hover:bg-neutral-200/70 transition"
                        >
                          {copiedUserId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 font-mono text-[11px] break-all leading-snug">
                      {showUserId ? detail.user_id : `${detail.user_id.slice(0, 8)}••••••••`}
                    </p>
                  </div>
                </div>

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
              </div>
              </div>
            </motion.div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function MiniStat({ label, value, pastel }: { label: string; value: number; pastel: number }) {
  const pal = PASTELS[pastel % PASTELS.length];
  return (
    <div className={`rounded-2xl ${pal.bg} px-3 py-3`}>
      <p className={`text-[10px] uppercase tracking-wide ${pal.ink} opacity-80`}>{label}</p>
      <p className={`font-serif text-2xl font-semibold leading-none mt-1 ${pal.ink}`}>{value}</p>
    </div>
  );
}
