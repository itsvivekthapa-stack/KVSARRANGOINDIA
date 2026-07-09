import { useEffect, useMemo, useState } from "react";
import {
  Trash2, ShieldCheck, UserPlus, Mail, ShieldQuestion, MoreVertical,
  ArrowUp, ArrowDown, Search, Users, Crown, Clock, CheckCircle2, XCircle,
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
}

interface PendingRow {
  user_id: string;
  name: string;
  email: string;
  created_at: string;
}

const schema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
});

// Deterministic gradient from a string (email/name) for avatars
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

export default function Admins() {
  useDocumentTitle("Manage Admins");
  const { isSuperAdmin, user } = useAuth();
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "super_admin">("admin");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "super_admin">("all");

  const [approving, setApproving] = useState<PendingRow | null>(null);
  const [approveRole, setApproveRole] = useState<"admin" | "super_admin">("admin");

  const load = async () => {
    const { data: roles } = await supabase.from("user_roles").select("user_id, role, created_at");
    if (!roles) { setRows([]); setPending([]); return; }
    const ids = [...new Set(roles.map((r) => r.user_id))];
    if (ids.length === 0) { setRows([]); setPending([]); return; }
    const { data: profs } = await supabase.from("profiles").select("id, name, email, last_login").in("id", ids);
    const profById = new Map((profs ?? []).map((p) => [p.id, p]));

    const dedup = new Map<string, AdminRow>();
    const pendingMap = new Map<string, PendingRow>();
    for (const r of roles as Array<{ user_id: string; role: string; created_at: string }>) {
      const p = profById.get(r.user_id);
      if (!p) continue;
      if (r.role === "pending_admin") {
        if (!dedup.has(r.user_id) && !pendingMap.has(r.user_id)) {
          pendingMap.set(r.user_id, {
            user_id: r.user_id,
            name: p?.name ?? "—",
            email: p?.email ?? "—",
            created_at: r.created_at,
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
      });
    }
    setRows([...dedup.values()].sort((a, b) => a.name.localeCompare(b.name)));
    setPending([...pendingMap.values()].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)));
  };
  useEffect(() => { load(); }, []);

  const setRoleAtomic = async (userId: string, newRole: "admin" | "super_admin") => {
    const { error } = await (supabase as any).rpc("set_user_role", {
      _target: userId, _new_role: newRole,
    });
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
        toast({
          title: "User not found",
          description: "This email has not registered yet. Ask them to request access first.",
          variant: "destructive",
        });
        return;
      }
      await setRoleAtomic(prof.id, role);
      await logActivity("Admin role granted", `${role} → ${email}`);
      toast({ title: "Admin added", description: `${prof.name || email} is now ${role === "super_admin" ? "Super Admin" : "Admin"}.` });
      setEmail("");
      load();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const confirmApprove = async () => {
    if (!approving) return;
    try {
      await setRoleAtomic(approving.user_id, approveRole);
      await logActivity("Admin approved", `${approveRole} → ${approving.email}`);
      toast({
        title: "Approved",
        description: `${approving.name || approving.email} is now ${approveRole === "super_admin" ? "Super Admin" : "Admin"}.`,
      });
      setApproving(null);
      setApproveRole("admin");
      load();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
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
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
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
        <PageHeader title="Administrators" />
        <div className="institutional-card p-10 text-center text-muted-foreground">
          Only super administrators can manage admin accounts.
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <PageHeader
        title="Administrators"
        description="Manage who can access and control the arrangement system."
      />

      {/* Stat strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-8">
        <StatCard icon={<Users className="h-4 w-4" />} label="Total" value={rows.length} tone="neutral" />
        <StatCard icon={<Crown className="h-4 w-4" />} label="Super Admins" value={superCount} tone="accent" />
        <StatCard icon={<ShieldCheck className="h-4 w-4" />} label="Admins" value={adminCount} tone="primary" />
        <StatCard icon={<Clock className="h-4 w-4" />} label="Pending" value={pending.length} tone={pending.length ? "warn" : "neutral"} />
      </div>

      {/* Pending requests */}
      {pending.length > 0 && (
        <section className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
              <ShieldQuestion className="h-5 w-5 text-accent" />
              Pending requests
              <Badge className="ml-1 bg-destructive text-destructive-foreground hover:bg-destructive">
                {pending.length}
              </Badge>
            </h2>
          </div>

          <ul className="grid sm:grid-cols-2 gap-3">
            {pending.map((p) => (
              <li
                key={p.user_id}
                className="institutional-card aura-hover p-4 sm:p-5 flex items-center gap-4 transition-all"
              >
                <div
                  className="h-11 w-11 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 shadow-sm"
                  style={{ background: avatarGradient(p.email || p.user_id) }}
                  aria-hidden
                >
                  {initials(p.name, p.email)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-base font-semibold truncate">{p.name || "—"}</p>
                  <p className="text-xs text-muted-foreground truncate flex items-center gap-1">
                    <Mail className="h-3 w-3" /> {p.email}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Requested {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    onClick={() => { setApproveRole("admin"); setApproving(p); }}
                    className="gap-1.5 bg-foreground text-background hover:bg-foreground/90"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve
                  </Button>
                  <Button size="sm" onClick={() => reject(p)} variant="outline" className="gap-1.5">
                    <XCircle className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Add administrator */}
        <form onSubmit={grant} className="lg:col-span-2 institutional-card p-6 space-y-4 h-fit">
          <div>
            <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" /> Add administrator
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              The person must have signed in at least once before you can grant access.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-email">Email address</Label>
            <Input
              id="add-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@kvs.gov.in"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <RadioGroup value={role} onValueChange={(v) => setRole(v as any)} className="grid grid-cols-1 gap-2">
              <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${role === "admin" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
                <RadioGroupItem value="admin" id="grant-admin" className="mt-0.5" />
                <div>
                  <p className="font-medium text-sm flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" /> Admin
                  </p>
                  <p className="text-xs text-muted-foreground">Manage and publish arrangements.</p>
                </div>
              </label>
              <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${role === "super_admin" ? "border-accent bg-accent/5" : "border-border hover:bg-muted/40"}`}>
                <RadioGroupItem value="super_admin" id="grant-super" className="mt-0.5" />
                <div>
                  <p className="font-medium text-sm flex items-center gap-1.5">
                    <Crown className="h-3.5 w-3.5" /> Super Admin
                  </p>
                  <p className="text-xs text-muted-foreground">Full access including admin management.</p>
                </div>
              </label>
            </RadioGroup>
          </div>
          <Button type="submit" className="w-full gap-2" disabled={busy}>
            <UserPlus className="h-4 w-4" /> Grant access
          </Button>
        </form>

        {/* Current administrators */}
        <div className="lg:col-span-3 institutional-card overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
            <div>
              <h3 className="font-serif text-lg font-semibold">Current administrators</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {rows.length} {rows.length === 1 ? "person" : "people"} with access
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  className="pl-8 h-9 w-full sm:w-40"
                />
              </div>
              <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as any)}>
                <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="super_admin">Super Admin</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              {rows.length === 0 ? "No administrators yet." : "No one matches your filters."}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((r) => {
                const isSelf = r.user_id === user?.id;
                return (
                  <li key={r.user_id} className="px-5 sm:px-6 py-4 flex items-center gap-4 transition-colors hover:bg-muted/30">
                    <div
                      className="h-11 w-11 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 shadow-sm"
                      style={{ background: avatarGradient(r.email || r.user_id) }}
                      aria-hidden
                    >
                      {initials(r.name, r.email)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium truncate">{r.name || "—"}</p>
                        {r.role === "super_admin" ? (
                          <Badge className="bg-accent text-accent-foreground hover:bg-accent gap-1">
                            <Crown className="h-3 w-3" /> Super Admin
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="gap-1">
                            <ShieldCheck className="h-3 w-3" /> Admin
                          </Badge>
                        )}
                        {isSelf && (
                          <Badge variant="outline" className="text-[10px] uppercase tracking-wide">You</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5 truncate">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{r.email}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {r.last_login
                          ? `Active ${formatDistanceToNow(new Date(r.last_login), { addSuffix: true })}`
                          : "Never signed in"}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="Actions">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {r.role === "admin" && (
                          <DropdownMenuItem onClick={() => changeRole(r, "super_admin")}>
                            <ArrowUp className="h-4 w-4 mr-2" /> Promote to Super Admin
                          </DropdownMenuItem>
                        )}
                        {r.role === "super_admin" && (
                          <DropdownMenuItem
                            onClick={() => changeRole(r, "admin")}
                            disabled={isSelf}
                          >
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
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Approve role dialog */}
      <Dialog open={!!approving} onOpenChange={(o) => !o && setApproving(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign role</DialogTitle>
            <DialogDescription>
              {approving ? `Choose the role for ${approving.name || approving.email}.` : ""}
            </DialogDescription>
          </DialogHeader>
          <RadioGroup value={approveRole} onValueChange={(v) => setApproveRole(v as any)} className="space-y-2 py-2">
            <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${approveRole === "admin" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
              <RadioGroupItem value="admin" id="r-admin" className="mt-0.5" />
              <div>
                <p className="font-medium text-sm flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Admin
                </p>
                <p className="text-xs text-muted-foreground">Can manage and publish arrangements.</p>
              </div>
            </label>
            <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${approveRole === "super_admin" ? "border-accent bg-accent/5" : "border-border hover:bg-muted/40"}`}>
              <RadioGroupItem value="super_admin" id="r-super" className="mt-0.5" />
              <div>
                <p className="font-medium text-sm flex items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5" /> Super Admin
                </p>
                <p className="text-xs text-muted-foreground">Full access: arrangements plus admin management.</p>
              </div>
            </label>
          </RadioGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproving(null)}>Cancel</Button>
            <Button onClick={confirmApprove}>
              Approve as {approveRole === "super_admin" ? "Super Admin" : "Admin"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function StatCard({
  icon, label, value, tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: "neutral" | "primary" | "accent" | "warn";
}) {
  const toneClass =
    tone === "accent" ? "bg-accent/10 text-accent" :
    tone === "primary" ? "bg-primary/10 text-primary" :
    tone === "warn" ? "bg-destructive/10 text-destructive" :
    "bg-muted text-muted-foreground";
  return (
    <div className="institutional-card p-4 flex items-center gap-3">
      <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${toneClass}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="font-serif text-2xl font-semibold leading-none mt-1">{value}</p>
      </div>
    </div>
  );
}
