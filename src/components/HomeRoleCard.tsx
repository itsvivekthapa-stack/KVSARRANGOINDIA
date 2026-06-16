import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion, type Variants } from "framer-motion";

type Theme = "admin" | "student";

interface Props {
  to: string;
  label: string;
  theme: Theme;
  iconSrc: string;
  ariaLabel: string;
}

const THEMES: Record<Theme, { rest: string; active: string; shadow: string }> = {
  admin: {
    rest: "linear-gradient(135deg, #ff6b65 0%, #fb3e42 55%, #f4353c 100%)",
    active: "linear-gradient(135deg, #ff463d 0%, #fd0e14 55%, #eb2026 100%)",
    shadow: "0 18px 40px -18px rgba(235,32,38,0.55)",
  },
  student: {
    rest: "linear-gradient(135deg, #c360fb 0%, #c86ffd 55%, #c57bf8 100%)",
    active: "linear-gradient(135deg, #b94ff8 0%, #c060fb 55%, #b870f5 100%)",
    shadow: "0 18px 40px -18px rgba(185,79,248,0.55)",
  },
};

// Deterministic sparkle positions per theme so layout is stable
const SPARKLES = [
  { x: 8, y: 22, s: 7, d: 0 },
  { x: 18, y: 70, s: 5, d: 0.6 },
  { x: 32, y: 14, s: 6, d: 1.1 },
  { x: 44, y: 82, s: 4, d: 0.3 },
  { x: 58, y: 28, s: 8, d: 0.9 },
  { x: 70, y: 60, s: 5, d: 1.4 },
  { x: 84, y: 18, s: 6, d: 0.5 },
  { x: 92, y: 74, s: 5, d: 1.2 },
  { x: 26, y: 46, s: 4, d: 1.7 },
  { x: 76, y: 40, s: 6, d: 0.2 },
];

function Sparkle({ x, y, s, d, paused }: { x: number; y: number; s: number; d: number; paused: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{
        position: "absolute",
        left: `${x}%`,
        top: `${y}%`,
        width: s,
        height: s,
        transform: "translate(-50%, -50%)",
        animation: `roleCardTwinkle 2.6s ease-in-out ${d}s infinite`,
        animationPlayState: paused ? "paused" : "running",
        willChange: "opacity, transform",
        pointerEvents: "none",
      }}
      aria-hidden="true"
    >
      <path
        d="M12 0 L13.6 10.4 L24 12 L13.6 13.6 L12 24 L10.4 13.6 L0 12 L10.4 10.4 Z"
        fill="white"
        opacity="0.9"
      />
    </svg>
  );
}

