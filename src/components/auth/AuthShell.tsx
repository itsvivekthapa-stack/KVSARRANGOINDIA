import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Brand } from "@/components/Brand";
import { CreditLine } from "@/components/CreditLine";
import { cn } from "@/lib/utils";

interface AuthShellProps {
  title: string;
  description?: string;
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
  eyebrow,
  children,
  showcase,
  footer,
  backTo = "/",
  backLabel = "Back to home",
  className,
}: AuthShellProps) {
  return (
    <div className="auth-page">
      <main className="auth-page-inner animate-fade-up">
        <div className={cn("auth-shell", className)}>
          <section className="auth-panel auth-form-panel">
            <div className="auth-topbar">
              <Link to={backTo} className="auth-back-link focus-ring">
                {backLabel}
              </Link>
              <Brand size="md" showText={false} className="justify-end" />
            </div>

            <div className="auth-form-wrap">
              <div className="auth-heading">
                {eyebrow ? <p className="auth-eyebrow">{eyebrow}</p> : null}
                <h1 className="auth-title">{title}</h1>
                {description ? <p className="auth-description">{description}</p> : null}
              </div>

              {children}
            </div>

            <div className="auth-footnote">
              {footer ?? <CreditLine className="justify-start text-left" />}
            </div>
          </section>

          <aside className="auth-panel auth-showcase-panel">
            {showcase}
          </aside>
        </div>
      </main>
    </div>
  );
}
