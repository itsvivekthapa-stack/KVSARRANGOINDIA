// Phase 6 · M1 — canonical loading / error / empty / blocked primitives.
// Every v2 screen composes these instead of rolling its own.
import { AlertCircle, Loader2, Inbox, ShieldAlert } from "lucide-react";
import { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-3 rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] p-8 text-sm text-[hsl(var(--upload-muted))]"
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBlock({
  error,
  onRetry,
  title = "Something went wrong",
}: {
  error: Error | null;
  onRetry?: () => void;
  title?: string;
}) {
  const anyErr = error as any;
  const code = anyErr?.code ?? "UNKNOWN";
  const correlationId = anyErr?.correlationId;
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/40 bg-destructive/5 p-5 text-sm"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" aria-hidden />
        <div className="flex-1 space-y-1">
          <p className="font-semibold text-destructive">{title}</p>
          <p className="text-[hsl(var(--upload-muted))]">{error?.message ?? "Unknown error"}</p>
          <p className="text-xs text-[hsl(var(--upload-muted))]">
            Code: <span className="font-mono">{code}</span>
            {correlationId ? <> · Trace: <span className="font-mono">{correlationId}</span></> : null}
          </p>
        </div>
        {onRetry ? (
          <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyBlock({
  title,
  description,
  action,
  icon = <Inbox className="h-6 w-6" aria-hidden />,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-field))] p-10 text-center">
      <div className="rounded-full bg-[hsl(var(--upload-soft))] p-3 text-[hsl(var(--upload-muted))]">{icon}</div>
      <div className="space-y-1">
        <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))]">{title}</p>
        {description ? <p className="text-sm text-[hsl(var(--upload-muted))]">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function BlockedBlock({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-10 text-center"
    >
      <ShieldAlert className="h-8 w-8 text-amber-600" aria-hidden />
      <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))]">{title}</p>
      <p className="max-w-md text-sm text-[hsl(var(--upload-muted))]">{description}</p>
    </div>
  );
}
