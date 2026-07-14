import type { ReactNode } from "react";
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
  className,
}: AuthShellProps) {
  return (
    <div className="auth-page">
      <main className="auth-page-inner">
        <div className={cn("auth-shell", className)}>
          <section className="auth-panel auth-form-panel">
            <div className="auth-form-wrap">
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
        <CreditLine variant="admin" />
      </footer>
    </div>
  );
}
