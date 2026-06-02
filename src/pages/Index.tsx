import { Link } from "react-router-dom";
import { BookOpen, KeyRound, ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import pmshriLogo from "@/assets/pmshri-logo.jpg";

const Index = () => {
  return (
    <div className="min-h-dvh flex flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 dotted-bg flex items-center">
        <section className="container py-8 sm:py-12 w-full">
          <div className="flex flex-col items-center text-center max-w-3xl mx-auto">
            <div className="flex items-center justify-center gap-5 sm:gap-8 mb-5 animate-scale-in">
              <img
                src={kvsLogo}
                alt="Kendriya Vidyalaya Sangathan"
                className="h-20 sm:h-28 w-auto object-contain"
                draggable={false}
              />
              <div className="h-16 sm:h-24 w-px bg-border" />
              <img
                src={pmshriLogo}
                alt="PM SHRI"
                className="h-20 sm:h-28 w-auto object-contain"
                draggable={false}
              />
            </div>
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

          <div className="grid sm:grid-cols-2 gap-3 sm:gap-5 max-w-3xl mx-auto mt-8 sm:mt-12">
            <div className="animate-fade-up" style={{ animationDelay: "240ms" }}>
              <RoleCard to="/student" icon={<BookOpen className="h-5 w-5" />} title="STUDENT" description="View today's arrangement" tone="accent" />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard to="/auth" icon={<KeyRound className="h-5 w-5" />} title="ADMIN" description="Manage and publish" tone="primary" />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter home />
    </div>
  );
};

function RoleCard({
  to, icon, title, description, tone,
}: { to: string; icon: React.ReactNode; title: string; description: string; tone: "primary" | "accent" }) {
  const iconBg = tone === "primary" ? "bg-primary-soft text-primary" : "bg-accent-soft text-accent";
  return (
    <Link
      to={to}
      className="group institutional-card relative p-5 sm:p-6 lift press focus-ring block"
      aria-label={title}
    >
      <div className="flex items-center justify-between mb-6 sm:mb-8">
        <div className={`inline-flex items-center justify-center h-10 w-10 sm:h-11 sm:w-11 rounded-lg ${iconBg}`}>
          {icon}
        </div>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
      </div>
      <h2 className="font-serif text-xl sm:text-2xl font-semibold tracking-[0.2em] mb-1">
        {title}
      </h2>
      <p className="text-xs sm:text-sm text-muted-foreground">{description}</p>
    </Link>
  );
}

export default Index;
