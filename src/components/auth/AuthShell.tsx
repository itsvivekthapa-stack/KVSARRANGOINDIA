import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { CreditLine } from "@/components/CreditLine";

interface AuthShellProps {
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  children: ReactNode;
  showcase?: ReactNode;
  footer?: ReactNode;
  backTo?: string;
  backLabel?: string;
  className?: string;
}

export function AuthShell({
  title,
  description,
  children,
  showcase,
  backTo,
  backLabel = "Back",
  className,
}: AuthShellProps) {
  const navigate = useNavigate();

  const handleBack = (e: React.MouseEvent) => {
    if (backTo) return; // let Link handle it
    e.preventDefault();
    if (window.history.length > 1) navigate(-1);
    else navigate("/auth");
  };

  return (
    <div className="auth-page bg-[color:var(--mint-bg)]">
      <main className="auth-page-inner">
        <div className={cn("auth-shell", className)}>
          <section className="auth-panel auth-form-panel">
            <div className="auth-form-wrap">
              {backTo ? (
                <Link to={backTo} className="auth-back-btn" aria-label={backLabel}>
                  <ArrowLeft className="h-4 w-4" />
                  <span>{backLabel}</span>
                </Link>
              ) : (
                <button type="button" onClick={handleBack} className="auth-back-btn" aria-label={backLabel}>
                  <ArrowLeft className="h-4 w-4" />
                  <span>{backLabel}</span>
                </button>
              )}

              <div className="auth-heading">
                <h1 className="auth-title">{title}</h1>
                {description ? <p className="auth-description">{description}</p> : null}
                <p className="auth-inline-tagline">
                  Make your work easier and organized<br />
                  with <strong>KVS ARRANGO</strong>
                </p>
              </div>

              {children}
            </div>
          </section>

          <aside className="auth-panel auth-showcase-panel">
            {showcase}
          </aside>
        </div>
      </main>
      <footer className="auth-page-footer-fixed bg-[color:var(--mint-bg)]">
        <CreditLine variant="admin" />
      </footer>
    </div>
  );
}

