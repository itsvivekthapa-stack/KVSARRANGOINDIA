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

  const versionClass = inverted ? "text-primary-foreground/60" : "text-muted-foreground/70";
  return (
    <TooltipProvider delayDuration={120}>
      <div className={`flex items-center justify-center gap-2 text-[11px] sm:text-xs text-center leading-relaxed ${baseClass} ${className}`}>
        <p>
          {variant === "home" ? (
            <>Developed &amp; Programmed by {vivek} · Idea by {nikunj}</>
          ) : variant === "backend" ? (
            <>Backend developed by {vivek}</>
          ) : (
            <>Developed &amp; Programmed by {vivek}</>
          )}
        </p>
        <span aria-hidden className={`${versionClass}`}>·</span>
        <span className={`tabular-nums tracking-wide ${versionClass}`}>v1.0.0</span>
      </div>
    </TooltipProvider>
  );
}
