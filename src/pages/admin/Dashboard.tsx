import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, FileText, LayoutGrid, Radio, Sparkles, Upload as UploadIcon, Users } from "lucide-react";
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
    setStats({
      total: total ?? 0,
      active: active ?? 0,
      admins: new Set((roleRows ?? []).map((row: any) => row.user_id)).size,
    });
    setLatest(latestRow as { title: string; arrangement_date: string } | null);
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);
  useArrangementsRealtime(load);

  const firstName = useMemo(() => (profile?.name || "Admin").split(" ")[0], [profile?.name]);
  const today = useMemo(() => format(new Date(), "EEEE, d MMMM"), []);

  return (
    <AdminLayout fullWidth>
      <div className="dashboard-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="dashboard-shell mx-auto w-full max-w-[1320px]">
          <section className="dashboard-hero" aria-labelledby="dashboard-title">
            <div className="dashboard-hero-copy">
              <div className="dashboard-date"><span className="dashboard-live-dot" aria-hidden />{today}</div>
              <h1 id="dashboard-title">Ready when<br />you are, <span>{firstName}.</span></h1>
              <div className="dashboard-hero-actions">
                <Link to="/admin/arrango-gen" className="dashboard-action dashboard-action-primary"><Sparkles aria-hidden />Generate</Link>
                <Link to="/admin/upload" className="dashboard-action dashboard-action-secondary"><UploadIcon aria-hidden />Upload</Link>
              </div>
            </div>
            <div className="dashboard-hero-art" aria-hidden>
              <img src={dashHero.url} alt="" draggable={false} decoding="async" />
            </div>
            <div className="dashboard-metrics" aria-label="Dashboard summary">
              <Metric icon={<FileText />} label="Arrangements" value={stats.total} />
              <Metric icon={<Radio />} label="Live now" value={stats.active} />
              <Metric icon={<Users />} label="Administrators" value={stats.admins} />
            </div>
          </section>

          <section className="dashboard-today" aria-labelledby="today-heading">
            <div className="dashboard-section-heading"><p>Today</p><h2 id="today-heading">Your arrangement desk</h2></div>
            <div className="dashboard-desk">
              <article className="dashboard-live">
                <div className="dashboard-live-copy">
                  <div className="dashboard-kicker"><span className={latest ? "is-active" : ""} aria-hidden />Currently live</div>
                  <h3>{latest?.title || "Nothing published yet"}</h3>
                  <p>{latest ? <><CalendarDays aria-hidden />{format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}</> : "Your next published arrangement will appear here."}</p>
                  <Link to="/admin/arrangements" className="dashboard-text-link">Open arrangements <ArrowUpRight aria-hidden /></Link>
                </div>
                <div className="dashboard-live-art" aria-hidden>
                  <img src={dashTime.url} alt="" draggable={false} loading="lazy" decoding="async" />
                </div>
              </article>
              <Link to="/admin/arrango-gen" className="dashboard-gen">
                <span className="dashboard-gen-arrow" aria-hidden><ArrowUpRight /></span>
                <div className="dashboard-gen-copy"><p>Arrango Gen</p><h3>Build today’s plan</h3></div>
                <img src={dashArrango.url} alt="" aria-hidden draggable={false} loading="lazy" decoding="async" />
              </Link>
            </div>
          </section>

          <section className="dashboard-places" aria-labelledby="places-heading">
            <div className="dashboard-section-heading dashboard-section-heading-row">
              <div><p>Quick access</p><h2 id="places-heading">Go where the work is</h2></div>
              <span>Three places. No clutter.</span>
            </div>
            <div className="dashboard-place-grid">
              <PlaceLink to="/admin/arrangements" index="01" title="Arrangements" icon={<LayoutGrid />} image={dashCollab.url} imageClass="dashboard-place-art-wide" />
              <PlaceLink to="/admin/admins" index="02" title="Your team" icon={<Users />} image={dashTeam.url} imageClass="dashboard-place-art-team" />
              <PlaceLink to="/admin/arrangements" index="03" title="Find a schedule" icon={<FileText />} image={dashSearch.url} imageClass="dashboard-place-art-search" />
            </div>
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return <div className="dashboard-metric"><span aria-hidden>{icon}</span><div><strong>{value}</strong><small>{label}</small></div></div>;
}

function PlaceLink({ to, index, title, icon, image, imageClass }: { to: string; index: string; title: string; icon: React.ReactNode; image: string; imageClass: string; }) {
  return (
    <Link to={to} className="dashboard-place">
      <div className="dashboard-place-top"><span>{index}</span><span aria-hidden>{icon}</span></div>
      <img className={imageClass} src={image} alt="" aria-hidden draggable={false} loading="lazy" decoding="async" />
      <div className="dashboard-place-bottom"><h3>{title}</h3><span aria-hidden><ArrowUpRight /></span></div>
    </Link>
  );
}