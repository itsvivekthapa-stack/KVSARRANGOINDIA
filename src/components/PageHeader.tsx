import { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions }: {
  title: string; subtitle?: string; actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {subtitle && (
          <p className="text-xs uppercase tracking-[0.2em] text-primary font-medium mb-2">
            {subtitle}
          </p>
        )}
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold leading-tight">{title}</h1>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
