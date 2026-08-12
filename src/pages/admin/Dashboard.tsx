import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { assetUrl } from "@/lib/assetUrl";
import { parseDateOnly } from "@/lib/utils";
import heroArt from "@/assets/dashboard-147.png.asset.json";
import calendarArt from "@/assets/dashboard-145.png.asset.json";
import teamArt from "@/assets/dashboard-146.png.asset.json";
import overviewArt from "@/assets/dashboard-148.png.asset.json";
import arrangoArt from "@/assets/dashboard-149.png.asset.json";
import assistantArt from "@/assets/dashboard-150.png.asset.json";
import uploadArt from "@/assets/dashboard-151.png.asset.json";
import tutorialIllo from "@/assets/tutorial-puzzle.png.asset.json";
import { PlayCircle } from "lucide-react";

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

  const firstName = (profile?.name || "Administration").split(" ")[0];

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px] space-y-4 sm:space-y-6">

          {/* HERO */}
          <section className="upload-hero relative h-[220px] overflow-hidden rounded-lg sm:h-[290px] lg:h-[340px]">
            <img
              src={assetUrl(heroArt)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[62%_50%] sm:object-center"
              draggable={false}
              loading="eager"
              decoding="async"
              // @ts-expect-error fetchpriority is a valid HTML attribute
              fetchpriority="high"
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

          {/* TUTORIAL CARD */}
          <aside className="m3-card overflow-hidden transition-all">
            <div className="relative h-[280px] overflow-hidden bg-[hsl(var(--upload-soft))] sm:h-[320px] border-b-2 border-black">
              <img src={assetUrl(tutorialIllo)} alt="" className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4" draggable={false} loading="lazy" decoding="async" />
            </div>
            <div className="p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-bold text-black sm:text-3xl">Administration walkthrough</h2>
              <Button asChild className="mt-6 h-12 w-full border-2 border-black bg-white text-black hover:bg-black hover:text-white transition-colors rounded-none font-black uppercase tracking-widest shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none active:translate-x-0.5 active:translate-y-0.5">
                <Link to="/admin/tutorial"><PlayCircle className="h-4 w-4 mr-1.5" />Watch tutorial</Link>
              </Button>
            </div>
          </aside>


          <section className="upload-panel relative overflow-hidden rounded-lg">
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.9fr)]">
              <div className="flex flex-col justify-between p-5 sm:p-7 lg:p-8">
                <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Overview</h2>
                <div className="mt-8 grid grid-cols-3 divide-x divide-[hsl(var(--upload-border))] sm:mt-10">
                  <div className="pr-3 sm:pr-5">
                    <p className="font-serif text-[36px] font-semibold leading-none text-[hsl(var(--upload-ink))] tabular-nums sm:text-[48px]">{stats.total}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">Total</p>
                  </div>
                  <div className="px-3 sm:px-5">
                    <p className="font-serif text-[36px] font-semibold leading-none text-[hsl(var(--upload-accent))] tabular-nums sm:text-[48px]">{stats.active}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">Active</p>
                  </div>
                  <div className="pl-3 sm:pl-5">
                    <p className="font-serif text-[36px] font-semibold leading-none text-[hsl(var(--upload-ink))] tabular-nums sm:text-[48px]">{stats.admins}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">Administration</p>
                  </div>
                </div>
              </div>

              <div className="relative h-[280px] overflow-hidden border-t border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] sm:h-[360px] lg:h-auto lg:min-h-[380px] lg:border-l lg:border-t-0">
                <img
                  src={assetUrl(overviewArt)}
                  alt=""
                  className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            </div>
          </section>

          {/* GENERATE */}
          <aside className="m3-card overflow-hidden transition-all">
            <div className="relative h-[280px] overflow-hidden bg-[hsl(var(--upload-soft))] sm:h-[320px] border-b-2 border-black">
              <img src={assetUrl(arrangoArt)} alt="" className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4" draggable={false} loading="lazy" decoding="async" />
            </div>
            <div className="p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-bold text-black sm:text-3xl">Generate</h2>
              <Button asChild className="mt-6 h-12 w-full border-2 border-black bg-white text-black hover:bg-black hover:text-white transition-colors rounded-none font-black uppercase tracking-widest shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-none active:translate-x-0.5 active:translate-y-0.5">
                <Link to="/admin/arrango-gen">Open ArrangoGen</Link>
              </Button>
            </div>
          </aside>

          {/* UPLOAD + ADMINISTRATION */}
          <section className="grid gap-6 sm:gap-8 lg:grid-cols-2">
            <Link to="/admin/upload" className="m3-card group overflow-hidden transition-all">
              <div className="relative h-[260px] overflow-hidden bg-[hsl(var(--upload-soft))] sm:h-[320px] lg:h-[360px] border-b-2 border-black">
                <img src={assetUrl(uploadArt)} alt="" className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4" draggable={false} loading="lazy" decoding="async" />
              </div>
              <div className="flex items-center justify-between p-6 sm:p-8">
                <h3 className="font-serif text-2xl font-bold text-black sm:text-3xl">Upload</h3>
                <span className="text-sm font-black uppercase tracking-widest text-black group-hover:translate-x-1 transition-transform">Open →</span>
              </div>
            </Link>

            <Link to="/admin/admins" className="m3-card group overflow-hidden transition-all">
              <div className="relative h-[260px] overflow-hidden bg-[hsl(var(--upload-soft))] sm:h-[320px] lg:h-[360px] border-b-2 border-black">
                <img src={assetUrl(teamArt)} alt="" className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4" draggable={false} loading="lazy" decoding="async" />
              </div>
              <div className="flex items-center justify-between p-6 sm:p-8">
                <h3 className="font-serif text-2xl font-bold text-black sm:text-3xl">Administration</h3>
                <span className="text-sm font-black uppercase tracking-widest text-black group-hover:translate-x-1 transition-transform">Open →</span>
              </div>
            </Link>
          </section>

          {/* ACTIVE */}
          <section className="upload-panel overflow-hidden rounded-lg">
            <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(260px,340px)]">
              <div className="p-5 sm:p-7 lg:p-8">
                <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Active</h2>

                <div className="mt-5">
                  {latest ? (
                    <div className="rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] p-4 sm:p-5">
                      <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))] sm:text-xl">{latest.title}</p>
                      <p className="mt-1 text-xs text-[hsl(var(--upload-muted))] sm:text-sm">
                        {format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-field))] p-4 sm:p-5">
                      <p className="text-sm text-[hsl(var(--upload-muted))]">Nothing active.</p>
                    </div>
                  )}
                </div>

                <div className="mt-5">
                  <Link to="/admin/arrangements" className="text-sm font-semibold text-[hsl(var(--upload-accent))] hover:underline">
                    View all →
                  </Link>
                </div>
              </div>

              <div className="relative h-[260px] bg-[hsl(var(--upload-soft))] sm:h-auto sm:min-h-[320px]">
                <img src={assetUrl(calendarArt)} alt="" className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4" draggable={false} loading="lazy" decoding="async" />
              </div>
            </div>
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}
