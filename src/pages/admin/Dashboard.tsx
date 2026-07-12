import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { FileText, Users, CheckCircle2, ArrowRight, Sparkles, Upload as UploadIcon } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly } from "@/lib/utils";
import heroArt from "@/assets/dashboard-125.png.asset.json";
import activeArt from "@/assets/dashboard-129.png.asset.json";
import emptyArt from "@/assets/dashboard-130.png.asset.json";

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
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px] space-y-4 sm:space-y-6">

          {/* HERO */}
          <section className="upload-hero relative h-[220px] overflow-hidden rounded-lg sm:h-[290px] lg:h-[340px]">
            <img
              src={heroArt.url}
              alt="Team managing schedules"
              className="absolute inset-0 h-full w-full object-cover object-[70%_50%] sm:object-[60%_50%]"
              draggable={false}
              loading="eager"
              decoding="async"
            />
            <div className="upload-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full flex-col justify-end p-5 sm:p-8 lg:p-10">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[hsl(var(--upload-on-dark))/0.75] sm:mb-3">
                Dashboard
              </p>
              <h1 className="max-w-[14ch] font-serif text-[32px] font-semibold leading-[0.98] text-[hsl(var(--upload-on-dark))] sm:text-[48px] lg:text-[56px]">
                Hello, {firstName}.
              </h1>
            </div>
          </section>

          {/* STATS */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <StatCard label="Total arrangements" hint="All time" value={stats.total} icon={<FileText className="h-[18px] w-[18px]" />} tone="accent" />
            <StatCard label="Currently active" hint="Live now" value={stats.active} icon={<CheckCircle2 className="h-[18px] w-[18px]" />} tone="success" />
            <StatCard label="Administrators" hint="Team members" value={stats.admins} icon={<Users className="h-[18px] w-[18px]" />} tone="muted" />
          </section>

          {/* MAIN GRID */}
          <section className="grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
            {/* Active arrangement */}
            <div className="upload-panel overflow-hidden rounded-lg">
              <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(220px,280px)]">
                <div className="p-5 sm:p-7 lg:p-8">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))]">
                      <Sparkles className="h-[18px] w-[18px]" />
                    </span>
                    <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Active arrangement</h2>
                  </div>

                  {latest ? (
                    <div className="rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] p-4 sm:p-5">
                      <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))] sm:text-xl">{latest.title}</p>
                      <p className="mt-1 text-xs text-[hsl(var(--upload-muted))] sm:text-sm">
                        {format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-field))] p-4 sm:p-5">
                      <p className="text-sm text-[hsl(var(--upload-muted))]">Nothing active yet.</p>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button asChild className="upload-submit h-11 rounded-lg px-5 text-sm font-semibold">
                      <Link to="/admin/upload"><UploadIcon className="h-4 w-4" /> Upload</Link>
                    </Button>
                    <Link
                      to="/admin/arrangements"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[hsl(var(--upload-accent))] hover:underline"
                    >
                      View all <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="relative hidden min-h-[220px] bg-[hsl(var(--upload-soft))] sm:block">
                  <img
                    src={activeArt.url}
                    alt=""
                    className="absolute inset-0 h-full w-full object-contain p-4"
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              </div>
            </div>

            {/* Generate CTA aside */}
            <aside className="upload-panel overflow-hidden rounded-lg">
              <div className="relative h-[180px] overflow-hidden bg-[hsl(var(--upload-soft))] sm:h-[210px]">
                <img
                  src={emptyArt.url}
                  alt="Assistant helping with arrangements"
                  className="h-full w-full object-contain p-3"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="p-5 sm:p-6">
                <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Generate</h2>
                <p className="mt-2 text-sm text-[hsl(var(--upload-muted))]">Auto-build today's arrangement.</p>
                <Button asChild className="upload-submit mt-4 h-11 w-full rounded-lg text-sm font-semibold">
                  <Link to="/admin/arrango-gen"><Sparkles className="h-4 w-4" /> Open ArrangoGen</Link>
                </Button>
              </div>
            </aside>
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}

function StatCard({ label, hint, value, icon, tone }: {
  label: string; hint: string; value: number; icon: React.ReactNode;
  tone: "accent" | "success" | "muted";
}) {
  const dot =
    tone === "success" ? "bg-emerald-500" :
    tone === "muted" ? "bg-[hsl(var(--upload-muted))]" :
    "bg-[hsl(var(--upload-accent))]";
  return (
    <div className="upload-panel group relative overflow-hidden rounded-xl p-5 transition sm:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[hsl(var(--upload-soft))] opacity-70"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[hsl(var(--upload-muted))]">
              {label}
            </p>
          </div>
          <p className="mt-4 font-serif text-[40px] font-semibold leading-none tabular-nums text-[hsl(var(--upload-ink))] sm:text-[48px]">
            {value}
          </p>
          <p className="mt-2 text-[12px] text-[hsl(var(--upload-muted))]">{hint}</p>
        </div>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))] ring-1 ring-[hsl(var(--upload-border))]">
          {icon}
        </span>
      </div>
    </div>
  );
}
