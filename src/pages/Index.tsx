import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import combinedLogo from "@/assets/kvs-pmshri-combined.png";
import studentCardAsset from "@/assets/student-card.png.asset.json";
import adminCardAsset from "@/assets/admin-card.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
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

          <div className="grid sm:grid-cols-2 gap-5 sm:gap-6 lg:gap-7 max-w-5xl xl:max-w-6xl mx-auto mt-10 sm:mt-14">
            <div className="animate-fade-up" style={{ animationDelay: "240ms" }}>
              <RoleCard
                to="/student"
                title="STUDENT"
                subtitle="View today's arrangement"
                image={assetUrl(studentCardAsset)}
                accent="from-[#3b5bdb] to-[#6b8afd]"
                ring="ring-[#3b5bdb]/25"
              />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard
                to="/auth"
                title="ADMIN"
                subtitle="Manage & publish arrangements"
                image={assetUrl(adminCardAsset)}
                accent="from-[#c0392b] to-[#e85a4a]"
                ring="ring-[#c0392b]/25"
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
  to,
  title,
  subtitle,
  image,
  accent,
  ring,
}: {
  to: string;
  title: string;
  subtitle: string;
  image: string;
  accent: string;
  ring: string;
}) {
  return (
    <Link
      to={to}
      aria-label={title}
      className={`group relative block overflow-hidden rounded-2xl bg-card border border-border/70 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.15)] transition-all duration-500 ease-out hover:-translate-y-1 hover:shadow-[0_2px_4px_rgba(15,23,42,0.06),0_20px_48px_-16px_rgba(15,23,42,0.28)] hover:ring-2 hover:${ring} focus-ring`}
    >
      {/* Image fills the card */}
      <div className="relative aspect-[4/5] sm:aspect-[4/5] overflow-hidden">
        <img
          src={image}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[900ms] ease-out group-hover:scale-[1.045]"
          draggable={false}
          fetchPriority="high"
          decoding="async"
        />
        <div className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${accent} opacity-0 group-hover:opacity-[0.08] transition-opacity duration-500`} />
        <span className="absolute bottom-4 right-4 sm:bottom-5 sm:right-5 inline-flex items-center justify-center h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-background/90 backdrop-blur text-foreground shadow-md transition-all duration-300 group-hover:bg-primary group-hover:text-primary-foreground group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
          <ArrowUpRight className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        </span>
      </div>
    </Link>
  );
}

export default Index;
