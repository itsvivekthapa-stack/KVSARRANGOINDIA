import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type Variant = "default" | "home" | "backend" | "admin" | "public";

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
    ? "border-primary-foreground/40 text-primary-foreground/90"
    : "border-foreground/25 text-foreground/75";
  const isHome = variant === "home";
  const version = isHome ? "1.2.27" : "1.1.23";
  return (
    <TooltipProvider delayDuration={120}>
      <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] sm:text-xs text-center leading-relaxed ${baseClass} ${className}`}>
        <p>
          {isHome ? (
            <>Frontend &amp; Backend by Arrango Crew</>
          ) : variant === "public" ? (
            <>Frontend of Homepage &amp; Student Page by {nikunj}</>
          ) : variant === "backend" ? (
            <>Arrango Gen developed by {vivek}</>
          ) : variant === "admin" ? (
            <>Frontend &amp; Backend Administration by {vivek}</>
          ) : (
            <>Developed &amp; Programmed by {vivek}</>
          )}
        </p>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={`inline-flex items-center rounded-sm border px-2 py-[3px] text-[10px] font-medium uppercase tracking-wider tabular-nums ${badgeClass}`}
              aria-label={`KVS Arrango version ${version}`}
            >
              KVS Arrango · v{version}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">Build {version} — Production Release</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
