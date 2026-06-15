import { useEffect, useRef } from "react";

interface AnimatedFanCardProps {
  label: string;
}

const ANCHORS: Array<{ i: number; r: number; g: number; b: number }> = [
  { i: 0, r: 0x2d, g: 0xcf, b: 0xb3 },
  { i: 17, r: 0x78, g: 0xd9, b: 0x7a },
  { i: 34, r: 0xc8, g: 0xe6, b: 0x4a },
  { i: 47, r: 0xf0, g: 0xe0, b: 0x40 },
  { i: 58, r: 0xf5, g: 0xa6, b: 0x23 },
  { i: 69, r: 0xf8, g: 0xc0, b: 0x6a },
];

function colorForIndex(i: number): string {
  let a = ANCHORS[0];
  let b = ANCHORS[ANCHORS.length - 1];
  for (let k = 0; k < ANCHORS.length - 1; k++) {
    if (i >= ANCHORS[k].i && i <= ANCHORS[k + 1].i) {
      a = ANCHORS[k];
      b = ANCHORS[k + 1];
      break;
    }
  }
  const t = (i - a.i) / (b.i - a.i || 1);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}

const LINE_COUNT = 70;
const SEGMENTS = 40;

export function AnimatedFanCard({ label }: AnimatedFanCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const hoverRef = useRef(false);
  const opacityRef = useRef(0.7);
  const logicalWRef = useRef(0);
  const logicalHRef = useRef(0);
  const touchTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      logicalWRef.current = rect.width;
      logicalHRef.current = rect.height;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const draw = () => {
      try {
        const w = logicalWRef.current;
        const h = logicalHRef.current;
        if (w > 0 && h > 0) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);

          const target = hoverRef.current ? 1.0 : 0.7;
          opacityRef.current += (target - opacityRef.current) * 0.08;

          const time = performance.now() / 1000;
          const startX = w / 2;
          const startY = h + 6;

          // Amplitude scales with card size so waves are visible at any aspect.
          const amp = Math.min(w, h) * 0.09;

          ctx.globalAlpha = opacityRef.current * 0.85;
          ctx.lineWidth = 0.9;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          for (let i = 0; i < LINE_COUNT; i++) {
            const endX = (i / (LINE_COUNT - 1)) * w;
            const endY = 0;
            const dx = endX - startX;
            const dy = endY - startY;
            const len = Math.hypot(dx, dy) || 1;
            // unit perpendicular (rotate direction 90deg)
            const nx = -dy / len;
            const ny = dx / len;

            ctx.strokeStyle = colorForIndex(i);
            ctx.beginPath();

            for (let s = 0; s <= SEGMENTS; s++) {
              const t = s / SEGMENTS;
              // base position along straight line from focal to top edge
              const bx = startX + dx * t;
              const by = startY + dy * t;
              // wave envelope: zero at endpoints, peak in middle
              const env = Math.sin(t * Math.PI);
              // multi-peak wave along the line, phase-shifted per line for ripple
              const wave =
                Math.sin(t * Math.PI * 2.6 + time * 0.9 + i * 0.18) * env * amp;
              const px = bx + nx * wave;
              const py = by + ny * wave;
              if (s === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }

          // Top fade so lines dissolve into white at the top of the card.
          ctx.globalAlpha = 1;
          const grad = ctx.createLinearGradient(0, 0, 0, h * 0.55);
          grad.addColorStop(0, "rgba(255,255,255,1)");
          grad.addColorStop(0.55, "rgba(255,255,255,0.45)");
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h * 0.55);
        }
        rafRef.current = requestAnimationFrame(draw);
      } catch {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      }
    };
    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      if (touchTimeoutRef.current) window.clearTimeout(touchTimeoutRef.current);
    };
  }, []);

  const handleTouch = () => {
    hoverRef.current = true;
    if (touchTimeoutRef.current) window.clearTimeout(touchTimeoutRef.current);
    touchTimeoutRef.current = window.setTimeout(() => {
      hoverRef.current = false;
    }, 1500);
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => (hoverRef.current = true)}
      onMouseLeave={() => (hoverRef.current = false)}
      onTouchStart={handleTouch}
      className="relative w-full h-full overflow-hidden bg-white"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      />
      <span
        className="absolute z-10 select-none"
        style={{
          top: 0,
          left: 0,
          padding: "26px 0 0 26px",
          fontWeight: 700,
          letterSpacing: "-0.01em",
          fontSize: "1.4rem",
          color: "#111111",
          fontFamily:
            "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
        }}
      >
        {label}
      </span>
    </div>
  );
}
