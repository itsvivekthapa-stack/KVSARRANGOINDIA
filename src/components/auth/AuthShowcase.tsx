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
}

export function AuthShowcase({
  items,
  initialIndex = 0,
  autoRotate = true,
  compact = false,
  className,
  tagline,
}: AuthShowcaseProps) {
  const safeIndex = Math.min(initialIndex, Math.max(items.length - 1, 0));
  const [activeIndex, setActiveIndex] = useState(() => {
    try {
      const saved = localStorage.getItem("auth_showcase_index");
      return saved ? parseInt(saved, 10) : safeIndex;
    } catch {
      return safeIndex;
    }
  });

  useEffect(() => {
    localStorage.setItem("auth_showcase_index", String(activeIndex));
  }, [activeIndex]);

  // Remove this effect, as it was overwriting the stored index
  // useEffect(() => setActiveIndex(safeIndex), [safeIndex]);


  useEffect(() => {
    if (!autoRotate || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((i) => (i + 1) % items.length);
    }, 4600);
    return () => window.clearInterval(timer);
  }, [autoRotate, items.length]);

  useEffect(() => {
    items.forEach((item) => {
      const url = assetUrl(item.asset);
      if (!document.querySelector(`link[href="${url}"]`)) {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = url;
        document.head.appendChild(link);
      }
    });
  }, [items]);

  const active = items[activeIndex] ?? items[0];
  const avatarA = useMemo(() => items[(activeIndex + 1) % items.length], [items, activeIndex]);
  const avatarB = useMemo(() => items[(activeIndex + 2) % items.length], [items, activeIndex]);

  if (!active) return null;

  const dotCount = Math.min(items.length, 3);
  const dotActive = activeIndex % dotCount;

  return (
    <section
      className={cn("auth-showcase", compact && "auth-showcase-compact", className)}
      aria-label="Product illustration carousel"
    >
      <div className="auth-showcase-stage">
        <span className="auth-showcase-avatar auth-showcase-avatar--tl" aria-hidden="true">
          <img src={assetUrl(avatarA.asset)} alt="" draggable={false} />
        </span>
        <span className="auth-showcase-avatar auth-showcase-avatar--mr" aria-hidden="true">
          <img src={assetUrl(avatarB.asset)} alt="" draggable={false} />
        </span>

        <img
          key={active.id}
          src={assetUrl(active.asset)}
          alt={active.alt}
          className="auth-showcase-image"
          loading="eager"
          decoding="sync"
          draggable={false}
        />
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
            with <strong>KVS ARRANGO</strong>
          </>
        )}
      </p>
    </section>
  );
}