export function HomeRoleCard({ to, label, theme, iconSrc, ariaLabel }: Props) {
  const t = THEMES[theme];
  const prefersReduced = useReducedMotion() ?? false;

  const [hoverFocus, setHoverFocus] = useState(false);
  const [touchActive, setTouchActive] = useState(false);
  const ref = useRef<HTMLAnchorElement | null>(null);
  const touchTimer = useRef<number | null>(null);

  const isTouch = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches,
    [],
  );

  // Scroll-into-view trigger for touch devices
  useEffect(() => {
    if (!isTouch || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setTouchActive(true);
            if (touchTimer.current) window.clearTimeout(touchTimer.current);
            touchTimer.current = window.setTimeout(() => setTouchActive(false), 2400);
            io.unobserve(el);
          }
        });
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (touchTimer.current) window.clearTimeout(touchTimer.current);
    };
  }, [isTouch]);

  // Pause sparkles when off-screen to save CPU
  const [inView, setInView] = useState(true);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      ([e]) => setInView(e.isIntersecting),
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const active = hoverFocus || touchActive;
  const sparklesPaused = active || !inView;

  // ---- Variants (framer-motion handles reverse-from-current-position natively)
  const reduced = prefersReduced;

  const bgVariants: Variants = {
    rest: {
      backgroundImage: t.rest,
      transition: reduced ? { duration: 0.01 } : { duration: 0.34, ease: [0.4, 0, 0.2, 1] },
    },
    active: {
      backgroundImage: t.active,
      transition: reduced ? { duration: 0.01 } : { duration: 0.22, ease: [0.4, 0, 0.2, 1] },
    },
  };

  const sparkleLayerVariants: Variants = {
    rest: {
      opacity: 1,
      transition: reduced ? { duration: 0.01 } : { duration: 0.28, delay: 0.08, ease: "easeOut" },
    },
    active: {
      opacity: 0,
      transition: reduced ? { duration: 0.01 } : { duration: 0.18, delay: 0.06, ease: "easeIn" },
    },
  };

  const labelVariants: Variants = {
    rest: {
      x: "-50%",
      y: "-50%",
      left: "50%",
      top: "50%",
      scale: 1,
      transition: reduced
        ? { duration: 0.01 }
        : { type: "spring", stiffness: 240, damping: 28, mass: 0.9 },
    },
    active: {
      x: "0%",
      y: "0%",
      left: "7%",
      top: "14%",
      scale: 0.9,
      transition: reduced
        ? { duration: 0.01 }
        : { type: "spring", stiffness: 220, damping: 26, mass: 0.9, delay: 0.08 },
    },
  };

  const iconVariants: Variants = {
    rest: {
      opacity: 0,
      scale: 0.6,
      x: 60,
      y: 50,
      rotate: -10,
      transition: reduced
        ? { duration: 0.01 }
        : { duration: 0.28, ease: [0.4, 0, 0.6, 1] },
    },
    active: {
      opacity: 1,
      scale: 1,
      x: 0,
      y: 0,
      rotate: 0,
      transition: reduced
        ? { duration: 0.01 }
        : {
            type: "spring",
            stiffness: 170,
            damping: 18,
            mass: 1,
            delay: 0.16,
          },
    },
  };

  return (
    <Link
      ref={ref}
      to={to}
      aria-label={ariaLabel}
      onMouseEnter={() => setHoverFocus(true)}
      onMouseLeave={() => setHoverFocus(false)}
      onFocus={() => setHoverFocus(true)}
      onBlur={() => setHoverFocus(false)}
      onTouchStart={() => {
        setTouchActive(true);
        if (touchTimer.current) window.clearTimeout(touchTimer.current);
        touchTimer.current = window.setTimeout(() => setTouchActive(false), 2400);
      }}
      className="group relative block w-full overflow-hidden rounded-2xl focus-ring select-none"
      style={{
        aspectRatio: "450 / 240",
        boxShadow: t.shadow,
        WebkitTapHighlightColor: "transparent",
        containerType: "inline-size",
      }}
    >
      {/* Layer 1 — gradient */}
      <motion.div
        className="absolute inset-0"
        variants={bgVariants}
        initial="rest"
        animate={active ? "active" : "rest"}
        style={{ backgroundImage: t.rest }}
      />

      {/* Layer 2 — wavy bands (inline SVG, crisp at any size) */}
      <svg
        viewBox="0 0 450 240"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path
          d="M0,55 C90,15 180,95 270,55 C340,25 400,75 450,45 L450,0 L0,0 Z"
          fill="white"
          opacity="0.13"
        />
        <path
          d="M0,170 C80,140 170,210 260,175 C340,145 400,200 450,175 L450,240 L0,240 Z"
          fill="white"
          opacity="0.10"
        />
        <path
          d="M0,110 C100,80 200,150 300,115 C370,90 420,130 450,115 L450,90 C400,105 360,75 290,95 C200,125 100,55 0,90 Z"
          fill="white"
          opacity="0.08"
        />
      </svg>

      {/* Layer 3 — sparkles */}
      <motion.div
        className="absolute inset-0"
        variants={sparkleLayerVariants}
        initial="rest"
        animate={active ? "active" : "rest"}
        aria-hidden="true"
      >
        {SPARKLES.map((s, i) => (
          <Sparkle key={i} {...s} paused={sparklesPaused} />
        ))}
      </motion.div>

      {/* Layer 5 — icon (rendered before label so label stays on top) */}
      <motion.img
        src={iconSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="no-save absolute pointer-events-none select-none"
        variants={iconVariants}
        initial="rest"
        animate={active ? "active" : "rest"}
        style={{
          right: "-6%",
          bottom: "-12%",
          height: "108%",
          width: "auto",
          objectFit: "contain",
          transformOrigin: "bottom right",
          willChange: "transform, opacity",
          filter: "drop-shadow(0 12px 18px rgba(0,0,0,0.18))",
        }}
      />

      {/* Ambient idle float while active */}
      {active && !reduced && (
        <motion.div
          className="absolute pointer-events-none"
          style={{
            right: "-6%",
            bottom: "-12%",
            height: "108%",
            width: "auto",
          }}
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
        />
      )}

      {/* Layer 4 — label */}
      <motion.span
        variants={labelVariants}
        initial="rest"
        animate={active ? "active" : "rest"}
        className="absolute font-black tracking-tight text-white"
        style={{
          fontFamily: "Inter, system-ui, sans-serif",
          fontWeight: 900,
          fontSize: "clamp(28px, 7.2cqw, 56px)",
          letterSpacing: "-0.02em",
          lineHeight: 1,
          textShadow: "0 6px 16px rgba(0,0,0,0.18)",
          willChange: "transform",
          containerType: "inline-size",
        }}
      >
        {label}
      </motion.span>

      {/* Local keyframes */}
      <style>{`
        @keyframes roleCardTwinkle {
          0%, 100% { opacity: 0.25; transform: translate(-50%, -50%) scale(0.7); }
          50%      { opacity: 1;    transform: translate(-50%, -50%) scale(1.1); }
        }
      `}</style>
    </Link>
  );
}

export default HomeRoleCard;
