import { cn } from "@/lib/utils";

interface M3LoaderProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "bar" | "spinner" | "creative";
}

export function M3Loader({ className, size = "md", variant = "bar" }: M3LoaderProps) {
  if (variant === "bar") {
    return (
      <div className={cn("m3-loader-bar", className)}></div>
    );
  }

  if (variant === "spinner") {
    const sizeMap = {
      sm: "w-4 h-4",
      md: "w-6 h-6",
      lg: "w-10 h-10",
    };
    return (
      <svg
        className={cn("m3-spinner", sizeMap[size], className)}
        viewBox="0 0 50 50"
      >
        <circle cx="25" cy="25" r="20" />
      </svg>
    );
  }

  // Creative "M3 Morphing" loader — smooth pulsating dots that feel tactile
  return (
    <div className={cn("flex items-center justify-center gap-2", className)}>
      <div className="w-2.5 h-2.5 rounded-full bg-primary animate-[m3-creative-1_1.2s_infinite_cubic-bezier(0.4,0,0.2,1)]"></div>
      <div className="w-2.5 h-2.5 rounded-full bg-primary animate-[m3-creative-1_1.2s_infinite_cubic-bezier(0.4,0,0.2,1)] [animation-delay:0.2s]"></div>
      <div className="w-2.5 h-2.5 rounded-full bg-primary animate-[m3-creative-1_1.2s_infinite_cubic-bezier(0.4,0,0.2,1)] [animation-delay:0.4s]"></div>
    </div>
  );
}
