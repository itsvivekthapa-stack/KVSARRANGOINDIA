import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Users, FileCheck2, Upload, ArrowRight } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";

interface Stats {
  total: number;
  active: number;
  admins: number;
}

export default function AdminDashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats>({ total: 0, active: 0, admins: 0 });
  const [latest, setLatest] = useState<{ title: string; arrangement_date: string } | null>(null);

  useEffect(() => {
    (async () => {
      const [{ count: total }, { count: active }, { data: roleRows }, { data: latestRow }] = await Promise.all([
        supabase.from("arrangements").select("*", { count: "exact", head: true }),
        supabase.from("arrangements").select("*", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("user_roles").select("user_id, role").in("role", ["admin", "super_admin"]),
        supabase.from("arrangements").select("title, arrangement_date").eq("status", "active").maybeSingle(),
      ]);
      const uniqueAdmins = new Set((roleRows ?? []).map((r: any) => r.user_id)).size;
      setStats({ total: total ?? 0, active: active ?? 0, admins: uniqueAdmins });
      setLatest(latestRow as any);
    })();
  }, []);

  return (
    <AdminLayout>
      <PageHeader
        subtitle={`Welcome back, ${profile?.name || "Admin"}`}
        title="Overview"
        actions={
          <Button asChild className="gap-2"><Link to="/admin/upload"><Upload className="h-4 w-4" />New arrangement</Link></Button>
        }
      />

      {/* Summary cards */}
      <div className="grid sm:grid-cols-3 gap-4 sm:gap-5 mb-10">
        <SummaryCard icon={<FileText className="h-5 w-5" />} label="Total arrangements" value={stats.total} />
        <SummaryCard icon={<FileCheck2 className="h-5 w-5" />} label="Currently active" value={stats.active} highlight />
        <SummaryCard icon={<Users className="h-5 w-5" />} label="Administrators" value={stats.admins} />
      </div>

      <div className="institutional-card p-6 sm:p-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-xl font-semibold">Active arrangement</h2>
          <Link to="/admin/arrangements" className="text-xs text-primary font-medium hover:underline flex items-center gap-1">
            Manage <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {latest ? (
          <div>
            <p className="font-serif text-2xl sm:text-3xl font-semibold mb-1.5">{latest.title}</p>
            <p className="text-sm text-muted-foreground">
              {format(new Date(latest.arrangement_date), "EEEE, d MMMM yyyy")}
            </p>
            <div className="gold-rule w-16 my-5" />
            <p className="text-sm text-muted-foreground">
              Visible to all students on the public student page.
            </p>
          </div>
        ) : (
          <div className="py-10 text-center">
            <p className="text-muted-foreground text-sm mb-4">No arrangement is currently active.</p>
            <Button asChild variant="outline" size="sm" className="gap-2">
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
    <div className={`institutional-card p-6 ${highlight ? "ring-1 ring-accent/40" : ""}`}>
      <div className="flex items-center justify-between mb-3">
        <div className={`h-10 w-10 rounded-md flex items-center justify-center ${highlight ? "bg-accent/15 text-accent" : "bg-primary-soft text-primary"}`}>
          {icon}
        </div>
      </div>
      <p className="text-3xl font-serif font-semibold">{value}</p>
      <p className="text-sm text-muted-foreground mt-1">{label}</p>
    </div>
  );
}
