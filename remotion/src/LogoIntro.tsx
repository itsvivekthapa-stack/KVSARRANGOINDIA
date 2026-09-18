import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence } from "remotion";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

const { fontFamily: serif } = loadFraunces("normal", { weights: ["500", "600"], subsets: ["latin"] });
const { fontFamily: sans } = loadInter("normal", { weights: ["400", "500", "600"], subsets: ["latin"] });

export const LOGO_FRAMES = 210; // 7s @ 30fps

const C = {
  bg: "#f6f2ea",
  ink: "#0b1220",
  accent: "#c8321f",
  gold: "#c68b2a",
  muted: "#6b6558",
};

// Soft radial ivory background with animated warm glow
const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = frame / durationInFrames;
  const gx = interpolate(t, [0, 1], [30, 55]);
  const gy = interpolate(t, [0, 1], [20, 60]);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1400px 900px at ${gx}% ${gy}%, #fbf7ef 0%, transparent 60%), radial-gradient(1200px 900px at 85% 90%, #efe6d6 0%, transparent 65%), ${C.bg}`,
      }}
    />
  );
};

// Slow drifting motes for atmosphere
const Motes: React.FC = () => {
  const frame = useCurrentFrame();
  const dots = React.useMemo(
    () =>
      Array.from({ length: 26 }).map((_, i) => ({
        x: (i * 137.508) % 100,
        y: (i * 73.13) % 100,
        r: 1 + ((i * 17) % 3),
        d: (i % 5) * 12,
        s: 0.4 + ((i % 7) / 10),
      })),
    []
  );
  return (
    <AbsoluteFill>
      {dots.map((p, i) => {
        const y = ((p.y + (frame * p.s) / 6) % 110) - 5;
        const op = interpolate(frame, [0, 30, 180, 210], [0, 0.35, 0.35, 0]);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${p.x}%`,
              top: `${y}%`,
              width: p.r,
              height: p.r,
              borderRadius: 999,
              background: i % 4 === 0 ? C.accent : C.gold,
              opacity: op,
              filter: "blur(0.6px)",
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

// Ornamental serif flourish line
const Flourish: React.FC<{ delay: number }> = ({ delay }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 40, stiffness: 90 } });
  const w = interpolate(p, [0, 1], [0, 260]);
  const op = interpolate(p, [0, 1], [0, 0.55]);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, opacity: op }}>
      <div style={{ width: w, height: 1, background: C.accent }} />
      <div style={{ width: 6, height: 6, borderRadius: 99, background: C.accent }} />
      <div style={{ width: w, height: 1, background: C.accent }} />
    </div>
  );
};

export const LogoIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Emblem: gentle scale-up + fade
  const emblemSp = spring({ frame: frame - 6, fps, config: { damping: 22, stiffness: 90, mass: 1 } });
  const emblemScale = interpolate(emblemSp, [0, 1], [0.72, 1]);
  const emblemOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp" });
  // breathing after settle
  const breath = 1 + Math.sin((frame / fps) * 1.4) * 0.008;

  // Wordmark: mask reveal (clip-path) from left, slight rise
  const wordDelay = 42;
  const wordSp = spring({ frame: frame - wordDelay, fps, config: { damping: 30, stiffness: 110 } });
  const wordRise = interpolate(wordSp, [0, 1], [24, 0]);
  const wordOp = interpolate(frame, [wordDelay, wordDelay + 12], [0, 1], { extrapolateRight: "clamp" });
  const clip = interpolate(wordSp, [0, 1], [0, 100]);

  // Tagline
  const tagDelay = 90;
  const tagSp = spring({ frame: frame - tagDelay, fps, config: { damping: 30, stiffness: 100 } });
  const tagRise = interpolate(tagSp, [0, 1], [14, 0]);
  const tagOp = interpolate(frame, [tagDelay, tagDelay + 14], [0, 1], { extrapolateRight: "clamp" });

  // Establishment line (small caps)
  const capDelay = 20;
  const capOp = interpolate(frame, [capDelay, capDelay + 18], [0, 1], { extrapolateRight: "clamp" });
  const capRise = interpolate(spring({ frame: frame - capDelay, fps, config: { damping: 30 } }), [0, 1], [10, 0]);

  // Outro subtle scale-down
  const outFade = interpolate(frame, [190, 210], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  // Accent sweep behind emblem
  const sweep = interpolate(frame, [10, 40], [-40, 40], { extrapolateRight: "clamp" });
  const sweepOp = interpolate(frame, [10, 25, 45], [0, 0.5, 0]);

  return (
    <AbsoluteFill style={{ fontFamily: sans, background: C.bg, opacity: outFade }}>
      <Backdrop />
      <Motes />

      {/* Corner brand ticks */}
      <div style={{ position: "absolute", top: 44, left: 60, fontSize: 12, letterSpacing: 4, color: C.muted, textTransform: "uppercase", opacity: capOp }}>
        Est. Delhi Cantt · Shift II
      </div>
      <div style={{ position: "absolute", top: 44, right: 60, fontSize: 12, letterSpacing: 4, color: C.muted, textTransform: "uppercase", opacity: capOp }}>
        Official Arrangement Portal
      </div>

      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 28 }}>
        {/* Small caps kicker */}
        <div
          style={{
            fontSize: 14,
            letterSpacing: 8,
            color: C.accent,
            textTransform: "uppercase",
            fontWeight: 600,
            opacity: capOp,
            transform: `translateY(${capRise}px)`,
          }}
        >
          Kendriya Vidyalaya Sangathan
        </div>

        {/* Emblem with light sweep */}
        <div style={{ position: "relative", width: 260, height: 260, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 999,
              background: `radial-gradient(circle, ${C.accent}22 0%, transparent 60%)`,
              opacity: emblemOp * 0.9,
              transform: `scale(${1 + (1 - emblemSp) * 0.4})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              borderRadius: 999,
              opacity: sweepOp,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${sweep}%`,
                width: 90,
                background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.85), transparent)",
                transform: "skewX(-18deg)",
                filter: "blur(2px)",
              }}
            />
          </div>
          <Img
            src={staticFile("logos/kvs-logo.png")}
            style={{
              width: 220,
              height: 220,
              objectFit: "contain",
              opacity: emblemOp,
              transform: `scale(${emblemScale * breath})`,
              filter: "drop-shadow(0 20px 30px rgba(11,18,32,0.18))",
            }}
          />
        </div>

        <Flourish delay={30} />

        {/* Wordmark: clip-path reveal */}
        <div
          style={{
            marginTop: 6,
            transform: `translateY(${wordRise}px)`,
            opacity: wordOp,
            clipPath: `inset(0 ${100 - clip}% 0 0)`,
            WebkitClipPath: `inset(0 ${100 - clip}% 0 0)`,
          }}
        >
          <Img
            src={staticFile("logos/arrango-wordmark.png")}
            style={{ height: 130, width: "auto", display: "block" }}
          />
        </div>

        {/* Tagline */}
        <div
          style={{
            fontFamily: serif,
            fontStyle: "italic",
            fontSize: 28,
            color: "#4a4638",
            opacity: tagOp,
            transform: `translateY(${tagRise}px)`,
            marginTop: 6,
            letterSpacing: 0.5,
          }}
        >
          One home for every arrangement.
        </div>
      </AbsoluteFill>

      {/* Bottom brand bar */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 40,
          display: "flex",
          justifyContent: "center",
          gap: 18,
          alignItems: "center",
          opacity: interpolate(frame, [110, 140], [0, 1], { extrapolateRight: "clamp" }),
        }}
      >
        <div style={{ width: 40, height: 1, background: C.muted, opacity: 0.5 }} />
        <div style={{ fontSize: 11, letterSpacing: 5, color: C.muted, textTransform: "uppercase" }}>
          kvsarrango.lovable.app
        </div>
        <div style={{ width: 40, height: 1, background: C.muted, opacity: 0.5 }} />
      </div>
    </AbsoluteFill>
  );
};
