import { Link } from "react-router-dom";
import { GraduationCap, ShieldCheck, ArrowRight } from "lucide-react";
import { Brand } from "@/components/Brand";
import { SiteFooter } from "@/components/SiteFooter";
import logo from "@/assets/kvs-logo.png";

const Index = () => {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-background via-background to-primary-soft/30">
      <main className="flex-1 container py-10 sm:py-16 lg:py-20 animate-fade-in">
        {/* Hero */}
        <div className="flex flex-col items-center text-center max-w-3xl mx-auto">
          <img
            src={logo}
            alt="Kendriya Vidyalaya Sangathan emblem"
            className="h-24 w-24 sm:h-32 sm:w-32 lg:h-36 lg:w-36 object-contain mb-6"
          />
          <p className="text-xs sm:text-sm uppercase tracking-[0.22em] text-primary font-medium mb-3">
            PM SHRI KVS No. 2
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold text-foreground leading-[1.05]">
            KVS Arrangement
          </h1>
          <div className="gold-rule w-24 mt-5 mb-6" />
          <div className="flex flex-col sm:flex-row items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <p>
              Developed by <span className="font-medium text-foreground">Nikunj Kumar</span> ·{" "}
              <a href="mailto:nikunj.010218@kvsrodelhi.in" className="text-primary hover:underline">
                nikunj.010218@kvsrodelhi.in
              </a>
            </p>
            <span className="hidden sm:inline text-border">|</span>
            <p>
              Programmed by <span className="font-medium text-foreground">Vivek Thapa</span> ·{" "}
              <a href="mailto:itsvivekthapa@gmail.com" className="text-primary hover:underline">
                itsvivekthapa@gmail.com
              </a>
            </p>
          </div>
        </div>

        {/* Role cards */}
        <div className="grid sm:grid-cols-2 gap-5 sm:gap-6 max-w-4xl mx-auto mt-12 sm:mt-16">
          <RoleCard
            to="/student"
            icon={<GraduationCap className="h-7 w-7" />}
            title="Student"
            description="View today's arrangement and browse previous days. No login required."
            tone="primary"
            cta="Open student view"
          />
          <RoleCard
            to="/auth"
            icon={<ShieldCheck className="h-7 w-7" />}
            title="Administration"
            description="Sign in to upload arrangements, manage admins, and review activity."
            tone="accent"
            cta="Sign in to admin"
          />
        </div>

        {/* Programmer credit card */}
        <div className="max-w-md mx-auto mt-12 sm:mt-16">
          <div className="relative overflow-hidden rounded-xl border border-border bg-gradient-to-br from-primary via-primary to-accent text-primary-foreground shadow-elevated p-6 sm:p-7">
            <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-primary-foreground/10 blur-2xl" aria-hidden />
            <div className="absolute -bottom-12 -left-12 h-32 w-32 rounded-full bg-accent-foreground/10 blur-2xl" aria-hidden />

            <div className="relative flex items-start gap-4">
              <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-primary-foreground/15 ring-1 ring-primary-foreground/25 shrink-0">
                <Code2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.22em] text-primary-foreground/70">
                  Programmed by
                </p>
                <h3 className="font-serif text-xl sm:text-2xl font-semibold mt-1">
                  Vivek Thapa
                </h3>
                <a
                  href="mailto:itsvivekthapa@gmail.com"
                  className="mt-3 inline-flex items-center gap-2 text-sm text-primary-foreground/90 hover:text-primary-foreground hover:underline break-all"
                >
                  <Mail className="h-4 w-4 shrink-0" />
                  itsvivekthapa@gmail.com
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
};

function RoleCard({
  to, icon, title, description, tone, cta,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  tone: "primary" | "accent";
  cta: string;
}) {
  const iconBg = tone === "primary"
    ? "bg-primary text-primary-foreground"
    : "bg-accent text-accent-foreground";
  return (
    <Link
      to={to}
      className="group institutional-card p-7 sm:p-8 hover:shadow-elevated transition-all duration-300 hover:-translate-y-0.5 focus-ring"
    >
      <div className={`inline-flex items-center justify-center h-14 w-14 rounded-md ${iconBg} mb-5 shadow-institutional`}>
        {icon}
      </div>
      <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">{title}</h2>
      <p className="text-muted-foreground text-sm sm:text-base leading-relaxed mb-6">
        {description}
      </p>
      <div className="flex items-center text-primary font-medium text-sm group-hover:gap-3 gap-2 transition-all">
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

export default Index;
