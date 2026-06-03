import { Link } from "react-router-dom";
import { GraduationCap, ShieldCheck, ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import combinedLogo from "@/assets/kvs-pmshri.png.asset.json";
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
              src={combinedLogo.url}
              alt="Kendriya Vidyalaya Sangathan · PM SHRI"
              className="h-24 sm:h-32 lg:h-36 w-auto object-contain mb-6 animate-scale-in"
              draggable={false}
            />
            <h1
              className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight text-foreground mb-3 animate-fade-up"
              style={{ animationDelay: "80ms" }}
            >
              PM SHRI Kendriya Vidyalaya No. 2
            </h1>
            <p
              className="text-[11px] sm:text-xs uppercase tracking-[0.22em] text-primary font-semibold mb-2 animate-fade-up"
              style={{ animationDelay: "120ms" }}
            >
              Delhi Cantt · Shift II
            </p>
            <p
              className="text-sm sm:text-base text-muted-foreground animate-fade-up"
              style={{ animationDelay: "160ms" }}
            >
              Daily teacher arrangement portal
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 sm:gap-6 max-w-3xl mx-auto mt-10 sm:mt-14">
            <div className="animate-fade-up" style={{ animationDelay: "240ms" }}>
              <RoleCard
                to="/student"
                icon={<GraduationCap className="h-5 w-5" />}
                title="STUDENT"
                description="View today's arrangement"
              />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard
                to="/auth"
                icon={<ShieldCheck className="h-5 w-5" />}
                title="ADMIN"
                description="Manage and publish"
              />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter home />
    </div>
  );
};

function RoleCard({
  to, icon, title, description,
}: { to: string; icon: React.ReactNode; title: string; description: string }) {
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
      <h2 className="font-serif text-xl sm:text-2xl font-semibold tracking-[0.2em] mb-1">
        {title}
      </h2>
      <p className="text-xs sm:text-sm text-muted-foreground">{description}</p>
    </Link>
  );
}

export default Index;
