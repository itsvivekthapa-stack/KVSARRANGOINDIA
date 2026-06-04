import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { FileText, Users, FileCheck2, Upload, ArrowRight, Sparkles } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

interface Stats {
  total: number;
  active: number;
  admins: number;
}

export default function AdminDashboard() {
  useDocumentTitle("Dashboard");
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats>({ total: 0, active: 0, admins: 0 });
  const [latest, setLatest] = useState<{ title: string; arrangement_date: string } | null>(null);

  const load = useCallback(async () => {
    const [{ count: total }, { count: active }, { data: roleRows }, { data: profIds }, { data: latestRow }] = await Promise.all([
      supabase.from("arrangements").select("*", { count: "exact", head: true }),
      supabase.from("arrangements").select("*", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("user_roles").select("user_id, role").in("role", ["admin", "super_admin"]),
      supabase.from("profiles").select("id"),
      supabase.from("arrangements").select("title, arrangement_date").eq("status", "active").maybeSingle(),
    ]);
    const validIds = new Set((profIds ?? []).map((p: any) => p.id));
    const uniqueAdmins = new Set(
      (roleRows ?? []).map((r: any) => r.user_id).filter((id: string) => validIds.has(id))
    ).size;
    setStats({ total: total ?? 0, active: active ?? 0, admins: uniqueAdmins });
    setLatest(latestRow as any);
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const firstName = (profile?.name || "Admin").split(" ")[0];

  return (
    <AdminLayout>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-7 sm:mb-9">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-1.5">Dashboard</p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight">
            Good to see you, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            {format(new Date(), "EEEE, d MMMM yyyy")} · Shift II
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2 lift-hover">
          <Link to="/admin/arrango-gen"><Sparkles className="h-4 w-4" />Generate</Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-6">
        <SummaryCard icon={<FileText className="h-4 w-4" />} label="Total arrangements" value={stats.total} />
        <SummaryCard icon={<FileCheck2 className="h-4 w-4" />} label="Currently active" value={stats.active} highlight />
        <SummaryCard icon={<Users className="h-4 w-4" />} label="Administrators" value={stats.admins} />
      </div>

      <div className="institutional-card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-lg sm:text-xl font-semibold">Active arrangement</h2>
          <Link to="/admin/arrangements" className="text-xs text-primary font-medium hover:underline flex items-center gap-1">
            Manage <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {latest ? (
          <div>
            <p className="font-serif text-xl sm:text-2xl font-semibold mb-1">{latest.title}</p>
            <p className="text-sm text-muted-foreground">
              {format(new Date(latest.arrangement_date), "EEEE, d MMMM yyyy")}
            </p>
            <p className="text-xs text-muted-foreground mt-3">
              Visible to all students on the public student page.
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center shrink-0">
                <FileText className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">No arrangement is currently active.</p>
            </div>
            <Button asChild size="sm" className="gap-2 shrink-0">
              <Link to="/admin/upload"><Upload className="h-4 w-4" />Upload now</Link>
            </Button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function SummaryCard({ icon, label, value, highlight }: { icon: React.ReactNode; label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`institutional-card lift-hover p-4 sm:p-5 ${highlight ? "ring-1 ring-primary/25" : ""}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-semibold truncate">{label}</p>
        <div className={`h-8 w-8 rounded-md flex items-center justify-center shrink-0 ${highlight ? "bg-primary text-primary-foreground" : "bg-primary-soft text-primary"}`}>
          {icon}
        </div>
      </div>
      <p className="text-3xl sm:text-4xl font-serif font-semibold leading-none tabular-nums">{value}</p>
    </div>
  );
}
