import { cn } from "@/lib/utils";
import { M3Loader } from "@/components/ui/m3-loader";

/**
 * Shimmer primitive. All skeletons share the same animation so a page-load
 * feels coherent instead of a mix of spinners and blocks.
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-md bg-muted/60",
        "before:absolute before:inset-0 before:-translate-x-full before:animate-arrango-shimmer",
        "before:bg-gradient-to-r before:from-transparent before:via-white/40 before:to-transparent",
        className,
      )}
      {...props}
    />
  );
}

/** Table shimmer used by Arrangements / Timetable / Teachers lists. */
export function TableSkeleton({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Loading" className="w-full space-y-4">
      <M3Loader variant="bar" className="w-full" />
      <div className="grid gap-3 border-b border-border/70 pb-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={`h-${i}`} className="h-4" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3 py-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className="h-4" />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Card-grid shimmer for dashboards and admin overviews. */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-border/60 bg-card/60 p-5">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-24 w-full" />
        </div>
      ))}
    </div>
  );
}

/** Full-page shell used by Suspense fallback so route swaps never flash blank. */
export function PageSkeleton() {
  return (
    <div className="min-h-dvh bg-background flex flex-col" role="status" aria-label="Loading page">
      <M3Loader variant="bar" className="w-full shrink-0" />
      <div className="flex-1 px-6 py-10">
        <div className="mx-auto w-full max-w-6xl space-y-6">
          <div className="flex justify-center py-8">
            <M3Loader variant="creative" />
          </div>
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
          <CardGridSkeleton count={3} />
        </div>
      </div>
    </div>
  );
}
