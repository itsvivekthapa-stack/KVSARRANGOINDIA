import { useEffect, useMemo, useRef, useState } from "react";
import {
  Trash2, ShieldCheck, UserPlus, Mail, MoreVertical,
  ArrowUp, ArrowDown, Search, Users, Crown, Clock, CheckCircle2, XCircle, Bell, Sparkles,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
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

/** WhatsApp / Instagram style default user glyph. */
function DefaultAvatar({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" fill="#e5e7eb" />
      <circle cx="32" cy="25" r="11" fill="#9ca3af" />
      <path d="M12 58c2-11 11-17 20-17s18 6 20 17v2H12v-2z" fill="#9ca3af" />
    </svg>
  );
}

function Avatar({
  url, size = 44, ring = "ring-2 ring-white",
}: { url: string | null; size?: number; ring?: string }) {
  return (
    <div
      className={`shrink-0 rounded-full overflow-hidden bg-neutral-100 shadow-sm ${ring}`}
      style={{ width: size, height: size }}
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <DefaultAvatar className="h-full w-full" />
      )}
    </div>
  );
}

/* ─────────── Pastel palette for stat pills, cycled deterministically ─────────── */
const PASTELS = [
  { bg: "bg-[#E8DEFF]", ink: "text-[#4b3ea8]", chip: "bg-[#c9b8ff]/60" },
  { bg: "bg-[#FFD9B8]", ink: "text-[#8a4a1c]", chip: "bg-[#ffb782]/60" },
  { bg: "bg-[#FFC9DE]", ink: "text-[#8a2a55]", chip: "bg-[#ff9dbf]/60" },
  { bg: "bg-[#CFF0DC]", ink: "text-[#1f6a3a]", chip: "bg-[#a0e0b8]/60" },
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
      {/* Soft purple ambient background */}
      <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 px-3 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-8 sm:pb-10 min-h-full bg-gradient-to-b from-[#efeaff] via-[#f4f0ff] to-[#f8f5ff]">
        {/* Decorative dots */}
        <div className="pointer-events-none absolute top-6 left-1/3 h-2 w-2 rounded-full bg-[#b8a4ff]" />
        <div className="pointer-events-none absolute top-24 right-16 h-1.5 w-1.5 rounded-full bg-[#d9c9ff]" />

        {/* Big white container card */}
        <div className="relative rounded-[20px] sm:rounded-[28px] bg-white/95 shadow-[0_20px_60px_-30px_rgba(80,60,180,0.35)] ring-1 ring-black/5 overflow-hidden">
          {/* Top bar */}
          <div className="px-3 sm:px-8 pt-4 sm:pt-6 pb-4 sm:pb-5 flex items-center gap-2 sm:gap-4">
            <div className="flex-1 min-w-0 relative">
              <Search className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search administrators…"
                className="w-full h-10 sm:h-11 rounded-full bg-neutral-100/80 border-0 pl-10 sm:pl-11 pr-3 sm:pr-4 text-sm placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#c9b8ff] transition"
              />
            </div>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="hidden md:inline-flex items-center gap-2 h-11 px-5 rounded-full bg-neutral-900 text-white text-sm font-medium hover:bg-neutral-800 transition shadow-sm shrink-0"
            >
              <UserPlus className="h-4 w-4" /> Add admin
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="md:hidden h-10 w-10 shrink-0 rounded-full bg-neutral-900 text-white flex items-center justify-center hover:bg-neutral-800 transition"
              aria-label="Add admin"
            >
              <UserPlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="relative h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-full bg-neutral-100/80 flex items-center justify-center text-neutral-700 hover:bg-neutral-200 transition"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {pending.length > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#ff4d6d] ring-2 ring-white" />
              )}
            </button>
            <div className="hidden sm:block">
              <Avatar url={avatarMap[user?.id ?? ""] ?? null} size={44} ring="ring-2 ring-white shadow" />
            </div>
          </div>

          {/* Hero row: heading + pending strip */}
          <div className="px-3 sm:px-8 grid lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Hero title card */}
            <div className="lg:col-span-2 relative rounded-2xl sm:rounded-3xl bg-[#e8deff] p-5 sm:p-8 overflow-hidden">
              <div className="relative z-10 max-w-md pr-16 sm:pr-0">
                <p className="text-[10px] sm:text-xs font-medium text-[#6b5cb2] tracking-wide uppercase mb-1.5 sm:mb-2">Access control</p>
                <h1 className="font-serif text-[26px] leading-[1.15] sm:text-4xl sm:leading-tight text-neutral-900">
                  Manage your team of administrators
                </h1>
                <p className="mt-2.5 sm:mt-3 text-[13px] sm:text-sm text-neutral-700/80">
                  Approve requests, promote leaders, and keep the arrangement system in trusted hands.
                </p>
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="mt-4 sm:mt-5 inline-flex items-center gap-2 rounded-full bg-neutral-900 text-white px-4 sm:px-5 py-2 sm:py-2.5 text-[13px] sm:text-sm font-medium hover:bg-neutral-800 transition"
                >
                  <UserPlus className="h-4 w-4" /> Add administrator
                </button>
              </div>
              <div className="absolute -right-10 -top-10 h-32 w-32 sm:h-48 sm:w-48 rounded-full bg-white/40" />
              <div className="absolute right-6 top-10 h-14 w-14 sm:right-10 sm:top-16 sm:h-20 sm:w-20 rounded-full bg-[#c9b8ff]/70" />
              <div className="absolute -right-4 bottom-4 h-12 w-12 sm:-right-6 sm:bottom-6 sm:h-16 sm:w-16 rounded-full bg-[#ffd9b8]/70" />
              <Sparkles className="absolute right-10 bottom-8 sm:right-16 sm:bottom-10 h-4 w-4 sm:h-5 sm:w-5 text-white/80" />
            </div>

            {/* Right small calendar-like snapshot */}
            <div className="rounded-2xl sm:rounded-3xl bg-white ring-1 ring-black/5 p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2.5 sm:mb-3">
                <p className="font-serif text-base sm:text-lg font-semibold">
                  {format(new Date(), "MMMM yyyy")}
                </p>
                <span className="text-[11px] sm:text-xs text-neutral-500">{format(new Date(), "EEEE")}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                <MiniStat label="Total" value={rows.length} pastel={0} />
                <MiniStat label="Super" value={superCount} pastel={1} />
                <MiniStat label="Admins" value={adminCount} pastel={2} />
                <MiniStat label="Pending" value={pending.length} pastel={3} />
              </div>
            </div>
          </div>

          {/* Pending requests */}
          {pending.length > 0 && (
            <section className="px-3 sm:px-8 mt-5 sm:mt-6">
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
              <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {filtered.map((r) => {
                  const isSelf = r.user_id === user?.id;
                  return (
                    <li key={r.user_id}>
                      <button
                        type="button"
                        onClick={() => setDetail(r)}
                        className="group w-full text-left rounded-2xl sm:rounded-3xl bg-white ring-1 ring-black/5 hover:ring-[#c9b8ff] hover:shadow-lg transition p-3.5 sm:p-5 flex items-start gap-3 sm:gap-4"
                      >
                        <Avatar url={avatarMap[r.user_id] ?? null} size={48} ring="ring-2 ring-white" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-serif text-[15px] sm:text-base font-semibold text-neutral-900 leading-tight break-words line-clamp-2">
                              {r.name || "—"}
                            </p>
                            {isSelf && (
                              <span className="text-[10px] uppercase tracking-wide rounded-full bg-neutral-100 text-neutral-600 px-1.5 py-0.5 shrink-0">You</span>
                            )}
                          </div>
                          <p className="text-[11px] sm:text-xs text-neutral-500 truncate mt-1">{r.email}</p>
                          <div className="mt-2 flex items-center gap-2 flex-wrap">
                            {r.role === "super_admin" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#e8deff] text-[#4b3ea8] text-[11px] font-medium px-2.5 py-1">
                                <Crown className="h-3 w-3" /> Super Admin
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#cff0dc] text-[#1f6a3a] text-[11px] font-medium px-2.5 py-1">
                                <ShieldCheck className="h-3 w-3" /> Admin
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500">
                              <Clock className="h-3 w-3" />
                              {r.last_login
                                ? formatDistanceToNow(new Date(r.last_login), { addSuffix: true })
                                : "Never"}
                            </span>
                          </div>
                        </div>
                        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100 transition"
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
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Add administrator dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Add administrator</DialogTitle>
            <DialogDescription>
              The person must have signed in at least once before you can grant access.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={grant} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="add-email">Email address</Label>
              <Input
                id="add-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@kvs.gov.in"
                required
                className="h-11 rounded-full"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <RadioGroup value={role} onValueChange={(v) => setRole(v as any)} className="grid grid-cols-1 gap-2">
                <label className={`flex items-start gap-3 rounded-2xl border p-3 cursor-pointer transition-colors ${role === "admin" ? "border-[#c9b8ff] bg-[#f4f0ff]" : "border-neutral-200 hover:bg-neutral-50"}`}>
                  <RadioGroupItem value="admin" className="mt-0.5" />
                  <div>
                    <p className="font-medium text-sm flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" /> Admin
                    </p>
                    <p className="text-xs text-neutral-500">Manage and publish arrangements.</p>
                  </div>
                </label>
                <label className={`flex items-start gap-3 rounded-2xl border p-3 cursor-pointer transition-colors ${role === "super_admin" ? "border-[#c9b8ff] bg-[#f4f0ff]" : "border-neutral-200 hover:bg-neutral-50"}`}>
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
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-full" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-full gap-2 bg-neutral-900 hover:bg-neutral-800" disabled={busy}>
                <UserPlus className="h-4 w-4" /> Grant access
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve dialog */}
      <Dialog open={!!approving} onOpenChange={(o) => !o && setApproving(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Assign role</DialogTitle>
            <DialogDescription>
              {approving ? `Choose the role for ${approving.name || approving.email}.` : ""}
            </DialogDescription>
          </DialogHeader>
          <RadioGroup value={approveRole} onValueChange={(v) => setApproveRole(v as any)} className="space-y-2 py-2">
            <label className={`flex items-start gap-3 rounded-2xl border p-3 cursor-pointer transition-colors ${approveRole === "admin" ? "border-[#c9b8ff] bg-[#f4f0ff]" : "border-neutral-200 hover:bg-neutral-50"}`}>
              <RadioGroupItem value="admin" className="mt-0.5" />
              <div>
                <p className="font-medium text-sm flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Admin</p>
                <p className="text-xs text-neutral-500">Can manage and publish arrangements.</p>
              </div>
            </label>
            <label className={`flex items-start gap-3 rounded-2xl border p-3 cursor-pointer transition-colors ${approveRole === "super_admin" ? "border-[#c9b8ff] bg-[#f4f0ff]" : "border-neutral-200 hover:bg-neutral-50"}`}>
              <RadioGroupItem value="super_admin" className="mt-0.5" />
              <div>
                <p className="font-medium text-sm flex items-center gap-1.5"><Crown className="h-3.5 w-3.5" /> Super Admin</p>
                <p className="text-xs text-neutral-500">Full access.</p>
              </div>
            </label>
          </RadioGroup>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setApproving(null)}>Cancel</Button>
            <Button className="rounded-full bg-neutral-900 hover:bg-neutral-800" onClick={confirmApprove}>
              Approve as {approveRole === "super_admin" ? "Super Admin" : "Admin"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Profile detail dialog */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-lg rounded-[22px] sm:rounded-3xl p-0 overflow-hidden max-h-[92vh] overflow-y-auto">
          {detail && (
            <>
              {/* Banner */}
              <div
                className="relative h-24 sm:h-32 bg-gradient-to-br from-[#e8deff] via-[#ffd9b8] to-[#ffc9de]"
                style={detailBanner ? { backgroundImage: `url(${detailBanner})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
              />
              <div className="px-4 sm:px-6 pt-3 pb-5 sm:pb-6">
                <div className="-mt-10 sm:-mt-12 flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="rounded-full bg-white p-1 shadow shrink-0 self-start">
                    <Avatar url={avatarMap[detail.user_id] ?? null} size={72} ring="" />
                  </div>
                  <div className="sm:pb-1 min-w-0 flex-1">
                    <p className="font-serif text-lg sm:text-xl font-semibold leading-tight break-words">{detail.name || "—"}</p>
                    <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5 break-all flex items-start gap-1">
                      <Mail className="h-3 w-3 mt-0.5 shrink-0" />
                      <span className="min-w-0">{detail.email}</span>
                    </p>
                  </div>
                </div>

                {detail.tagline && (
                  <p className="mt-3 sm:mt-4 text-[13px] sm:text-sm text-neutral-700 italic break-words">"{detail.tagline}"</p>
                )}

                <div className="mt-3 sm:mt-4 flex flex-wrap gap-2">
                  {detail.role === "super_admin" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e8deff] text-[#4b3ea8] text-[11px] sm:text-xs font-medium px-2.5 sm:px-3 py-1 sm:py-1.5">
                      <Crown className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> Super Admin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#cff0dc] text-[#1f6a3a] text-[11px] sm:text-xs font-medium px-2.5 sm:px-3 py-1 sm:py-1.5">
                      <ShieldCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> Admin
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 text-neutral-600 text-[11px] sm:text-xs px-2.5 sm:px-3 py-1 sm:py-1.5">
                    <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    {detail.last_login ? `Active ${formatDistanceToNow(new Date(detail.last_login), { addSuffix: true })}` : "Never signed in"}
                  </span>
                </div>

                <div className="mt-4 sm:mt-5 grid grid-cols-2 gap-2.5 sm:gap-3 text-sm">
                  <div className="rounded-xl sm:rounded-2xl bg-neutral-50 p-2.5 sm:p-3 min-w-0">
                    <p className="text-[10px] sm:text-[11px] uppercase tracking-wide text-neutral-500">Joined</p>
                    <p className="mt-1 font-medium text-[13px] sm:text-sm">{format(new Date(detail.created_at), "d MMM yyyy")}</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-neutral-50 p-2.5 sm:p-3 min-w-0">
                    <p className="text-[10px] sm:text-[11px] uppercase tracking-wide text-neutral-500">User ID</p>
                    <p className="mt-1 font-mono text-[11px] sm:text-xs truncate">{detail.user_id.slice(0, 8)}…</p>
                  </div>
                </div>

                <div className="mt-5 sm:mt-6 flex flex-wrap items-center justify-end gap-2">
                  {detail.role === "admin" && (
                    <Button variant="outline" size="sm" className="rounded-full h-9 text-xs sm:text-sm" onClick={() => { changeRole(detail, "super_admin"); setDetail(null); }}>
                      <ArrowUp className="h-4 w-4 mr-1.5" /> Promote
                    </Button>
                  )}
                  {detail.role === "super_admin" && detail.user_id !== user?.id && (
                    <Button variant="outline" size="sm" className="rounded-full h-9 text-xs sm:text-sm" onClick={() => { changeRole(detail, "admin"); setDetail(null); }}>
                      <ArrowDown className="h-4 w-4 mr-1.5" /> Demote
                    </Button>
                  )}
                  {detail.user_id !== user?.id && (
                    <Button
                      size="sm"
                      className="rounded-full h-9 text-xs sm:text-sm bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                      onClick={() => { revoke(detail); setDetail(null); }}
                    >
                      <Trash2 className="h-4 w-4 mr-1.5" /> Remove
                    </Button>
                  )}
                </div>
              </div>
            </>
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
