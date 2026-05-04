import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function CreditLine({ className = "", inverted = false }: { className?: string; inverted?: boolean }) {
  const nameClass = inverted
    ? "font-medium text-primary-foreground underline-offset-4 decoration-dotted hover:underline"
    : "font-medium text-foreground underline-offset-4 decoration-dotted hover:underline";
  const baseClass = inverted ? "text-primary-foreground/90" : "text-muted-foreground";

  return (
    <TooltipProvider delayDuration={120}>
      <p className={`text-xs text-center leading-relaxed ${baseClass} ${className}`}>
        Developed &amp; Programmed by{" "}
        <Tooltip>
          <TooltipTrigger asChild>
            <a href="mailto:itsvivekthapa@gmail.com" className={nameClass}>
              Vivek Thapa
            </a>
          </TooltipTrigger>
          <TooltipContent side="top">itsvivekthapa@gmail.com</TooltipContent>
        </Tooltip>
        {" "}and{" "}
        <Tooltip>
          <TooltipTrigger asChild>
            <a href="mailto:nikunj.010218@kvsrodelhi.in" className={nameClass}>
              Nikunj Kumar
            </a>
          </TooltipTrigger>
          <TooltipContent side="top">nikunj.010218@kvsrodelhi.in</TooltipContent>
        </Tooltip>
      </p>
    </TooltipProvider>
  );
}
