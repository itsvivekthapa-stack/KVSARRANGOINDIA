import { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { FileText, Users, Radio, Sparkles, ArrowRight, Upload as UploadIcon, CalendarDays, Lightbulb } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly } from "@/lib/utils";

import dashHero from "@/assets/dash-hero.png.asset.json";
import dashArrango from "@/assets/dash-arrango.png.asset.json";
import dashSearch from "@/assets/dash-search.png.asset.json";
import dashTeam from "@/assets/dash-team.png.asset.json";
import dashCollab from "@/assets/dash-collab.png.asset.json";
import dashTime from "@/assets/dash-time.png.asset.json";

interface Stats { total: number; active: number; admins: number; }

const FUN_FACTS = [
  "Arrango Gen balances teacher load automatically — no more repeat duty for the same soul on Monday.",
  "TGTs are locked to Classes VI–X. The engine respects that without a single manual check.",
  "P4 and P5 are teaching periods — Lunch Duty rides beside them, never on top.",
  "Merged sections show up as “IX A+B”. One arrangement, two rooms, zero confusion.",
  "Every published arrangement is live for students the instant you hit publish. Realtime, not refresh.",
];

export default function AdminDashboard() {
  useDocumentTitle("Dashboard");
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats>({ total: 0, active: 0, admins: 0 });
  const [latest, setLatest] = useState<{ title: string; arrangement_date: string } | null>(null);
  const [factIndex, setFactIndex] = useState(0);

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

  useEffect(() => {
    const id = window.setInterval(() => setFactIndex((i) => (i + 1) % FUN_FACTS.length), 6500);
    return () => window.clearInterval(id);
  }, []);

  const firstName = useMemo(() => (profile?.name || "Admin").split(" ")[0], [profile?.name]);
  const fact = FUN_FACTS[factIndex];

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
      <div className="w-full space-y-5 sm:space-y-6">
        {/* HERO — greeting + illustration */}
        <section className="upload-panel relative overflow-hidden rounded-lg">
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            <div className="absolute -top-24 -left-16 h-72 w-72 rounded-full bg-[hsl(var(--upload-soft-strong))] blur-3xl opacity-70" />
            <div className="absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-[hsl(var(--upload-accent)/0.14)] blur-3xl" />
          </div>

          <div className="relative grid items-center gap-4 md:grid-cols-[minmax(0,1.05fr)_minmax(300px,0.95fr)] md:gap-6 lg:gap-10">
            <div className="order-2 min-w-0 p-5 sm:p-7 md:order-1 lg:p-10">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-accent))]">
                <Sparkles className="h-3 w-3" /> Dashboard
              </span>
              <h1 className="mt-4 font-serif text-[28px] font-semibold leading-[1.05] tracking-tight text-[hsl(var(--upload-ink))] sm:text-[38px] lg:text-[46px]">
                Hey, <span className="text-[hsl(var(--upload-accent))]">{firstName}</span>.
              </h1>
              <p className="mt-3 max-w-md text-sm text-[hsl(var(--upload-muted))] sm:text-[15px]">
                One calm place for every arrangement. Move fast, stay fair.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-6">
                <Link
                  to="/admin/arrango-gen"
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-[hsl(var(--upload-ink))] px-5 text-sm font-semibold text-[hsl(var(--upload-on-dark))] shadow-lg shadow-[hsl(var(--upload-ink)/0.15)] transition hover:opacity-95"
                >
                  <Sparkles className="h-4 w-4" /> Generate
                </Link>
                <Link
                  to="/admin/upload"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[hsl(var(--upload-border-strong))] bg-white px-5 text-sm font-semibold text-[hsl(var(--upload-ink))] transition hover:bg-[hsl(var(--upload-soft))]"
                >
                  <UploadIcon className="h-4 w-4" /> Upload
                </Link>
              </div>
            </div>

            <div className="relative order-1 flex items-center justify-center md:order-2 md:justify-end">
              <img
                src={dashHero.url}
                alt="Admin at work"
                className="h-52 w-auto max-w-full select-none object-contain sm:h-64 md:h-[300px] lg:h-[360px] xl:h-[400px]"
                draggable={false}
              />
            </div>
          </div>
        </section>

        {/* STATS */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <StatTile label="Total" value={stats.total} icon={<FileText className="h-4 w-4" />} tint="soft" />
          <StatTile label="Active" value={stats.active} icon={<Radio className="h-4 w-4" />} tint="accent" />
          <StatTile label="Admins" value={stats.admins} icon={<Users className="h-4 w-4" />} tint="ink" />
        </section>

        {/* ACTIVE + QUICK GEN */}
        <section className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* Active arrangement */}
          <div className="upload-panel relative overflow-hidden rounded-lg">
            <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_minmax(160px,180px)]">
              <div className="p-5 sm:p-6">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-muted))]">
                  <span className="relative flex h-2 w-2">
                    {latest && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(var(--upload-accent))] opacity-60" />
                    )}
                    <span className={`relative inline-flex h-2 w-2 rounded-full ${latest ? "bg-[hsl(var(--upload-accent))]" : "bg-[hsl(var(--upload-border-strong))]"}`} />
                  </span>
                  Currently live
                </div>
                {latest ? (
                  <>
                    <h2 className="mt-3 font-serif text-2xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-[28px]">
                      {latest.title}
                    </h2>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[hsl(var(--upload-muted))]">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="mt-3 font-serif text-2xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-[28px]">
                      Nothing live yet
                    </h2>
                    <p className="mt-2 text-sm text-[hsl(var(--upload-muted))]">
                      Publish an arrangement to see it here.
                    </p>
                  </>
                )}
                <div className="mt-5 flex flex-wrap gap-2">
                  <Link
                    to="/admin/arrangements"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[hsl(var(--upload-border-strong))] bg-white px-3.5 text-xs font-semibold text-[hsl(var(--upload-ink))] transition hover:bg-[hsl(var(--upload-soft))]"
                  >
                    Manage <ArrowRight className="h-3 w-3" />
                  </Link>
                  <Link
                    to="/admin/upload"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[hsl(var(--upload-accent))] px-3.5 text-xs font-semibold text-white transition hover:opacity-95"
                  >
                    <UploadIcon className="h-3 w-3" /> New
                  </Link>
                </div>
              </div>
              <div className="relative hidden overflow-hidden border-l border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] sm:block">
                <img
                  src={dashTime.url}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover object-center"
                  draggable={false}
                />
              </div>
            </div>
          </div>

          {/* Quick Arrango Gen card */}
          <Link
            to="/admin/arrango-gen"
            className="upload-panel group relative flex items-center gap-4 overflow-hidden rounded-lg p-5 transition hover:border-[hsl(var(--upload-accent)/0.5)] sm:p-6"
          >
            <div className="relative z-10 min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-accent))]">Arrango Gen</p>
              <h3 className="mt-2 font-serif text-xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-2xl">
                Auto-build today's arrangement
              </h3>
              <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--upload-accent))]">
                Open <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
              </span>
            </div>
            <img
              src={dashArrango.url}
              alt=""
              aria-hidden
              className="relative z-10 h-28 w-28 shrink-0 select-none object-contain sm:h-32 sm:w-32 lg:h-36 lg:w-36"
              draggable={false}
            />
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[hsl(var(--upload-soft-strong))] blur-2xl" aria-hidden />
          </Link>
        </section>

        {/* FUN FACT STRIP */}
        <section className="relative overflow-hidden rounded-lg border border-[hsl(var(--upload-border))] bg-[linear-gradient(115deg,hsl(var(--upload-soft))_0%,hsl(var(--upload-panel))_60%,hsl(var(--upload-soft-strong))_100%)]">
          <div className="flex items-center gap-4 p-4 sm:gap-5 sm:p-5">
            <img
              src={dashSearch.url}
              alt=""
              aria-hidden
              className="hidden h-24 w-auto shrink-0 select-none object-contain sm:block sm:h-28 lg:h-32"
              draggable={false}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-accent))]">
                <Lightbulb className="h-3 w-3" /> Did you know
              </div>
              <p key={factIndex} className="mt-1.5 animate-in fade-in slide-in-from-bottom-1 duration-500 font-serif text-[15px] italic leading-snug text-[hsl(var(--upload-ink))] sm:text-[17px]">
                {fact}
              </p>
              <div className="mt-2.5 flex gap-1">
                {FUN_FACTS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1 rounded-full transition-all ${i === factIndex ? "w-6 bg-[hsl(var(--upload-accent))]" : "w-1.5 bg-[hsl(var(--upload-border-strong))]"}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* TWO-UP: Team + Collab */}
        <section className="grid gap-4 sm:gap-5 md:grid-cols-2">
          <Link
            to="/admin/admins"
            className="upload-panel group relative overflow-hidden rounded-lg p-5 transition hover:border-[hsl(var(--upload-accent)/0.5)] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-muted))]">Your team</p>
                <h3 className="mt-2 font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">
                  Manage admins
                </h3>
              </div>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))] transition group-hover:bg-[hsl(var(--upload-accent))] group-hover:text-white">
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
            <img
              src={dashTeam.url}
              alt=""
              aria-hidden
              className="mt-3 h-40 w-full select-none object-contain object-center sm:h-44"
              draggable={false}
            />
          </Link>

          <Link
            to="/admin/arrangements"
            className="upload-panel group relative overflow-hidden rounded-lg p-5 transition hover:border-[hsl(var(--upload-accent)/0.5)] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-muted))]">Together</p>
                <h3 className="mt-2 font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">
                  All arrangements
                </h3>
              </div>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))] transition group-hover:bg-[hsl(var(--upload-accent))] group-hover:text-white">
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
            <img
              src={dashCollab.url}
              alt=""
              aria-hidden
              className="mt-3 h-40 w-full select-none object-contain object-center sm:h-44"
              draggable={false}
            />
          </Link>
        </section>
      </div>
      </div>
    </AdminLayout>
  );
}

