import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence } from "remotion";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { C } from "../theme";
import { useSceneFade } from "../components/Atmosphere";

const { fontFamily: fraunces } = loadFraunces("normal", { weights: ["400", "600"], subsets: ["latin"] });
const { fontFamily: inter } = loadInter("normal", { weights: ["300", "400", "600"], subsets: ["latin"] });

// SCENE 1 — Cold open: particles converge into logo mark, brand fades in
export const Scene1: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = useSceneFade(20, 20);

  // Particle convergence: 24 particles fly from edges into center forming a ring
  const particles = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    const s = spring({ frame: frame - i * 0.6, fps, config: { damping: 20, stiffness: 60, mass: 1.4 } });
    const r = interpolate(s, [0, 1], [900, 180]);
    const op2 = interpolate(s, [0, 0.3, 1], [0, 1, 0.9]);
    return { angle, x: Math.cos(angle) * r, y: Math.sin(angle) * r, op: op2, i };
  });

  const ringScale = spring({ frame: frame - 55, fps, config: { damping: 18, stiffness: 90 } });
  const wordmarkOp = interpolate(frame, [70, 95], [0, 1], { extrapolateRight: "clamp" });
  const wordmarkY = interpolate(frame, [70, 100], [30, 0], { extrapolateRight: "clamp" });
  const taglineOp = interpolate(frame, [95, 118], [0, 1], { extrapolateRight: "clamp" });

  // Slow zoom out on whole scene
  const zoom = interpolate(frame, [0, 135], [1.08, 1.0]);

  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: inter, transform: `scale(${zoom})` }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "relative", width: 500, height: 500 }}>
          {/* converging particles */}
          {particles.map((p) => (
            <div
              key={p.i}
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: C.saffron,
                boxShadow: `0 0 18px ${C.saffron}`,
                opacity: p.op,
                transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)`,
              }}
            />
          ))}
          {/* ring mark */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              margin: "auto",
              width: 260,
              height: 260,
              borderRadius: "50%",
              border: `2px solid ${C.saffron}`,
              transform: `scale(${ringScale})`,
              boxShadow: `0 0 60px ${C.saffron}55, inset 0 0 40px ${C.saffron}33`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              margin: "auto",
              width: 130,
              height: 130,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${C.saffronSoft} 0%, ${C.saffron} 60%, transparent 100%)`,
              filter: "blur(2px)",
              transform: `scale(${ringScale})`,
              opacity: 0.85,
            }}
          />
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 180 }}>
        <div
          style={{
            fontFamily: fraunces,
            fontWeight: 400,
            fontSize: 92,
            color: C.cream,
            letterSpacing: "-0.02em",
            opacity: wordmarkOp,
            transform: `translateY(${wordmarkY}px)`,
          }}
        >
          KVS <span style={{ fontStyle: "italic", color: C.saffron }}>Arrango</span>
        </div>
        <div
          style={{
            marginTop: 20,
            fontFamily: inter,
            fontWeight: 300,
            fontSize: 20,
            color: C.creamDim,
            letterSpacing: "0.4em",
            textTransform: "uppercase",
            opacity: taglineOp,
          }}
        >
          A moment before the bell rings
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// SCENE 2 — "One platform" — 3D floating dashboard mockups (admin + student)
export const Scene2: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = useSceneFade(18, 20);

  const titleY = interpolate(frame, [5, 40], [40, 0], { extrapolateRight: "clamp" });
  const titleOp = interpolate(frame, [5, 40], [0, 1], { extrapolateRight: "clamp" });

  const c1 = spring({ frame: frame - 20, fps, config: { damping: 22, stiffness: 90 } });
  const c2 = spring({ frame: frame - 40, fps, config: { damping: 22, stiffness: 90 } });
  const c3 = spring({ frame: frame - 60, fps, config: { damping: 22, stiffness: 90 } });

  const float = (seed: number) => Math.sin((frame + seed) / 22) * 8;

  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: inter }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 120 }}>
        <div
          style={{
            fontFamily: inter,
            fontSize: 14,
            letterSpacing: "0.5em",
            color: C.saffron,
            textTransform: "uppercase",
            opacity: titleOp,
            transform: `translateY(${titleY}px)`,
          }}
        >
          One Platform
        </div>
        <div
          style={{
            fontFamily: fraunces,
            fontSize: 72,
            color: C.cream,
            marginTop: 18,
            letterSpacing: "-0.02em",
            opacity: titleOp,
            transform: `translateY(${titleY}px)`,
            textAlign: "center",
          }}
        >
          Where every classroom<br />
          <span style={{ fontStyle: "italic", color: C.saffronSoft }}>flows as one.</span>
        </div>
      </AbsoluteFill>

      {/* 3D floating cards */}
      <AbsoluteFill style={{ perspective: 1600, alignItems: "center", justifyContent: "center", paddingTop: 200 }}>
        <div style={{ position: "relative", width: 1400, height: 500 }}>
          {/* Admin dashboard - left */}
          <Card
            x={-460 + (1 - c1) * -80}
            y={40 + float(0)}
            rotY={18}
            scale={c1 * 0.95}
            title="ADMIN"
            heading="Attendance Overview"
            accent={C.saffron}
            variant="admin"
            progress={c1}
          />
          {/* Student portal - center front */}
          <Card
            x={0 + (1 - c2) * 60}
            y={-30 + float(30)}
            rotY={0}
            scale={c2 * 1.05}
            title="STUDENT"
            heading="Today's Classes"
            accent={C.saffronSoft}
            variant="student"
            progress={c2}
            elevated
          />
          {/* Teacher panel - right */}
          <Card
            x={460 + (1 - c3) * 80}
            y={50 + float(60)}
            rotY={-18}
            scale={c3 * 0.95}
            title="TEACHER"
            heading="Assignments · 24"
            accent={C.cream}
            variant="teacher"
            progress={c3}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Card: React.FC<{
  x: number; y: number; rotY: number; scale: number;
  title: string; heading: string; accent: string;
  variant: "admin" | "student" | "teacher"; progress: number; elevated?: boolean;
}> = ({ x, y, rotY, scale, title, heading, accent, variant, progress, elevated }) => {
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width: 460,
        height: 320,
        transform: `translate(-50%,-50%) translate(${x}px, ${y}px) rotateY(${rotY}deg) scale(${scale})`,
        transformStyle: "preserve-3d",
        background: "linear-gradient(160deg, rgba(20,32,58,0.95), rgba(10,18,32,0.98))",
        border: `1px solid ${accent}44`,
        borderRadius: 18,
        padding: 26,
        boxShadow: elevated
          ? `0 40px 90px rgba(0,0,0,0.6), 0 0 60px ${accent}22, inset 0 1px 0 ${accent}22`
          : `0 30px 70px rgba(0,0,0,0.55), inset 0 1px 0 ${accent}22`,
        backdropFilter: "none",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 11, letterSpacing: "0.4em", color: accent, fontWeight: 600 }}>{title}</div>
        <div style={{ display: "flex", gap: 6 }}>
          <Dot c={accent} /><Dot c={accent} o={0.5} /><Dot c={accent} o={0.25} />
        </div>
      </div>
      <div style={{ fontFamily: fraunces, fontSize: 26, color: C.cream, marginTop: 22, letterSpacing: "-0.01em" }}>{heading}</div>
      {/* body rows */}
      <div style={{ marginTop: 22, display: "flex", flexDirection: "column", gap: 12 }}>
        {variant === "admin" && <AdminRows accent={accent} p={progress} />}
        {variant === "student" && <StudentRows accent={accent} p={progress} />}
        {variant === "teacher" && <TeacherRows accent={accent} p={progress} />}
      </div>
    </div>
  );
};

