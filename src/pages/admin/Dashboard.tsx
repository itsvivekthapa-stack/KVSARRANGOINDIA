import { Link } from "react-router-dom";
import { 
  MonitorUp, 
  LayoutGrid, 
  Sparkles
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { parseDateOnly } from "@/lib/utils";
import { AdminLayout } from "@/components/AdminLayout";
import { assetUrl } from "@/lib/assetUrl";
import uploadArt from "@/assets/upload-checklist.png.asset.json";
import calendarArt from "@/assets/arrangements-calendar.png.asset.json";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

export default function AdminDashboard() {
  useDocumentTitle("Dashboard");
  
  const { data: latest } = useQuery({
    queryKey: ["latest-arrangement"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("arrangements")
        .select("*")
        .order("arrangement_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return null;
      return data;
    },
  });

  return (
    <AdminLayout>
      <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[hsl(var(--upload-bg))] px-4 py-8 sm:px-8 sm:py-12 lg:px-12 lg:py-16">
        <div className="mx-auto max-w-7xl space-y-12 sm:space-y-16">
          
          <header className="relative flex flex-col items-start gap-8 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-center gap-6">
              <h1 className="max-w-[14ch] font-serif text-[32px] font-semibold leading-[0.98] text-[hsl(var(--upload-on-dark))] sm:text-[48px] lg:text-[56px]">
                Arrango.
              </h1>
            </div>
          </header>

          <section className="m3-card overflow-hidden bg-white border-2 border-black shadow-[4px_4px_0px_0px_rgba(103,80,164,1)]">
            <div className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EADDFF] border-2 border-black text-[#6750A4] shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                <Sparkles className="h-7 w-7" />
              </div>
              <div className="text-center sm:text-left space-y-1">
                <h2 className="font-serif text-xl font-bold text-[#1D192B] sm:text-2xl">Arrango Bridge Active</h2>
                <p className="text-sm text-[#49454F] leading-relaxed font-medium">
                  Operating in limited service mode. All school data is safe in Arrango Cloud Bit-Lockers and will be fully restored soon.
                </p>
              </div>
            </div>
          </section>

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

            <Link to="/admin/arrangements" className="m3-card group overflow-hidden transition-all">
              <div className="relative h-[260px] overflow-hidden bg-[hsl(var(--upload-soft))] sm:h-[320px] lg:h-[360px] border-b-2 border-black">
                <img src={assetUrl(calendarArt)} alt="" className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4" draggable={false} loading="lazy" decoding="async" />
              </div>
              <div className="flex items-center justify-between p-6 sm:p-8">
                <h3 className="font-serif text-2xl font-bold text-black sm:text-3xl">Manage</h3>
                <span className="text-sm font-black uppercase tracking-widest text-black group-hover:translate-x-1 transition-transform">Open →</span>
              </div>
            </Link>
          </section>

          {latest && (
            <section className="m3-card p-6 sm:p-8 space-y-4">
               <h2 className="font-serif text-xl font-bold text-black">Active Arrangement</h2>
               <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-white border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <div>
                    <p className="font-serif text-lg font-bold text-black">{latest.title}</p>
                    <p className="text-xs font-bold uppercase tracking-widest text-black/60">
                      {format(parseDateOnly(latest.arrangement_date), "EEEE, d MMMM yyyy")}
                    </p>
                  </div>
                  <Link to="/admin/arrangements" className="text-xs font-black uppercase tracking-widest px-4 py-2 border-2 border-black hover:bg-black hover:text-white transition-colors">
                    View
                  </Link>
               </div>
            </section>
          )}

        </div>
      </div>
    </AdminLayout>
  );
}
