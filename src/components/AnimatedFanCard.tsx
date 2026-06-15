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

export function AnimatedFanCard({ label }: AnimatedFanCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const hoverRef = useRef(false);
  const opacityRef = useRef(0.5);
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
      canvas.height = Math.max(1, Math.floor(rect.height * 0.65 * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height * 0.65}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      logicalWRef.current = rect.width;
      logicalHRef.current = rect.height * 0.65;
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

          const target = hoverRef.current ? 1.0 : 0.5;
          opacityRef.current += (target - opacityRef.current) * 0.08;

          const t = performance.now() / 1000;
          const startX = w / 2;
          const startY = h + 5;

          ctx.globalAlpha = opacityRef.current * 0.78;
          ctx.lineWidth = 0.85;
          ctx.lineCap = "round";

          for (let i = 0; i < 70; i++) {
            const endX = (i / 69) * w;
            const endY = 0;
            const cpX = (startX + endX) / 2;
            const cpY = (startY + endY) / 2 - 60 + Math.sin(t * 0.75 + i * 0.14) * 32;
            ctx.strokeStyle = colorForIndex(i);
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.quadraticCurveTo(cpX, cpY, endX, endY);
            ctx.stroke();
          }

          ctx.globalAlpha = 1;
          const grad = ctx.createLinearGradient(0, 0, 0, h * 0.5);
          grad.addColorStop(0, "rgba(255,255,255,1)");
          grad.addColorStop(0.6, "rgba(255,255,255,0.4)");
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h * 0.5);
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
      className="relative w-full h-full overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="absolute left-0 bottom-0 w-full pointer-events-none"
        style={{ height: "65%" }}
        aria-hidden="true"
      />
      <span
        className="absolute z-10 select-none"
        style={{
          top: 0,
          left: 0,
          padding: "26px 0 0 26px",
          fontWeight: 700,
          letterSpacing: "0.18em",
          fontSize: "1.05rem",
          color: "#1a1a1a",
        }}
      >
        {label}
      </span>
    </div>
  );
}
