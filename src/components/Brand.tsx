import logo from "@/assets/kvs-logo.png";
import { cn } from "@/lib/utils";

interface BrandProps {
  size?: "sm" | "md" | "lg" | "xl";
  showText?: boolean;
  subtitle?: string;
  className?: string;
}

const sizes = {
  sm: { logo: "h-9 w-9", title: "text-base", sub: "text-[10px]" },
  md: { logo: "h-12 w-12", title: "text-lg", sub: "text-xs" },
  lg: { logo: "h-20 w-20", title: "text-3xl", sub: "text-sm" },
  xl: { logo: "h-28 w-28 sm:h-32 sm:w-32", title: "text-4xl sm:text-5xl", sub: "text-base" },
};

export function Brand({ size = "md", showText = true, subtitle, className }: BrandProps) {
  const s = sizes[size];
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <img
        src={logo}
        alt="Kendriya Vidyalaya Sangathan emblem"
        className={cn(s.logo, "object-contain shrink-0")}
        draggable={false}
      />
      {showText && (
        <div className="leading-tight">
          <div className={cn("font-serif font-semibold text-foreground", s.title)}>
            KVS Arrangement
          </div>
          {subtitle && (
            <div className={cn("uppercase tracking-[0.14em] text-muted-foreground mt-0.5", s.sub)}>
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