function StatTile({ label, value, icon, tint }: { label: string; value: number; icon: React.ReactNode; tint: "soft" | "accent" | "ink" }) {
  const styles = {
    soft: {
      wrap: "bg-white border-[hsl(var(--upload-border))]",
      icon: "bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))]",
      value: "text-[hsl(var(--upload-ink))]",
    },
    accent: {
      wrap: "bg-[linear-gradient(160deg,hsl(var(--upload-soft))_0%,hsl(var(--upload-soft-strong))_100%)] border-[hsl(var(--upload-border-strong))]",
      icon: "bg-white text-[hsl(var(--upload-accent))]",
      value: "text-[hsl(var(--upload-accent))]",
    },
    ink: {
      wrap: "bg-[hsl(var(--upload-ink))] border-[hsl(var(--upload-ink))]",
      icon: "bg-[hsl(var(--upload-on-dark)/0.14)] text-[hsl(var(--upload-on-dark))]",
      value: "text-[hsl(var(--upload-on-dark))]",
    },
  }[tint];
  const labelColor = tint === "ink" ? "text-[hsl(var(--upload-on-dark)/0.7)]" : "text-[hsl(var(--upload-muted))]";
  return (
    <div className={`relative overflow-hidden rounded-lg border px-3 py-3.5 sm:px-5 sm:py-5 ${styles.wrap}`}>
      <div className="flex items-center justify-between gap-2">
        <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${labelColor}`}>{label}</p>
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${styles.icon}`}>{icon}</span>
      </div>
      <p className={`mt-3 font-serif text-[28px] font-semibold leading-none tabular-nums sm:text-[38px] ${styles.value}`}>
        {value}
      </p>
    </div>
  );
}
