import { Link } from "react-router-dom";
import { GraduationCap, ShieldCheck, ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import combinedLogo from "@/assets/kvs-pmshri-combined.png";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
  useDocumentTitle("");
  return (
    <div className="min-h-dvh flex flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 dotted-bg flex items-center">
        <section className="container py-10 sm:py-16 w-full">
          <div className="flex flex-col items-center text-center max-w-3xl mx-auto">
            <img
              src={combinedLogo}
              alt="Kendriya Vidyalaya Sangathan · PM SHRI"
              className="h-24 sm:h-28 lg:h-32 w-auto object-contain mb-6 animate-scale-in select-none no-save"
              draggable={false}
              fetchPriority="high"
              decoding="async"
            />
            <h1
              className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight text-foreground mb-3 animate-fade-up"
              style={{ animationDelay: "80ms" }}
            >
              PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt — Shift II
            </h1>
            <p
              className="text-[11px] sm:text-xs uppercase tracking-[0.22em] text-primary font-semibold animate-fade-up"
              style={{ animationDelay: "120ms" }}
            >
              Delhi Cantt · Shift II
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 sm:gap-6 max-w-3xl mx-auto mt-10 sm:mt-14">
            <div className="animate-fade-up" style={{ animationDelay: "240ms" }}>
              <RoleCard
                to="/student"
                icon={<GraduationCap className="h-5 w-5" />}
                title="STUDENT"
              />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard
                to="/auth"
                icon={<ShieldCheck className="h-5 w-5" />}
                title="ADMIN"
              />
            </div>
          </div>

          <section
            aria-label="About KVS Arrango"
            className="max-w-2xl mx-auto mt-16 sm:mt-20 text-center text-muted-foreground"
          >
            <h2 className="font-serif text-base sm:text-lg font-semibold text-foreground/80 mb-3">
              KVS Arrango — Official Arrangement Portal
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed mb-3">
              KVS Arrango is the official daily teacher arrangement portal for{" "}
              <strong className="font-medium text-foreground/80">PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantonment, Shift II</strong>.
              Teachers, students, and parents can access today's arrangement sheet, substitute duty assignments, and class schedules published by the school administration.
            </p>
            <p className="text-[11px] sm:text-xs leading-relaxed">
              This portal is maintained by{" "}
              <strong className="font-medium text-foreground/80">Kendriya Vidyalaya Sangathan (KVS)</strong> — an autonomous body under the Ministry of Education, Government of India. Also known as KVS Arrangement Portal, Arrango Portal, KV Arrango, and KVS Daily Arrangement.
            </p>
          </section>
        </section>
      </main>
      <SiteFooter home />
    </div>
  );
};

function RoleCard({
  to, icon, title,
}: { to: string; icon: React.ReactNode; title: string }) {
  return (
    <Link
      to={to}
      className="group institutional-card aura-hover relative p-6 sm:p-7 focus-ring block"
      aria-label={title}
    >
      <div className="flex items-center justify-between mb-7 sm:mb-9">
        <div className="inline-flex items-center justify-center h-11 w-11 rounded-lg bg-primary-soft text-primary transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-[1.04]">
          {icon}
        </div>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground group-hover:scale-110" />
      </div>
      <h2 className="font-serif text-xl sm:text-2xl font-semibold tracking-[0.2em]">
        {title}
      </h2>
    </Link>
  );
}

export default Index;
