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
}

export function AuthShowcase({
  items,
  initialIndex = 0,
  autoRotate = false,
  compact = false,
  className,
}: AuthShowcaseProps) {
  const safeIndex = Math.min(initialIndex, Math.max(items.length - 1, 0));
  const [activeIndex, setActiveIndex] = useState(safeIndex);

  useEffect(() => {
    setActiveIndex(safeIndex);
  }, [safeIndex]);

  useEffect(() => {
    if (!autoRotate || items.length <= 1) return;

    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % items.length);
    }, 4200);

    return () => window.clearInterval(timer);
  }, [autoRotate, items.length]);

  const activeItem = items[activeIndex] ?? items[0];
  const galleryItems = useMemo(() => items.slice(0, 8), [items]);

  if (!activeItem) return null;

  return (
    <section className={cn("auth-showcase", compact && "auth-showcase-compact", className)} aria-label="Authentication illustrations">
      <div className="auth-showcase-visual">
        <div className="auth-showcase-frame">
          <img
            src={assetUrl(activeItem.asset)}
            alt={activeItem.alt}
            className="auth-showcase-image"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        </div>
        <div className="auth-showcase-copy">
          <p className="auth-showcase-title">{activeItem.title}</p>
          <p className="auth-showcase-subtitle">{activeItem.subtitle}</p>
        </div>
      </div>

      <div className="auth-showcase-dots" aria-hidden="true">
        {items.map((item, index) => (
          <span key={item.id} className={cn("auth-showcase-dot", index === activeIndex && "is-active")} />
        ))}
      </div>

      <div className="auth-showcase-gallery">
        {galleryItems.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveIndex(index)}
            className={cn("auth-showcase-thumb", index === activeIndex && "is-active")}
            aria-label={`Show ${item.title}`}
            aria-pressed={index === activeIndex}
          >
            <img
              src={assetUrl(item.asset)}
              alt={item.alt}
              className="auth-showcase-thumb-image"
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
