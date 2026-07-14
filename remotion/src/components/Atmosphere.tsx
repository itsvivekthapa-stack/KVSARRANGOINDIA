import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate } from "remotion";
import { C } from "../theme";

// Persistent atmospheric background with drifting orbs + film grain
export const Atmosphere: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = frame / durationInFrames;

  // Slow parallax gradient shift
  const gx = 50 + Math.sin(frame / 220) * 12;
  const gy = 45 + Math.cos(frame / 260) * 10;

  const orbs = React.useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        i,
        seed: i * 137.5,
        size: 340 + (i % 3) * 180,
        hue: i % 2 === 0 ? C.saffron : "#3a6ea8",
      })),
    []
  );

  return (
    <AbsoluteFill style={{ background: C.bgDeep, overflow: "hidden" }}>
      {/* base radial */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(1200px 900px at ${gx}% ${gy}%, #12213e 0%, ${C.bgDeep} 60%, #02040a 100%)`,
        }}
      />
      {/* soft grid */}
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${C.line} 1px, transparent 1px), linear-gradient(90deg, ${C.line} 1px, transparent 1px)`,
          backgroundSize: "120px 120px",
          opacity: 0.35,
          transform: `perspective(1400px) rotateX(58deg) translateY(${200 - t * 400}px) scale(1.8)`,
          transformOrigin: "center 80%",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
      {/* drifting glow orbs */}
      {orbs.map((o) => {
        const x = 50 + Math.sin((frame + o.seed) / 180) * 32;
        const y = 50 + Math.cos((frame + o.seed) / 210) * 28;
        return (
          <div
            key={o.i}
            style={{
              position: "absolute",
              left: `${x}%`,
              top: `${y}%`,
              width: o.size,
              height: o.size,
              transform: "translate(-50%,-50%)",
              background: `radial-gradient(circle, ${o.hue}22 0%, transparent 65%)`,
              filter: "blur(20px)",
              opacity: 0.55,
              mixBlendMode: "screen",
            }}
          />
        );
      })}
      {/* vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.65) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

// Floating light particles (persistent)
export const Particles: React.FC = () => {
  const frame = useCurrentFrame();
  const items = React.useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => ({
        x: (i * 97.31) % 100,
        y: (i * 53.17) % 100,
        s: 1 + ((i * 13) % 4),
        speed: 0.15 + ((i % 5) * 0.08),
        seed: i * 11.7,
      })),
    []
  );
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {items.map((p, i) => {
        const y = (p.y - frame * p.speed * 0.08) % 100;
        const yy = y < 0 ? y + 100 : y;
        const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin((frame + p.seed) / 14));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${p.x}%`,
              top: `${yy}%`,
              width: p.s,
              height: p.s,
              background: C.saffronSoft,
              borderRadius: "50%",
              opacity: tw * 0.7,
              boxShadow: `0 0 ${p.s * 6}px ${C.saffron}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

// Global grain
export const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  const shift = (frame * 37) % 400;
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        opacity: 0.06,
        mixBlendMode: "overlay",
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")",
        backgroundPosition: `${shift}px ${shift}px`,
      }}
    />
  );
};

// Fade helper for scene edges
export const useSceneFade = (fadeIn = 12, fadeOut = 12) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const inOp = fadeIn <= 0 ? 1 : interpolate(frame, [0, fadeIn], [0, 1], { extrapolateRight: "clamp" });
  const outOp = fadeOut <= 0 ? 1 : interpolate(
    frame,
    [durationInFrames - fadeOut, durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp" }
  );
  return Math.min(inOp, outOp);
};
