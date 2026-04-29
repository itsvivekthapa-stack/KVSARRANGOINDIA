import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, Users, Activity as ActivityIcon, Files, ArrowRight, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface Stats {
  admins: number;
  superAdmins: number;
  arrangements: number;
  activities: number;
}

export default function SuperAdmin() {
  const { isSuperAdmin, loading, profile, user } = useAuth();
  const [stats, setStats] = useState<Stats>({ admins: 0, superAdmins: 0, arrangements: 0, activities: 0 });

  useEffect(() => {
    if (!isSuperAdmin) return;
    (async () => {
      const [{ data: roles }, { count: arrCount }, { count: actCount }] = await Promise.all([
        supabase.from("user_roles").select("role"),
        supabase.from("arrangements").select("*", { count: "exact", head: true }),
        supabase.from("activity_logs").select("*", { count: "exact", head: true }),
      ]);
      const superAdmins = (roles ?? []).filter((r) => r.role === "super_admin").length;
      const admins = (roles ?? []).filter((r) => r.role === "admin").length;
      setStats({
        admins,
        superAdmins,
        arrangements: arrCount ?? 0,
        activities: actCount ?? 0,
      });
    })();
  }, [isSuperAdmin]);

  if (loading) {
    return (
      <AdminLayout>
        <div className="text-muted-foreground">Loading…</div>
      </AdminLayout>
    );
  }

  if (!isSuperAdmin) {
    return (
      <AdminLayout>
        <PageHeader subtitle="Restricted area" title="Super Admin" />
        <div className="institutional-card p-10 text-center max-w-xl mx-auto">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold mb-2">Access denied</h2>
          <p className="text-sm text-muted-foreground mb-6">
            This page is reserved for Super Administrators. If you believe you should have access,
            please contact an existing super administrator.
          </p>
          <Button asChild variant="outline">
            <Link to="/admin">Return to dashboard</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <PageHeader
        subtitle="Highest privilege"
        title="Super Admin"
        actions={
          <Badge className="bg-accent text-accent-foreground hover:bg-accent gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Super Admin
          </Badge>
        }
      />

      <div className="institutional-card p-6 sm:p-8 mb-8 bg-gradient-to-br from-primary-soft/40 to-transparent">
        <p className="text-xs uppercase tracking-[0.2em] text-primary font-medium mb-2">
          Signed in as
        </p>
        <h2 className="font-serif text-2xl font-semibold">{profile?.name || user?.email}</h2>
        <p className="text-sm text-muted-foreground mt-1">{profile?.email || user?.email}</p>
        <div className="gold-rule w-20 mt-5 mb-5" />
        <p className="text-sm text-muted-foreground max-w-2xl">
          You hold the highest level of access in the KVS Arrangement system. Use these controls
          responsibly: every action is recorded in the activity log.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Super admins" value={stats.superAdmins} />
        <StatCard label="Admins" value={stats.admins} />
        <StatCard label="Arrangements" value={stats.arrangements} />
        <StatCard label="Activity entries" value={stats.activities} />
      </div>

      <h3 className="font-serif text-lg font-semibold mb-4">Privileged controls</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        <ControlCard
          to="/admin/admins"
          icon={<Users className="h-5 w-5" />}
          title="Manage administrators"
          description="Grant or revoke admin and super-admin access for KVS personnel."
        />
        <ControlCard
          to="/admin/activity"
          icon={<ActivityIcon className="h-5 w-5" />}
          title="Audit activity log"
          description="Review every administrative action taken across the system."
        />
        <ControlCard
          to="/admin/arrangements"
          icon={<Files className="h-5 w-5" />}
          title="Arrangement library"
          description="Manage all uploaded arrangements: archive, replace, or delete."
        />
        <ControlCard
          to="/admin/profile"
          icon={<ShieldCheck className="h-5 w-5" />}
          title="Account & security"
          description="Update your name and change your sign-in password."
        />
      </div>
    </AdminLayout>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="institutional-card p-5">
      <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="font-serif text-3xl font-semibold mt-2">{value}</p>
    </div>
  );
}

function ControlCard({
  to, icon, title, description,
}: { to: string; icon: React.ReactNode; title: string; description: string }) {
  return (
    <Link
      to={to}
      className="group institutional-card p-5 hover:shadow-elevated transition-all duration-300 hover:-translate-y-0.5 focus-ring"
    >
      <div className="flex items-start gap-4">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground shrink-0">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-serif text-lg font-semibold mb-1">{title}</h4>
          <p className="text-sm text-muted-foreground">{description}</p>
          <div className="flex items-center text-primary font-medium text-sm mt-3 gap-2 group-hover:gap-3 transition-all">
            Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>
      </div>
    </Link>
  );
}
