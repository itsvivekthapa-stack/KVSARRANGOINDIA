import { Link } from "react-router-dom";
import { BookOpen, KeyRound, ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import combinedLogo from "@/assets/kvs-pmshri-combined.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";

const Index = () => {
  return (
    <div className="min-h-dvh flex flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 dotted-bg">
        <section className="container py-8 sm:py-14 lg:py-20 3xl:py-28">
          <div className="flex flex-col items-center text-center max-w-3xl 3xl:max-w-5xl mx-auto">
            <img
              src={combinedLogo}
              alt="Kendriya Vidyalaya Sangathan and PM SHRI emblem"
              className="w-full max-w-[420px] sm:max-w-[520px] lg:max-w-[620px] 3xl:max-w-[760px] h-auto object-contain mb-6 animate-scale-in"
              draggable={false}
            />
            <p
              className="text-[10px] sm:text-xs 3xl:text-sm uppercase tracking-[0.22em] sm:tracking-[0.28em] text-primary font-semibold mb-3 sm:mb-4 px-2 animate-fade-up"
              style={{ animationDelay: "80ms" }}
            >
              PM SHRI KENDRIYA VIDYALAYA NO. 2 DELHI CANTT (SHIFT-II)
            </p>
            <div className="flex flex-col items-center animate-fade-up" style={{ animationDelay: "140ms" }}>
              <p className="font-serif text-base sm:text-lg text-muted-foreground italic mb-2">Welcome to</p>
              <img
                src={arrangoWordmark}
                alt="Arrango"
                className="h-12 sm:h-16 lg:h-20 3xl:h-24 w-auto object-contain"
                draggable={false}
              />
            </div>
            <div className="gold-rule w-24 mt-5 animate-fade-up" style={{ animationDelay: "220ms" }} />
          </div>

          <div className="grid sm:grid-cols-2 gap-3 sm:gap-6 max-w-4xl 3xl:max-w-6xl mx-auto mt-10 sm:mt-14">
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard to="/student" icon={<BookOpen className="h-6 w-6" />} title="STUDENT" tone="accent" />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "380ms" }}>
              <RoleCard to="/auth" icon={<KeyRound className="h-6 w-6" />} title="ADMIN" tone="primary" />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter home />
    </div>
  );
};

function RoleCard({
  to, icon, title, tone,
}: { to: string; icon: React.ReactNode; title: string; tone: "primary" | "accent" }) {
  const iconBg = tone === "primary" ? "bg-primary-soft text-primary" : "bg-accent-soft text-accent";
  return (
    <Link
      to={to}
      className="group institutional-card relative p-6 sm:p-9 lift press focus-ring block h-36 sm:h-56"
      aria-label={title}
    >
      <div className="flex items-start justify-between">
        <div className={`inline-flex items-center justify-center h-11 w-11 sm:h-12 sm:w-12 rounded-xl ${iconBg}`}>
          {icon}
        </div>
        <ArrowUpRight className="h-5 w-5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
      </div>
      <h2 className="absolute bottom-5 left-6 sm:bottom-9 sm:left-9 font-serif text-2xl sm:text-4xl font-semibold tracking-[0.22em]">
        {title}
      </h2>
    </Link>
  );
}

export default Index;

