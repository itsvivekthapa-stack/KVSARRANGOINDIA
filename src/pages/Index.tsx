import { Link } from "react-router-dom";
import { BookOpen, KeyRound, ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import pmshriLogo from "@/assets/pmshri-logo.jpg";

const Index = () => {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 dotted-bg">
        <section className="container py-12 sm:py-16 lg:py-24 3xl:py-32">
          {/* Hero */}
          <div className="flex flex-col items-center text-center max-w-3xl 3xl:max-w-5xl mx-auto">
            <div className="flex items-center gap-5 sm:gap-7 mb-7 animate-scale-in">
              <img
                src={kvsLogo}
                alt="Kendriya Vidyalaya Sangathan emblem"
                className="h-20 w-20 sm:h-24 sm:w-24 lg:h-28 lg:w-28 3xl:h-36 3xl:w-36 object-contain"
                draggable={false}
              />
              <div className="h-14 sm:h-16 lg:h-20 w-px bg-border" />
              <img
                src={pmshriLogo}
                alt="PM SHRI Schools for Rising India"
                className="h-20 w-20 sm:h-24 sm:w-24 lg:h-28 lg:w-28 3xl:h-36 3xl:w-36 object-contain"
                draggable={false}
              />
            </div>
            <p
              className="text-[10px] sm:text-xs 3xl:text-sm uppercase tracking-[0.28em] text-primary font-semibold mb-4 animate-fade-up"
              style={{ animationDelay: "80ms" }}
            >
              PM SHRI Kendriya Vidyalaya No. 2
            </p>
            <h1
              className="font-serif text-4xl sm:text-5xl lg:text-6xl 3xl:text-7xl font-semibold leading-[1.05] animate-fade-up"
              style={{ animationDelay: "140ms" }}
            >
              KVS Arrangement
            </h1>
            <div className="gold-rule w-24 mt-5 animate-fade-up" style={{ animationDelay: "220ms" }} />
          </div>

          {/* Role cards */}
          <div className="grid sm:grid-cols-2 gap-4 sm:gap-6 max-w-4xl 3xl:max-w-6xl mx-auto mt-12 sm:mt-16">
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard
                to="/student"
                icon={<BookOpen className="h-6 w-6" />}
                title="STUDENT"
                tone="accent"
              />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "380ms" }}>
              <RoleCard
                to="/auth"
                icon={<KeyRound className="h-6 w-6" />}
                title="ADMIN"
                tone="primary"
              />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
};

function RoleCard({
  to,
  icon,
  title,
  tone,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  tone: "primary" | "accent";
}) {
  const iconBg =
    tone === "primary"
      ? "bg-primary-soft text-primary"
      : "bg-accent-soft text-accent";
  return (
    <Link
      to={to}
      className="group institutional-card relative p-7 sm:p-9 lift press focus-ring block h-44 sm:h-56"
      aria-label={title}
    >
      <div className="flex items-start justify-between">
        <div className={`inline-flex items-center justify-center h-12 w-12 rounded-xl ${iconBg}`}>
          {icon}
        </div>
        <ArrowUpRight className="h-5 w-5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
      </div>
      <h2 className="absolute bottom-7 left-7 sm:bottom-9 sm:left-9 font-serif text-3xl sm:text-4xl font-semibold tracking-[0.22em]">
        {title}
      </h2>
    </Link>
  );
}

export default Index;
