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
      {/* Greeting row: name left, Generate top-right (same row on all sizes) */}
      <div className="flex items-start justify-between gap-3 mb-6 sm:mb-8">
        <div className="min-w-0 flex-1">
          <h1 className="font-sans text-[26px] sm:text-[34px] lg:text-[40px] font-extrabold leading-[1.1] tracking-tight text-neutral-900">
            Good to see you,
          </h1>
          <div className="relative inline-block mt-1">
            <span className="font-sans text-[28px] sm:text-[36px] lg:text-[42px] font-extrabold text-[#8a5a6e] leading-[1.05] tracking-tight">
              {firstName}
            </span>
            <svg viewBox="0 0 160 12" className="block w-[100%] h-1.5 -mt-0.5 text-[#c9a2b2]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M2 8 Q 20 2, 40 7 T 80 7 T 120 7 T 158 7" />
            </svg>
            <svg viewBox="0 0 40 40" className="absolute -top-1 -right-6 h-4 w-4 text-[#c88a70]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M20 4 v6 M20 30 v6 M4 20 h6 M30 20 h6 M9 9 l4 4 M27 27 l4 4" />
            </svg>
          </div>
        </div>
        <Button
          asChild
          variant="outline"
          className="shrink-0 gap-2 rounded-full h-10 sm:h-11 px-4 sm:px-5 border-[#e8dde3] bg-white text-[#8a5a6e] hover:bg-[#f6eef1] hover:text-[#7a4a5e] hover:border-[#d9c5cd] shadow-[0_2px_10px_-4px_rgba(138,90,110,0.18)] font-medium text-[13px] sm:text-sm"
        >
          <Link to="/admin/arrango-gen">
            <Sparkles className="h-4 w-4" strokeWidth={1.8} />
            <span>Generate</span>
          </Link>
        </Button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 lg:gap-5 mb-4 sm:mb-6">
        <StatCard label="TOTAL ARRANGEMENTS" value={stats.total} tone="mauve" icon={<FileText className="h-4 w-4" strokeWidth={1.75} />} />
        <StatCard label="CURRENTLY ACTIVE" value={stats.active} tone="sage" icon={<LogIn className="h-4 w-4" strokeWidth={1.75} />} />
        <StatCard label="ADMINISTRATORS" value={stats.admins} tone="apricot" icon={<Users className="h-4 w-4" strokeWidth={1.75} />} />
      </div>

      {/* Active arrangement panel */}
      <div className="relative rounded-[24px] sm:rounded-[28px] bg-white ring-1 ring-black/[0.04] shadow-[0_10px_32px_-22px_rgba(80,50,60,0.22)] p-5 sm:p-7 lg:p-8 overflow-hidden">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-[#f6eef1] flex items-center justify-center shrink-0 ring-1 ring-[#ecdfe4]">
              <CalendarDays className="h-5 w-5 text-[#a97286]" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="font-sans text-[18px] sm:text-[21px] font-bold text-neutral-900 leading-tight tracking-tight">
                Active arrangement
              </h2>
              <svg viewBox="0 0 120 6" className="w-20 h-1.5 text-[#c9a2b2]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <path d="M2 4 Q 15 1, 30 4 T 60 4 T 90 4 T 118 4" />
              </svg>
            </div>
          </div>
          <Link
            to="/admin/arrangements"
            className="hidden sm:flex text-[13px] font-medium text-[#a97286] hover:text-[#8a5a6e] items-center gap-1.5 transition-colors shrink-0 mt-2"
          >
            Manage <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Body: content left, illustration right */}
        <div className="grid lg:grid-cols-[minmax(0,1fr)_240px] gap-6 lg:gap-8 items-center">
          <div className="min-w-0 space-y-5">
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

            {/* Actions */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <Link
                to="/admin/arrangements"
                className="sm:hidden text-[13px] font-medium text-[#a97286] hover:text-[#8a5a6e] flex items-center gap-1.5 transition-colors"
              >
                Manage <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Button
                asChild
                className="gap-2 rounded-full h-11 sm:h-12 px-5 sm:px-6 bg-[#b56576] hover:bg-[#9d5266] text-white shadow-[0_10px_24px_-12px_rgba(181,101,118,0.55)] border-0 font-medium ml-auto sm:ml-0"
              >
                <Link to="/admin/upload"><Upload className="h-4 w-4" strokeWidth={2} />Upload now</Link>
              </Button>
            </div>
          </div>

          {/* Illustration */}
          <div className="relative flex items-center justify-center order-first lg:order-last">
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="h-40 w-40 sm:h-48 sm:w-48 lg:h-52 lg:w-52 rounded-full bg-[#f6eadb] opacity-70 blur-[1px]" />
            </div>
            <img
              src={heroIllustration}
              alt=""
              width={240}
              height={240}
              loading="lazy"
              className="relative h-44 sm:h-52 lg:h-56 w-auto object-contain"
            />
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function StatCard({ label, value, tone, icon }: {
  label: string; value: number; tone: "mauve" | "sage" | "apricot"; icon: React.ReactNode;
}) {
  const styles = {
    mauve: {
      bg: "bg-[linear-gradient(160deg,#f2e7ec_0%,#f7eef2_55%,#ecdde4_100%)]",
      label: "text-[#8a5a6e]",
      iconBg: "bg-white/80 text-[#8a5a6e] ring-1 ring-[#e2cdd6]",
      blob: "bg-[#dbb9c6]/55",
    },
    sage: {
      bg: "bg-[linear-gradient(160deg,#e8efe1_0%,#eef3e9_55%,#dde8d4_100%)]",
      label: "text-[#6b8467]",
      iconBg: "bg-white/80 text-[#6b8467] ring-1 ring-[#c9d8bf]",
      blob: "bg-[#bcd0ae]/55",
    },
    apricot: {
      bg: "bg-[linear-gradient(160deg,#f6e8d8_0%,#faeee1_55%,#f2dbc4_100%)]",
      label: "text-[#a97255]",
      iconBg: "bg-white/80 text-[#a97255] ring-1 ring-[#e8cdb2]",
      blob: "bg-[#e6bd97]/55",
    },
  }[tone];

  return (
    <div className={`relative overflow-hidden rounded-[20px] ${styles.bg} ring-1 ring-white/60 shadow-[0_6px_20px_-14px_rgba(80,60,60,0.2)] px-5 py-4 sm:py-5 h-[104px] sm:h-[116px]`}>
      <div className={`pointer-events-none absolute -bottom-5 -left-3 h-14 w-24 rounded-[50%] ${styles.blob}`} />
      <div className={`pointer-events-none absolute -bottom-7 right-6 h-10 w-20 rounded-[50%] ${styles.blob} opacity-60`} />

      <div className="relative flex items-start justify-between gap-3">
        <p className={`text-[10.5px] uppercase tracking-[0.14em] font-semibold ${styles.label}`}>{label}</p>
        <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${styles.iconBg}`}>
          {icon}
        </div>
      </div>
      <p className="relative mt-2 text-[32px] sm:text-[36px] font-sans font-extrabold leading-none tabular-nums text-neutral-900 tracking-tight">
        {value}
      </p>
    </div>
  );
}
