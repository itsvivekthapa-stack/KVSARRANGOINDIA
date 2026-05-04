import { useEffect, useState } from "react";
import { Trash2, ShieldCheck, UserPlus, Mail, ShieldQuestion, Check, X } from "lucide-react";
import { format } from "date-fns";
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
import { toast } from "@/hooks/use-toast";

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

export default function Admins() {
  const { isSuperAdmin, user } = useAuth();
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "super_admin">("admin");
  const [busy, setBusy] = useState(false);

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
      if (r.role === "pending_admin") {
        if (!pendingMap.has(r.user_id)) {
          pendingMap.set(r.user_id, {
            user_id: r.user_id,
            name: p?.name ?? "—",
            email: p?.email ?? "—",
            created_at: r.created_at,
          });
        }
        continue;
      }
      const existing = dedup.get(r.user_id);
      const role = (existing?.role === "super_admin" ? "super_admin" : r.role) as "admin" | "super_admin";
      dedup.set(r.user_id, {
        user_id: r.user_id,
        role,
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
          description: "This email has not registered yet. Ask them to request access first via the admin sign-in page.",
          variant: "destructive",
        });
        return;
      }
      // Remove any existing pending row, then insert the chosen role
      await (supabase.from("user_roles") as any).delete().eq("user_id", prof.id).eq("role", "pending_admin");
      const { error } = await supabase.from("user_roles").insert({ user_id: prof.id, role });
      if (error) throw error;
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

  const approve = async (row: PendingRow) => {
    const { error } = await (supabase.from("user_roles") as any)
      .update({ role: "admin" })
      .eq("user_id", row.user_id)
      .eq("role", "pending_admin");
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Admin approved", row.email);
    toast({ title: "Approved", description: `${row.name || row.email} is now an Admin.` });
    load();
  };

  const reject = async (row: PendingRow) => {
    const { error } = await (supabase.from("user_roles") as any)
      .delete()
      .eq("user_id", row.user_id)
      .eq("role", "pending_admin");
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Admin request rejected", row.email);
    toast({ title: "Rejected", description: row.email });
    load();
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

  if (!isSuperAdmin) {
    return (
      <AdminLayout>
        <PageHeader subtitle="Restricted" title="Administrators" />
        <div className="institutional-card p-10 text-center text-muted-foreground">
          Only super administrators can manage admin accounts.
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <PageHeader subtitle="Access control" title="Administrators" />

      {/* Pending requests */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
            <ShieldQuestion className="h-5 w-5 text-accent" /> Pending requests
          </h2>
          {pending.length > 0 && (
            <Badge className="bg-destructive text-destructive-foreground hover:bg-destructive">
              {pending.length} waiting
            </Badge>
          )}
        </div>

        {pending.length === 0 ? (
          <div className="institutional-card p-6 text-sm text-muted-foreground">
            No pending admin requests.
          </div>
        ) : (
          <ul className="space-y-3">
            {pending.map((p) => (
              <li
                key={p.user_id}
                className="institutional-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-serif text-base font-semibold truncate">{p.name || "—"}</p>
                    <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">pending_admin</Badge>
                    <Badge className="bg-destructive text-destructive-foreground hover:bg-destructive text-[10px] uppercase tracking-wider">pending</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">{p.email}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Joined {format(new Date(p.created_at), "d MMM yyyy")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button onClick={() => approve(p)} className="gap-2 bg-foreground text-background hover:bg-foreground/90">
                    <ShieldCheck className="h-4 w-4" /> Approve
                  </Button>
                  <Button onClick={() => reject(p)} variant="outline" className="gap-2">
                    <Trash2 className="h-4 w-4" /> Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid lg:grid-cols-5 gap-6">
        <form onSubmit={grant} className="lg:col-span-2 institutional-card p-6 space-y-4 h-fit">
          <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" /> Add administrator
          </h3>
          <p className="text-xs text-muted-foreground">
            The user must have already created an account on the sign-in page.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="add-email">Email</Label>
            <Input id="add-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@kvs.gov.in" required />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="super_admin">Super Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="w-full gap-2" disabled={busy}>
            <UserPlus className="h-4 w-4" /> Grant access
          </Button>
        </form>

        <div className="lg:col-span-3 institutional-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center justify-between">
            <h3 className="font-serif text-lg font-semibold">Current administrators</h3>
            <span className="text-xs text-muted-foreground">{rows.length} {rows.length === 1 ? "person" : "people"}</span>
          </div>
          {rows.length === 0 ? (
            <p className="p-8 text-center text-muted-foreground text-sm">No administrators yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={r.user_id} className="px-6 py-4 flex items-center gap-4">
                  <div className="h-10 w-10 rounded-full bg-primary-soft text-primary flex items-center justify-center font-medium uppercase text-sm shrink-0">
                    {(r.name || r.email).slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium truncate">{r.name || "—"}</p>
                      {r.role === "super_admin" ? (
                        <Badge className="bg-accent text-accent-foreground hover:bg-accent gap-1">
                          <ShieldCheck className="h-3 w-3" /> Super Admin
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Admin</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <Mail className="h-3 w-3" /> {r.email}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Last sign-in: {r.last_login ? format(new Date(r.last_login), "d MMM yyyy, HH:mm") : "—"}
                    </p>
                  </div>
                  <Button
                    variant="ghost" size="icon"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => revoke(r)}
                    disabled={r.user_id === user?.id}
                    title={r.user_id === user?.id ? "Cannot remove yourself" : "Remove admin"}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
