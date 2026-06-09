import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type Variant = "default" | "home" | "backend";

interface Props {
  className?: string;
  inverted?: boolean;
  variant?: Variant;
}

export function CreditLine({ className = "", inverted = false, variant = "default" }: Props) {
  const nameClass = inverted
    ? "font-medium text-primary-foreground underline-offset-4 decoration-dotted hover:underline"
    : "font-medium text-foreground underline-offset-4 decoration-dotted hover:underline";
  const baseClass = inverted ? "text-primary-foreground/90" : "text-muted-foreground";

  const vivek = (
    <Tooltip>
      <TooltipTrigger asChild>
        <a href="mailto:itsvivekthapa@gmail.com" className={nameClass}>
          Vivek Thapa
        </a>
      </TooltipTrigger>
      <TooltipContent side="top">itsvivekthapa@gmail.com</TooltipContent>
    </Tooltip>
  );

  const nikunj = (
    <Tooltip>
      <TooltipTrigger asChild>
        <a href="mailto:nikunj.010218@kvsrodelhi.in" className={nameClass}>
          Nikunj Kumar
        </a>
      </TooltipTrigger>
      <TooltipContent side="top">nikunj.010218@kvsrodelhi.in</TooltipContent>
    </Tooltip>
  );

  const badgeClass = inverted
    ? "border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground/90"
    : "border-border bg-card text-foreground/80";
  const dotClass = inverted ? "bg-emerald-300" : "bg-emerald-500";
  return (
    <TooltipProvider delayDuration={120}>
      <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] sm:text-xs text-center leading-relaxed ${baseClass} ${className}`}>
        <p>
          {variant === "home" ? (
            <>Developed &amp; Programmed by {vivek} · Idea by {nikunj}</>
          ) : variant === "backend" ? (
            <>Backend developed by {vivek}</>
          ) : (
            <>Developed &amp; Programmed by {vivek}</>
          )}
        </p>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium tabular-nums tracking-wide ${badgeClass}`}
              aria-label="Application version 1.0.1, stable"
            >
              <span className={`relative flex h-1.5 w-1.5`}>
                <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${dotClass}`} />
                <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dotClass}`} />
              </span>
              v1.0.1
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">Stable · KVS Arrango v1.0.1</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
