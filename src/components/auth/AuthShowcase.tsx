import { useEffect, useMemo, useState } from "react";
import { assetUrl } from "@/lib/assetUrl";
import { cn } from "@/lib/utils";
import type { AuthIllustration } from "./authIllustrations";

interface AuthShowcaseProps {
  items: AuthIllustration[];
  initialIndex?: number;
  autoRotate?: boolean;
  compact?: boolean;
  className?: string;
  tagline?: React.ReactNode;
  cardTitle?: string;
  cardSubtitle?: string;
  cardChip?: string;
  cardPercent?: number;
}

export function AuthShowcase({
  items,
  initialIndex = 0,
  autoRotate = true,
  compact = false,
  className,
  tagline,
  cardTitle = "Timetable Gen",
  cardSubtitle = "12 Classes",
  cardChip = "Design",
  cardPercent = 84,
}: AuthShowcaseProps) {
  const safeIndex = Math.min(initialIndex, Math.max(items.length - 1, 0));
  const [activeIndex, setActiveIndex] = useState(safeIndex);

  useEffect(() => setActiveIndex(safeIndex), [safeIndex]);

  useEffect(() => {
    if (!autoRotate || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((i) => (i + 1) % items.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [autoRotate, items.length]);

  const active = items[activeIndex] ?? items[0];
  const avatarA = useMemo(() => items[(activeIndex + 1) % items.length], [items, activeIndex]);
  const avatarB = useMemo(() => items[(activeIndex + 2) % items.length], [items, activeIndex]);

  if (!active) return null;

  // Reference dot count: 3 pips
  const dotCount = 3;
  const dotActive = activeIndex % dotCount;
  const ringDeg = Math.max(0, Math.min(100, cardPercent));

  return (
    <section
      className={cn("auth-showcase", compact && "auth-showcase-compact", className)}
      aria-label="Product illustration carousel"
    >
      <div className="auth-showcase-stage">
        {/* Decorative avatar bubbles */}
        <span className="auth-showcase-avatar auth-showcase-avatar--tl" aria-hidden="true">
          <img src={assetUrl(avatarA.asset)} alt="" draggable={false} />
        </span>
        <span className="auth-showcase-avatar auth-showcase-avatar--mr" aria-hidden="true">
          <img src={assetUrl(avatarB.asset)} alt="" draggable={false} />
        </span>

        {/* Main hero illustration */}
        <img
          key={active.id}
          src={assetUrl(active.asset)}
          alt={active.alt}
          className="auth-showcase-image"
          loading="lazy"
          decoding="async"
          draggable={false}
        />

        {/* Floating white task card */}
        <div className="auth-showcase-card" aria-hidden="true">
          <div className="auth-showcase-card-body">
            <span className="auth-showcase-card-title">{cardTitle}</span>
            <span className="auth-showcase-card-sub">{cardSubtitle}</span>
            <span className="auth-showcase-card-chip">{cardChip}</span>
          </div>
          <div
            className="auth-showcase-ring"
            style={{
              background: `conic-gradient(hsl(140 55% 52%) 0 ${ringDeg}%, hsl(0 0% 92%) ${ringDeg}% 100%)`,
            }}
          >
            <span>{ringDeg}%</span>
          </div>
        </div>
      </div>

      <div className="auth-showcase-dots" role="tablist" aria-label="Illustration steps">
        {Array.from({ length: dotCount }).map((_, i) => (
          <button
            key={i}
            type="button"
            className={cn("auth-showcase-dot", i === dotActive && "is-active")}
            aria-label={`Step ${i + 1}`}
            aria-selected={i === dotActive}
            onClick={() => setActiveIndex((i * Math.ceil(items.length / dotCount)) % items.length)}
          />
        ))}
      </div>

      <p className="auth-showcase-tagline">
        {tagline ?? (
          <>
            Make your work easier and organized <br />
            with <strong>KVS Arrangement</strong>
          </>
        )}
      </p>
    </section>
  );
}
