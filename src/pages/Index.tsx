import { Link } from "react-router-dom";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { AnimatedFanCard } from "@/components/AnimatedFanCard";
import combinedLogo from "@/assets/kvs-pmshri-combined.png";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
...
          <div className="grid sm:grid-cols-2 gap-4 sm:gap-6 max-w-3xl mx-auto mt-10 sm:mt-14">
            <div className="animate-fade-up" style={{ animationDelay: "240ms" }}>
              <RoleCard to="/student" title="STUDENT" />
            </div>
            <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
              <RoleCard to="/auth" title="ADMIN" />
            </div>
          </div>
...
      <SiteFooter home />
    </div>
  );
};

function RoleCard({ to, title }: { to: string; title: string }) {
  return (
    <Link
      to={to}
      className="group institutional-card aura-hover relative focus-ring block overflow-hidden p-0"
      aria-label={title}
      style={{ height: "180px" }}
    >
      <AnimatedFanCard label={title} />
    </Link>
  );
}

export default Index;
