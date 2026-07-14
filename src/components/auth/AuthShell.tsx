import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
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
  onBack?: () => void;
  className?: string;
}

export function AuthShell({
  title,
  description,
  children,
  showcase,
  backTo,
  backLabel = "Back",
  onBack,
  className,
}: AuthShellProps) {
  return (
    <div className="auth-page">
      <main className="auth-page-inner">
        <div className={cn("auth-shell", className)}>
          <section className="auth-panel auth-form-panel">
            <div className="auth-form-wrap">
              {(backTo || onBack) && (
                <div className="auth-topbar">
                  {onBack ? (
                    <button type="button" onClick={onBack} className="auth-back-link">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      <span>{backLabel}</span>
                    </button>
                  ) : (
                    <Link to={backTo as string} className="auth-back-link">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      <span>{backLabel}</span>
                    </Link>
                  )}
                </div>
              )}
              
              <div className="auth-heading">
                <h1 className="auth-title">{title}</h1>
                {description ? <p className="auth-description">{description}</p> : null}
              </div>

              {children}
            </div>
          </section>

          <aside className="auth-panel auth-showcase-panel">
            {showcase}
          </aside>
        </div>
      </main>
      <footer className="auth-page-footer-fixed">
        <CreditLine variant="default" />
      </footer>
    </div>
  );
}
