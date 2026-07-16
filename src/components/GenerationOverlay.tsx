import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const STAGES = [
  "Analyzing timetable",
  "Checking teacher availability",
  "Applying arrangement rules",
  "Optimizing substitute allocation",
  "Finalizing arrangement",
];

interface Props {
  open: boolean;
}

/**
 * Premium generation overlay. Blue-lavender palette, GPU-accelerated
 * (transform/opacity only), respects prefers-reduced-motion, and cycles
 * stage labels every ~1.1s so a full loop lasts ~5.5s.
 */
export function GenerationOverlay({ open }: Props) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // next frame → trigger fade-in transition
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    // fade-out then unmount
    setVisible(false);
    const t = setTimeout(() => setMounted(false), 420);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setStage(0);
    const iv = setInterval(() => {
      setStage((s) => (s + 1) % STAGES.length);
    }, 1100);
    return () => clearInterval(iv);
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-label="Generating arrangement"
      className="arrango-gen-overlay"
      data-visible={visible ? "true" : "false"}
    >
      <div className="arrango-gen-backdrop" aria-hidden />
      <div className="arrango-gen-card">
        <div className="arrango-gen-stage" aria-hidden>
          {/* soft blooming gradient orbs */}
          <span className="arrango-gen-orb arrango-gen-orb--a" />
          <span className="arrango-gen-orb arrango-gen-orb--b" />
          <span className="arrango-gen-orb arrango-gen-orb--c" />

          {/* schedule grid assembling */}
          <div className="arrango-gen-grid">
            {Array.from({ length: 16 }).map((_, i) => (
              <span key={i} className="arrango-gen-cell" style={{ animationDelay: `${(i % 4) * 90 + Math.floor(i / 4) * 60}ms` }} />
            ))}
          </div>

          {/* connected nodes ring */}
          <svg className="arrango-gen-ring" viewBox="0 0 120 120" aria-hidden>
            <defs>
              <linearGradient id="arrango-gen-stroke" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="hsl(226 90% 66%)" />
                <stop offset="100%" stopColor="hsl(262 85% 72%)" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="46" fill="none" stroke="url(#arrango-gen-stroke)" strokeWidth="1.4" strokeDasharray="6 10" />
          </svg>
        </div>

        <div className="arrango-gen-copy">
          <p className="arrango-gen-title">Building arrangement</p>
          <div className="arrango-gen-stages">
            {STAGES.map((label, i) => (
              <span
                key={label}
                className="arrango-gen-stage-label"
                data-active={i === stage ? "true" : "false"}
              >
                {label}
              </span>
            ))}
          </div>
          <div className="arrango-gen-bar" aria-hidden>
            <span className="arrango-gen-bar-fill" />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
