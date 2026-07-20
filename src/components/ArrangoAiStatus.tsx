import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

/**
 * Rotating "magic is happening" status line for long-running Arrango AI passes.
 * Cycles through evocative phases every 2.2s while `active` is true, so the
 * user always sees progress instead of a static spinner. Pure presentation —
 * no side effects, no polling.
 */
const PHASES = [
  "Opening your workbook…",
  "Understanding sheet layouts…",
  "Recognising teachers & designations…",
  "Reading period grids row by row…",
  "Matching classes to teachers…",
  "Cross-checking labs & assignments…",
  "Cleaning up names and honorifics…",
  "Finalising a structured timetable…",
];

interface Props {
  active: boolean;
  label?: string;
  className?: string;
}

export function ArrangoAiStatus({ active, label = "Arrango AI", className = "" }: Props) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return;
    setI(0);
    const id = setInterval(() => setI((n) => (n + 1) % PHASES.length), 2200);
    return () => clearInterval(id);
  }, [active]);

  if (!active) return null;

  return (
    <div
      className={
        "relative overflow-hidden rounded-md border border-primary/30 bg-gradient-to-r from-primary/5 via-primary/10 to-primary/5 px-3 py-2.5 text-sm " +
        className
      }
    >
      <div className="pointer-events-none absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-primary/10 to-transparent" />
      <div className="relative flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary animate-pulse" />
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">·</span>
        <span key={i} className="text-muted-foreground animate-fade-in">
          {PHASES[i]}
        </span>
        <span className="ml-1 inline-flex gap-0.5">
          <span className="h-1 w-1 rounded-full bg-primary/70 animate-bounce [animation-delay:-0.3s]" />
          <span className="h-1 w-1 rounded-full bg-primary/70 animate-bounce [animation-delay:-0.15s]" />
          <span className="h-1 w-1 rounded-full bg-primary/70 animate-bounce" />
        </span>
      </div>
    </div>
  );
}
