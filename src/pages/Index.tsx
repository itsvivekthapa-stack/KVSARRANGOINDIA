import { Link } from "react-router-dom";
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
              className="w-[226px] sm:w-[286px] lg:w-[346px] h-auto object-contain mb-6 animate-scale-in select-none no-save"
              draggable={false}
              fetchPriority="high"
              decoding="async"
            />
            <h1
              className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight text-foreground mb-3 animate-fade-up"
              style={{ animationDelay: "80ms" }}
            >
              PM SHRI Kendriya Vidyalaya No. 2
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
                title="STUDENT"
                subtitle="View today's arrangement"
              />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard
                to="/auth"
                title="ADMINISTRATION"
                subtitle="Sign in to manage"
              />
            </div>
          </div>

          {/* SEO content — kept in DOM for crawlers, visually hidden to preserve the clean homepage layout */}
          <section aria-label="About KVS Arrango" className="sr-only">
            <h2>KVS Arrango — Official Arrangement Portal</h2>
            <p>
              KVS Arrango is the official daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantonment, Shift II. Teachers, students, and parents can access today's arrangement sheet, substitute duty assignments, and class schedules published by the school administration.
            </p>
            <p>
              This portal is maintained by Kendriya Vidyalaya Sangathan (KVS) — an autonomous body under the Ministry of Education, Government of India. Also known as KVS Arrangement Portal, Arrango Portal, KV Arrango, and KVS Daily Arrangement.
            </p>
          </section>
        </section>
      </main>
      <SiteFooter home />
    </div>
  );
};

function RoleCard({
  to, title, subtitle,
}: { to: string; title: string; subtitle: string }) {
  return (
    <Link
      to={to}
      className="group institutional-card aura-hover relative p-7 sm:p-9 focus-ring block text-center"
      aria-label={title}
    >
      <h2 className="font-serif text-lg sm:text-xl lg:text-2xl font-semibold tracking-[0.14em] sm:tracking-[0.18em] lg:tracking-[0.22em] text-foreground transition-colors duration-300 group-hover:text-primary whitespace-nowrap">
        {title}
      </h2>
      <p className="mt-3 text-xs sm:text-sm uppercase tracking-[0.18em] text-muted-foreground">
        {subtitle}
      </p>
      <p className="mt-5 text-[11px] sm:text-xs uppercase tracking-[0.32em] text-primary/80 font-semibold opacity-70 transition-opacity duration-300 group-hover:opacity-100">
        Enter
      </p>
    </Link>
  );
}

export default Index;
