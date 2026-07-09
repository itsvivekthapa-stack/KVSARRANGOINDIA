import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { FileText, Users, LogIn, Upload, ArrowRight, Sparkles, CalendarDays } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly } from "@/lib/utils";
import characterImg from "@/assets/dashboard-character.png";

interface Stats { total: number; active: number; admins: number; }

export default function AdminDashboard() {
  useDocumentTitle("Dashboard");
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats>({ total: 0, active: 0, admins: 0 });
  const [latest, setLatest] = useState<{ title: string; arrangement_date: string } | null>(null);

  const load = useCallback(async () => {
    const [{ count: total }, { count: active }, { data: roleRows }, { data: latestRow }] = await Promise.all([
      supabase.from("arrangements").select("id", { count: "exact", head: true }),
      supabase.from("arrangements").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("user_roles").select("user_id").in("role", ["admin", "super_admin"]),
      supabase.from("arrangements").select("title, arrangement_date").eq("status", "active").maybeSingle(),
    ]);
    const uniqueAdmins = new Set((roleRows ?? []).map((r: any) => r.user_id)).size;
    setStats({ total: total ?? 0, active: active ?? 0, admins: uniqueAdmins });
    setLatest(latestRow as any);
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  useArrangementsRealtime(() => { load(); });

  const firstName = (profile?.name || "Admin").split(" ")[0];

  return (
    <AdminLayout fullWidth>
      <div className="w-full space-y-5 sm:space-y-6">
        {/* HERO CARD — greeting left, character right */}
        <section className="relative overflow-hidden rounded-[24px] sm:rounded-[28px] bg-[linear-gradient(135deg,#faf3ea_0%,#f6ebe0_60%,#f3e2d1_100%)] ring-1 ring-black/[0.04] shadow-[0_10px_32px_-22px_rgba(80,50,30,0.22)]">
          {/* soft blobs */}
          <div aria-hidden className="pointer-events-none absolute -top-16 -left-10 h-56 w-56 rounded-full bg-[#f2d4c0]/40 blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 right-1/3 h-64 w-64 rounded-full bg-[#efc9d3]/35 blur-2xl" />

          <div className="relative grid md:grid-cols-[minmax(0,1fr)_minmax(280px,0.85fr)] xl:grid-cols-[minmax(0,0.95fr)_minmax(360px,0.8fr)] gap-4 md:gap-8 xl:gap-10 items-center px-5 sm:px-8 lg:px-10 xl:px-12 pt-6 pb-4 sm:py-8 lg:py-10 xl:py-12">
            {/* Left */}
            <div className="min-w-0 order-2 md:order-1">
              <p className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[#a97286] mb-2 sm:mb-3">Dashboard</p>
              <h1 className="font-sans text-[26px] sm:text-[34px] lg:text-[42px] font-extrabold leading-[1.05] tracking-[-0.02em] text-neutral-900">
                Good to see you,
                <br />
                <span className="text-[#8a5a6e]">{firstName}.</span>
              </h1>
              <p className="mt-3 text-[13px] sm:text-[15px] text-neutral-600 max-w-xl leading-relaxed">
                Manage today's arrangements, review activity and keep the school schedule running smoothly.
              </p>
              <div className="mt-5 sm:mt-6 flex items-center gap-3 flex-wrap">
                <Button
                  asChild
                  className="gap-2 rounded-full h-11 sm:h-12 px-5 sm:px-6 bg-neutral-900 hover:bg-neutral-800 text-white shadow-[0_10px_24px_-14px_rgba(0,0,0,0.55)] border-0 font-medium"
                >
                  <Link to="/admin/arrango-gen"><Sparkles className="h-4 w-4" strokeWidth={2} />Generate arrangement</Link>
                </Button>
                <Link
                  to="/admin/arrangements"
                  className="text-[13px] sm:text-sm font-medium text-neutral-700 hover:text-neutral-900 flex items-center gap-1.5 transition-colors"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            {/* Right — character */}
            <div className="relative flex items-center justify-center md:justify-end order-1 md:order-2 -mx-4 md:mx-0 md:-mr-4 lg:-mr-6 xl:-mr-8">
              <img
                src={characterImg}
                alt=""
                loading="eager"
                className="h-64 sm:h-80 md:h-[22rem] lg:h-[26rem] xl:h-[31rem] 2xl:h-[34rem] w-auto max-w-full object-contain select-none pointer-events-none"
                draggable={false}
              />
            </div>
          </div>
        </section>

        {/* STATS ROW */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-4 lg:gap-5 xl:gap-6">
          <StatCard label="Total arrangements" shortLabel="Total" value={stats.total} tone="mauve" icon={<FileText className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.75} />} />
          <StatCard label="Currently active" shortLabel="Active" value={stats.active} tone="sage" icon={<LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.75} />} />
          <StatCard label="Administrators" shortLabel="Admins" value={stats.admins} tone="apricot" icon={<Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.75} />} />
        </section>

        {/* ACTIVE ARRANGEMENT — clean full-width card */}
        <section className="rounded-[24px] sm:rounded-[26px] bg-white ring-1 ring-black/[0.04] shadow-[0_10px_32px_-22px_rgba(80,50,60,0.18)] p-5 sm:p-7">
          <header className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
            <div className="min-w-0">
              <h2 className="font-sans text-[16px] sm:text-[18px] font-bold text-neutral-900 leading-tight tracking-tight">
                Active arrangement
              </h2>
              <p className="text-[11.5px] sm:text-xs text-neutral-500 mt-0.5">Currently visible to students</p>
            </div>
            <Link
              to="/admin/arrangements"
              className="text-[13px] font-medium text-[#a97286] hover:text-[#8a5a6e] flex items-center gap-1.5 transition-colors shrink-0"
            >
              <span className="hidden sm:inline">Manage</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </header>

          {latest ? (
            <div className="rounded-2xl border border-dashed border-[#e8d5dc] bg-[#fbf5f7] px-4 sm:px-5 py-4 sm:py-5">
              <p className="font-sans text-lg sm:text-xl font-semibold text-neutral-900 mb-0.5 tracking-tight">{latest.title}</p>
              <p className="text-xs sm:text-sm text-neutral-500">
                {format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#e8d5dc] bg-[#fbf5f7] px-4 sm:px-5 py-4 sm:py-5 flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-white flex items-center justify-center shrink-0 ring-1 ring-[#e8d5dc]">
                <FileText className="h-4 w-4 text-[#a97286]" strokeWidth={1.75} />
              </div>
              <p className="text-[13px] sm:text-sm text-neutral-600">No arrangement is currently active.</p>
            </div>
          )}

          <div className="mt-5 w-full">
            <Button
              asChild
              className="w-full gap-2 rounded-full h-12 sm:h-14 px-6 sm:px-8 bg-[#b56576] hover:bg-[#9d5266] text-white shadow-[0_12px_28px_-12px_rgba(181,101,118,0.6)] border-0 font-medium text-[15px] sm:text-base"
            >
              <Link to="/admin/upload" className="flex items-center justify-center gap-2 w-full"><Upload className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2} />Upload now</Link>
            </Button>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}

function StatCard({ label, shortLabel, value, tone, icon }: {
  label: string; shortLabel: string; value: number; tone: "mauve" | "sage" | "apricot"; icon: React.ReactNode;
}) {
  const styles = {
    mauve: {
      bg: "bg-[linear-gradient(160deg,#f3e8ee_0%,#f8eff3_55%,#eddde5_100%)]",
      label: "text-[#8a5a6e]",
      iconBg: "bg-white/85 text-[#8a5a6e] ring-1 ring-[#e2cdd6]",
    },
    sage: {
      bg: "bg-[linear-gradient(160deg,#e8efe1_0%,#eef3e9_55%,#dde8d4_100%)]",
      label: "text-[#6b8467]",
      iconBg: "bg-white/85 text-[#6b8467] ring-1 ring-[#c9d8bf]",
    },
    apricot: {
      bg: "bg-[linear-gradient(160deg,#f6e8d8_0%,#faeee1_55%,#f2dbc4_100%)]",
      label: "text-[#a97255]",
      iconBg: "bg-white/85 text-[#a97255] ring-1 ring-[#e8cdb2]",
    },
  }[tone];

  return (
    <div className={`relative overflow-hidden rounded-[18px] sm:rounded-[20px] ${styles.bg} ring-1 ring-white/60 shadow-[0_8px_24px_-18px_rgba(80,60,60,0.22)] px-3 py-3 min-h-[98px] sm:min-h-[122px] sm:px-5 sm:py-5 lg:min-h-[132px]`}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <p className={`min-w-0 text-[9px] sm:text-[10.5px] uppercase tracking-[0.13em] sm:tracking-[0.16em] leading-[1.35] font-semibold ${styles.label}`}>
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </p>
        <div className={`h-7 w-7 sm:h-8 sm:w-8 rounded-xl flex items-center justify-center shrink-0 ${styles.iconBg}`}>
          {icon}
        </div>
      </div>
      <p className="mt-4 sm:mt-3 text-[26px] sm:text-[34px] lg:text-[38px] font-sans font-extrabold leading-none tabular-nums text-neutral-900 tracking-tight">
        {value}
      </p>
    </div>
  );
}