const Dot: React.FC<{ c: string; o?: number }> = ({ c, o = 1 }) => (
  <div style={{ width: 8, height: 8, borderRadius: "50%", background: c, opacity: o }} />
);

const AdminRows: React.FC<{ accent: string; p: number }> = ({ accent, p }) => (
  <>
    {[92, 87, 95, 78].map((v, i) => (
      <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 12, color: C.creamDim, width: 90 }}>Class {["VI-A","VII-B","VIII-C","IX-A"][i]}</div>
        <div style={{ flex: 1, height: 6, background: "#1a2842", borderRadius: 3, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${v * p}%`, background: accent, transition: "none" }} />
        </div>
        <div style={{ fontSize: 12, color: C.cream, width: 40, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{Math.round(v * p)}%</div>
      </div>
    ))}
  </>
);

const StudentRows: React.FC<{ accent: string; p: number }> = ({ accent, p }) => (
  <>
    {[
      ["09:00", "Mathematics", "Room 204"],
      ["10:30", "Physics Lab", "Block C"],
      ["12:15", "English Lit.", "Room 118"],
      ["14:00", "Sports", "Ground"],
    ].map(([t, s, r], i) => (
      <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, opacity: Math.max(0, Math.min(1, p * 4 - i)) }}>
        <div style={{ fontSize: 12, color: accent, fontVariantNumeric: "tabular-nums", width: 48 }}>{t}</div>
        <div style={{ width: 3, height: 22, background: accent, borderRadius: 2 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, color: C.cream }}>{s}</div>
          <div style={{ fontSize: 11, color: C.creamDim }}>{r}</div>
        </div>
      </div>
    ))}
  </>
);

const TeacherRows: React.FC<{ accent: string; p: number }> = ({ accent, p }) => (
  <>
    {["Grade IX-A · Essay","Grade X-B · Lab Report","Grade VIII-C · Quiz"].map((s, i) => (
      <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "#0f1a2e", borderRadius: 8, border: `1px solid ${accent}22`, opacity: Math.max(0, Math.min(1, p * 4 - i)) }}>
        <div style={{ fontSize: 13, color: C.cream }}>{s}</div>
        <div style={{ fontSize: 11, color: accent, letterSpacing: "0.1em" }}>REVIEW →</div>
      </div>
    ))}
  </>
);

// SCENE 3 — Three pillars: Teach, Learn, Lead
export const Scene3: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = useSceneFade(15, 20);
  const pillars = [
    { label: "Teach", desc: "for those who guide", delay: 0, icon: "◐" },
    { label: "Learn", desc: "for those who grow", delay: 12, icon: "◑" },
    { label: "Lead", desc: "for those who see it whole", delay: 24, icon: "◉" },
  ];
  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: inter, alignItems: "center", justifyContent: "center", gap: 60 }}>
      <div style={{ display: "flex", gap: 80, alignItems: "flex-end" }}>
        {pillars.map((p, i) => {
          const s = spring({ frame: frame - p.delay, fps, config: { damping: 20, stiffness: 90 } });
          const y = interpolate(s, [0, 1], [80, 0]);
          const lineH = interpolate(spring({ frame: frame - p.delay - 20, fps, config: { damping: 200 } }), [0, 1], [0, 320]);
          const float = Math.sin((frame + i * 40) / 28) * 6;
          return (
            <div key={p.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", opacity: s, transform: `translateY(${y + float}px)` }}>
              <div style={{ fontSize: 88, color: C.saffron, lineHeight: 1, textShadow: `0 0 40px ${C.saffron}77` }}>{p.icon}</div>
              <div style={{ width: 1, height: lineH, background: `linear-gradient(${C.saffron}, transparent)`, marginTop: 24 }} />
              <div style={{ fontFamily: fraunces, fontSize: 56, color: C.cream, marginTop: 26, fontStyle: i === 1 ? "italic" : "normal" }}>{p.label}</div>
              <div style={{ fontSize: 15, color: C.creamDim, marginTop: 10, letterSpacing: "0.15em", textTransform: "uppercase" }}>{p.desc}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// SCENE 4 — Data flow: Attendance / Assignments / Achievements with animated streams
export const Scene4: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = useSceneFade(15, 20);

  const items = ["Attendance", "Assignments", "Achievements"];

  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: inter, alignItems: "center", justifyContent: "center" }}>
      {/* Central hub */}
      <div style={{ position: "relative", width: 1400, height: 700 }}>
        {/* connecting streams */}
        <svg width="1400" height="700" style={{ position: "absolute", inset: 0 }}>
          <defs>
            <linearGradient id="stream" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={C.saffron} stopOpacity="0" />
              <stop offset="0.5" stopColor={C.saffron} stopOpacity="1" />
              <stop offset="1" stopColor={C.saffron} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2].map((i) => {
            const y = 120 + i * 230;
            const dash = 20;
            const offset = -((frame * 4) % (dash * 2));
            return (
              <g key={i}>
                <line x1="140" y1={y} x2="1260" y2={y} stroke={C.saffron} strokeOpacity="0.15" strokeWidth="1" />
                <line
                  x1="140" y1={y} x2="1260" y2={y}
                  stroke="url(#stream)" strokeWidth="2"
                  strokeDasharray={`${dash} ${dash}`} strokeDashoffset={offset}
                />
                <circle cx={140 + ((frame * 8 + i * 90) % 1120)} cy={y} r="5" fill={C.saffron} filter="url(#glow)" />
              </g>
            );
          })}
          <filter id="glow">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </svg>

        {items.map((label, i) => {
          const s = spring({ frame: frame - i * 10 - 5, fps, config: { damping: 20, stiffness: 90 } });
          const y = 120 + i * 230;
          return (
            <React.Fragment key={label}>
              {/* left tag */}
              <div style={{
                position: "absolute", left: 0, top: y - 30, width: 140,
                textAlign: "right", opacity: s, transform: `translateX(${(1 - s) * -20}px)`,
              }}>
                <div style={{ fontSize: 12, color: C.saffron, letterSpacing: "0.3em" }}>SOURCE</div>
                <div style={{ fontFamily: fraunces, fontSize: 26, color: C.cream, marginTop: 6 }}>{["Class","Home","Field"][i]}</div>
              </div>
              {/* center chip */}
              <div style={{
                position: "absolute", left: "50%", top: y - 40, transform: `translateX(-50%) scale(${s})`,
                padding: "14px 34px", background: C.navy, border: `1px solid ${C.saffron}66`,
                borderRadius: 999, color: C.cream, fontFamily: fraunces, fontSize: 30,
                boxShadow: `0 0 40px ${C.saffron}33, inset 0 1px 0 ${C.saffron}33`,
                letterSpacing: "-0.01em",
              }}>{label}</div>
              {/* right value */}
              <div style={{
                position: "absolute", right: 0, top: y - 30, width: 140,
                textAlign: "left", opacity: s, transform: `translateX(${(1 - s) * 20}px)`,
              }}>
                <div style={{ fontSize: 12, color: C.saffron, letterSpacing: "0.3em" }}>INSIGHT</div>
                <div style={{ fontFamily: fraunces, fontSize: 26, color: C.cream, marginTop: 6 }}>{["Live","Daily","Termly"][i]}</div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// SCENE 5 — Built for KV, engineered for tomorrow
export const Scene5: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = useSceneFade(15, 20);

  const line1 = interpolate(frame, [5, 35], [0, 1], { extrapolateRight: "clamp" });
  const line1y = interpolate(frame, [5, 35], [40, 0], { extrapolateRight: "clamp" });
  const line2 = interpolate(frame, [45, 75], [0, 1], { extrapolateRight: "clamp" });
  const line2y = interpolate(frame, [45, 75], [40, 0], { extrapolateRight: "clamp" });

  // Building silhouette rising
  const bScale = spring({ frame: frame - 15, fps, config: { damping: 30, stiffness: 60 } });

  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: inter, alignItems: "center", justifyContent: "center" }}>
      {/* stylized school skyline */}
      <div style={{ position: "absolute", bottom: 120, width: "100%", display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 4, opacity: bScale }}>
        {[70, 110, 90, 160, 130, 200, 140, 100, 80].map((h, i) => (
          <div key={i} style={{
            width: 44, height: h * bScale,
            background: `linear-gradient(to top, ${C.saffron}, ${C.saffron}44)`,
            borderTop: i === 5 ? `4px solid ${C.cream}` : "none",
            opacity: 0.55,
            boxShadow: `0 0 30px ${C.saffron}44`,
          }} />
        ))}
      </div>

      <div style={{ textAlign: "center", zIndex: 2 }}>
        <div style={{
          fontFamily: fraunces, fontSize: 68, color: C.cream, letterSpacing: "-0.02em",
          opacity: line1, transform: `translateY(${line1y}px)`,
        }}>
          Designed for <span style={{ color: C.saffron, fontStyle: "italic" }}>Kendriya Vidyalaya.</span>
        </div>
        <div style={{
          fontFamily: fraunces, fontSize: 68, color: C.cream, letterSpacing: "-0.02em", marginTop: 12,
          opacity: line2, transform: `translateY(${line2y}px)`,
        }}>
          Engineered for <span style={{ color: C.saffronSoft, fontStyle: "italic" }}>tomorrow.</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// SCENE 6 — Final logo lockup
export const Scene6: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = useSceneFade(20, 0);

  const s = spring({ frame, fps, config: { damping: 20, stiffness: 80 } });
  const lineW = interpolate(spring({ frame: frame - 20, fps, config: { damping: 200 } }), [0, 1], [0, 480]);
  const tagOp = interpolate(frame, [45, 75], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ opacity: op, alignItems: "center", justifyContent: "center", fontFamily: inter }}>
      {/* glow behind */}
      <div style={{
        position: "absolute", width: 700, height: 700, borderRadius: "50%",
        background: `radial-gradient(circle, ${C.saffron}22 0%, transparent 60%)`,
        transform: `scale(${s})`,
      }} />
      <div style={{ textAlign: "center", transform: `scale(${0.9 + s * 0.1})` }}>
        <div style={{
          fontFamily: fraunces, fontSize: 140, color: C.cream, letterSpacing: "-0.03em", lineHeight: 1,
        }}>
          KVS <span style={{ fontStyle: "italic", color: C.saffron }}>Arrango</span>
        </div>
        <div style={{ width: lineW, height: 1, background: C.saffron, margin: "40px auto 0" }} />
        <div style={{
          marginTop: 30, fontSize: 18, color: C.creamDim,
          letterSpacing: "0.5em", textTransform: "uppercase", opacity: tagOp,
        }}>
          Where every learner finds their path
        </div>
      </div>
    </AbsoluteFill>
  );
};
