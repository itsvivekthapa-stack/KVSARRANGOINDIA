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
import heroIllustration from "@/assets/dashboard-hero.png";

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
    <AdminLayout>
      {/* Greeting + Generate */}
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6 sm:mb-8">
        <div className="min-w-0">
          <h1 className="font-serif text-[26px] sm:text-[34px] lg:text-[38px] font-semibold leading-[1.15] text-neutral-900">
            Good to see you,
          </h1>
          <div className="relative inline-block mt-1">
            <span className="font-serif text-[30px] sm:text-[40px] lg:text-[44px] font-bold text-[#6d5bd0] leading-none">
              {firstName}
            </span>
            {/* purple squiggle underline */}
            <svg viewBox="0 0 160 12" className="block w-[110%] h-2 -mt-1 text-[#6d5bd0]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M2 8 Q 20 2, 40 7 T 80 7 T 120 7 T 158 7" />
            </svg>
            {/* coral sparkle burst */}
            <svg viewBox="0 0 40 40" className="absolute -top-1 -right-8 h-5 w-5 text-[#ff5d6c]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M20 4 v6 M20 30 v6 M4 20 h6 M30 20 h6 M9 9 l4 4 M27 27 l4 4 M31 9 l-4 4 M13 27 l-4 4" />
            </svg>
          </div>
        </div>
        <Button asChild variant="outline" className="gap-2 rounded-full h-11 px-5 border-[#e4dcff] bg-white text-[#6d5bd0] hover:bg-[#f4f0ff] hover:text-[#6d5bd0] shadow-[0_2px_10px_-4px_rgba(109,91,208,0.25)]">
          <Link to="/admin/arrango-gen"><Sparkles className="h-4 w-4" />Generate</Link>
        </Button>
      </div>

      {/* Three pastel stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 mb-5 sm:mb-6">
        <StatCard
          label="TOTAL ARRANGEMENTS"
          value={stats.total}
          tone="lavender"
          icon={<FileText className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="CURRENTLY ACTIVE"
          value={stats.active}
          tone="mint"
          icon={<LogIn className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="ADMINISTRATORS"
          value={stats.admins}
          tone="peach"
          icon={<Users className="h-4 w-4" strokeWidth={1.75} />}
        />
      </div>

      {/* Active arrangement panel */}
      <div className="relative rounded-[26px] bg-white ring-1 ring-black/[0.04] shadow-[0_8px_28px_-18px_rgba(80,60,180,0.25)] p-5 sm:p-7 overflow-hidden">
        <div className="grid lg:grid-cols-[1fr_auto_auto] gap-5 items-center">
          {/* Left: title + status pill */}
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-11 w-11 rounded-2xl bg-[#fde8ee] flex items-center justify-center shrink-0">
                <CalendarDays className="h-5 w-5 text-[#e8869a]" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="font-serif text-[20px] sm:text-[22px] font-semibold text-neutral-900 leading-tight">
                  Active arrangement
                </h2>
                <svg viewBox="0 0 120 6" className="w-24 h-1.5 text-[#e8869a]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <path d="M2 4 Q 15 1, 30 4 T 60 4 T 90 4 T 118 4" />
                </svg>
              </div>
            </div>

            {latest ? (
              <div className="rounded-2xl border border-dashed border-[#f1c9d3] bg-[#fff8fa] px-4 py-4">
                <p className="font-serif text-lg sm:text-xl font-semibold text-neutral-900 mb-0.5">{latest.title}</p>
                <p className="text-xs sm:text-sm text-neutral-500">
                  {format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#f1c9d3] bg-[#fff8fa] px-4 py-4 flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white flex items-center justify-center shrink-0 ring-1 ring-[#f1c9d3]">
                  <FileText className="h-4 w-4 text-[#e8869a]" strokeWidth={1.75} />
                </div>
                <p className="text-sm text-neutral-600">No arrangement is currently active.</p>
              </div>
            )}
          </div>

          {/* Middle: illustration */}
          <div className="hidden lg:flex items-center justify-center relative">
            <div className="absolute inset-0 -z-0 flex items-center justify-center">
              <div className="h-40 w-40 rounded-full bg-[#ffe4d1] opacity-70 blur-[2px]" />
            </div>
            <img
              src={heroIllustration}
              alt=""
              width={200}
              height={160}
              loading="lazy"
              className="relative h-40 w-auto object-contain"
            />
          </div>

          {/* Right: Manage + Upload */}
          <div className="flex flex-col items-end gap-4 shrink-0">
            <Link
              to="/admin/arrangements"
              className="text-[13px] font-medium text-[#c4526a] hover:text-[#a03d54] flex items-center gap-1.5"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Button
              asChild
              className="gap-2 rounded-full h-12 px-6 bg-[#e8637a] hover:bg-[#d4506a] text-white shadow-[0_10px_24px_-10px_rgba(232,99,122,0.6)] border-0"
            >
              <Link to="/admin/upload"><Upload className="h-4 w-4" />Upload now</Link>
            </Button>
          </div>
        </div>

        {/* Mobile illustration */}
        <div className="lg:hidden flex justify-center mt-4">
          <img
            src={heroIllustration}
            alt=""
            width={200}
            height={160}
            loading="lazy"
            className="h-32 w-auto object-contain"
          />
        </div>
      </div>
    </AdminLayout>
  );
}

function StatCard({ label, value, tone, icon }: {
  label: string; value: number; tone: "lavender" | "mint" | "peach"; icon: React.ReactNode;
}) {
  const styles = {
    lavender: {
      bg: "bg-[linear-gradient(160deg,#eee7ff_0%,#f4efff_55%,#e7deff_100%)]",
      label: "text-[#6d5bd0]",
      iconBg: "bg-white/70 text-[#6d5bd0] ring-1 ring-[#d9ccff]",
      blob: "bg-[#c9b8ff]/50",
    },
    mint: {
      bg: "bg-[linear-gradient(160deg,#e2f5ec_0%,#eaf7f0_55%,#d6f0e2_100%)]",
      label: "text-[#3d9d78]",
      iconBg: "bg-white/70 text-[#3d9d78] ring-1 ring-[#b8e3cd]",
      blob: "bg-[#a8dcc2]/50",
    },
    peach: {
      bg: "bg-[linear-gradient(160deg,#fde5d8_0%,#fdece1_55%,#fcd8c4_100%)]",
      label: "text-[#d47b56]",
      iconBg: "bg-white/70 text-[#d47b56] ring-1 ring-[#f5c9b0]",
      blob: "bg-[#f5b998]/50",
    },
  }[tone];

  return (
    <div className={`relative overflow-hidden rounded-[22px] ${styles.bg} ring-1 ring-white/60 shadow-[0_6px_20px_-14px_rgba(80,60,180,0.28)] p-5 h-[132px]`}>
      {/* organic blob accents */}
      <div className={`pointer-events-none absolute -bottom-6 -left-4 h-16 w-28 rounded-[50%] ${styles.blob}`} />
      <div className={`pointer-events-none absolute -bottom-8 right-8 h-12 w-24 rounded-[50%] ${styles.blob} opacity-60`} />

      <div className="relative flex items-start justify-between gap-3">
        <p className={`text-[10.5px] uppercase tracking-[0.14em] font-semibold ${styles.label}`}>{label}</p>
        <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${styles.iconBg}`}>
          {icon}
        </div>
      </div>
      <p className="relative mt-4 text-[40px] sm:text-[44px] font-serif font-semibold leading-none tabular-nums text-neutral-900">
        {value}
      </p>
    </div>
  );
}
