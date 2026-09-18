import React from "react";
import { AbsoluteFill, Series, Audio, staticFile, useCurrentFrame, interpolate, spring, useVideoConfig, Img } from "remotion";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

const { fontFamily: serif } = loadFraunces("normal", { weights: ["500","600","700"], subsets: ["latin"] });
const { fontFamily: sans } = loadInter("normal", { weights: ["400","500","600","700"], subsets: ["latin"] });

// Voiceover-driven durations (30fps). VO seconds → frames + 15f gaps.
const GAP = 15;
const SCENES: Array<{ key: string; frames: number; shot?: string; title: string; kicker: string; highlights?: Array<{x:number;y:number;w:number;h:number;label:string}>; focus?: {x:number;y:number;scale:number} }> = [
  { key: "s1_intro", frames: 475, title: "KVS Arrango", kicker: "Administration Walkthrough" },
  { key: "s2_dash", frames: 436, shot: "dashboard_full.png", title: "Dashboard", kicker: "01 · Overview at a glance",
    highlights: [
      { x: 210, y: 30, w: 1210, h: 460, label: "Welcome banner" },
      { x: 210, y: 620, w: 1210, h: 260, label: "Overview metrics" },
    ], focus: { x: 720, y: 500, scale: 1.02 } },
  { key: "s3_gen", frames: 437, shot: "arrango_gen_full.png", title: "Arrango Gen", kicker: "02 · Draft the day's plan",
    highlights: [ { x: 210, y: 30, w: 1210, h: 500, label: "AI-assisted arrangement generator" } ],
    focus: { x: 720, y: 400, scale: 1.05 } },
  { key: "s4_upload", frames: 450, shot: "upload_full.png", title: "Upload Arrangement", kicker: "03 · Publish to students",
    highlights: [
      { x: 210, y: 620, w: 850, h: 660, label: "Document, title & date" },
      { x: 1090, y: 620, w: 330, h: 720, label: "Publishing controls" },
    ], focus: { x: 720, y: 900, scale: 1.03 } },
  { key: "s5_arr", frames: 418, shot: "arrangements_full.png", title: "Manage Arrangements", kicker: "04 · Live + archive",
    highlights: [
      { x: 210, y: 540, w: 1210, h: 300, label: "Live arrangement" },
      { x: 210, y: 880, w: 1000, h: 500, label: "Searchable archive" },
    ], focus: { x: 720, y: 900, scale: 1.02 } },
  { key: "s6_admins", frames: 479, shot: "admins_full.png", title: "Administration", kicker: "05 · Team & approvals",
    highlights: [
      { x: 210, y: 620, w: 1210, h: 380, label: "Team & Primary counts" },
      { x: 210, y: 1080, w: 1000, h: 300, label: "Roster & requests" },
    ], focus: { x: 720, y: 950, scale: 1.02 } },
  { key: "s7_prof", frames: 389, shot: "profile_full.png", title: "Your Profile", kicker: "06 · Personal & accountable",
    highlights: [ { x: 210, y: 30, w: 1210, h: 700, label: "Name, avatar, banner" } ],
    focus: { x: 720, y: 500, scale: 1.03 } },
  { key: "s8_outro", frames: 242, title: "KVS Arrango", kicker: "One home for every arrangement." },
];

export const TOTAL_FRAMES = SCENES.reduce((a,s)=>a+s.frames,0) + GAP * (SCENES.length-1);

// ---- Design tokens ----
const C = {
  bg: "#f6f2ea",          // warm ivory
  bgDeep: "#efe8dc",
  ink: "#0b1220",
  navy: "#111a2e",
  accent: "#c8321f",      // KVS maroon-red
  accentSoft: "#f0d3cc",
  gold: "#c68b2a",
  line: "rgba(11,18,32,0.10)",
};

const BackgroundGrain: React.FC = () => (
  <AbsoluteFill style={{
    background: `radial-gradient(1400px 800px at 20% 10%, #fbf7ef 0%, transparent 60%), radial-gradient(1200px 900px at 90% 90%, #efe6d6 0%, transparent 65%), ${C.bg}`,
  }} />
);

const ChromeFrame: React.FC<{children:React.ReactNode}> = ({children}) => (
  <div style={{
    width: 1620, height: 900, borderRadius: 22, overflow: "hidden",
    background: "#fff",
    boxShadow: "0 40px 90px -30px rgba(11,18,32,0.35), 0 12px 24px -12px rgba(11,18,32,0.18)",
    border: `1px solid ${C.line}`,
    position: "relative",
  }}>
    <div style={{
      height: 34, display: "flex", alignItems: "center", gap: 8, padding: "0 16px",
      background: "#f5efe5", borderBottom: `1px solid ${C.line}`,
    }}>
      {["#e0623a","#e3b23a","#5ba272"].map((c,i)=>(
        <div key={i} style={{width:11,height:11,borderRadius:99,background:c}}/>
      ))}
      <div style={{marginLeft:14,fontFamily:sans,fontSize:12,color:"#6b6558",letterSpacing:0.4}}>
        kvsarrango.lovable.app / admin
      </div>
    </div>
    <div style={{position:"relative",width:1620,height:866,overflow:"hidden"}}>{children}</div>
  </div>
);

const Highlight: React.FC<{x:number;y:number;w:number;h:number;label:string;delay:number}> = ({x,y,w,h,label,delay}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 22, stiffness: 140 } });
  const opacity = interpolate(p, [0,1], [0,1]);
  const scale = interpolate(p, [0,1], [0.985, 1]);
  // scale coords from source 1440-wide screenshot to 1620 chrome
  const s = 1620/1440;
  return (
    <div style={{
      position:"absolute", left:x*s, top:y*s, width:w*s, height:h*s,
      border:`2px solid ${C.accent}`, borderRadius:14, opacity,
      transform:`scale(${scale})`, transformOrigin:"center",
      boxShadow:`0 0 0 6px rgba(200,50,31,0.12), inset 0 0 0 1px rgba(200,50,31,0.25)`,
      pointerEvents:"none",
    }}>
      <div style={{
        position:"absolute", top:-40, left:0,
        background:C.accent, color:"#fff", padding:"6px 12px", borderRadius:8,
        fontFamily:sans, fontSize:14, fontWeight:600, letterSpacing:0.2,
        boxShadow:"0 6px 14px -6px rgba(200,50,31,0.5)",
      }}>{label}</div>
    </div>
  );
};

const SceneCard: React.FC<{ scene: typeof SCENES[number] }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config:{ damping: 26, stiffness: 110 } });
  const kickerY = interpolate(enter, [0,1], [24, 0]);
  const titleY = interpolate(spring({ frame: frame-6, fps, config:{ damping: 24 } }), [0,1], [30,0]);
  // pan/zoom on shot
  const t = frame / scene.frames;
  const scale = scene.focus ? interpolate(t,[0,1],[1.0, scene.focus.scale]) : 1;
  const tx = scene.focus ? interpolate(t,[0,1],[0, (810-scene.focus.x)*0.03]) : 0;
  const ty = scene.focus ? interpolate(t,[0,1],[0, (450-scene.focus.y)*0.03]) : 0;

  return (
    <AbsoluteFill style={{alignItems:"center",justifyContent:"center"}}>
      {/* Left rail label */}
      <div style={{position:"absolute", top:70, left:100, opacity: enter}}>
        <div style={{fontFamily:sans, fontSize:13, color:C.accent, letterSpacing:3, textTransform:"uppercase", fontWeight:600, transform:`translateY(${kickerY}px)`}}>{scene.kicker}</div>
        <div style={{fontFamily:serif, fontSize:72, color:C.ink, fontWeight:600, lineHeight:1.02, marginTop:8, transform:`translateY(${titleY}px)`, letterSpacing:-1}}>{scene.title}</div>
      </div>

      {scene.shot && (
        <div style={{marginTop:120, transform:`scale(${scale}) translate(${tx}px, ${ty}px)`, transformOrigin:"center center"}}>
          <ChromeFrame>
            <Img src={staticFile(`shots/${scene.shot}`)} style={{width:1620, height:"auto", display:"block"}} />
            {scene.highlights?.map((h,i)=>(
              <Highlight key={i} {...h} delay={20 + i*30} />
            ))}
          </ChromeFrame>
        </div>
      )}
    </AbsoluteFill>
  );
};

const IntroScene: React.FC<{ subtitle: string; center?: boolean }> = ({ subtitle, center }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config:{ damping: 24, stiffness: 90 } });
  const lineW = interpolate(spring({frame:frame-20,fps,config:{damping:30}}),[0,1],[0,220]);
  return (
    <AbsoluteFill style={{alignItems:"center",justifyContent:"center",flexDirection:"column"}}>
      <div style={{fontFamily:sans, fontSize:14, letterSpacing:6, color:C.accent, textTransform:"uppercase", fontWeight:600, opacity:s}}>
        PM SHRI KVS No. 2 · Delhi Cantt
      </div>
      <div style={{width:lineW, height:1, background:C.accent, margin:"22px 0 28px", opacity:0.6}}/>
      <div style={{fontFamily:serif, fontSize:180, color:C.ink, fontWeight:600, letterSpacing:-4, transform:`translateY(${interpolate(s,[0,1],[30,0])}px)`, opacity:s}}>
        KVS <span style={{fontStyle:"italic",color:C.accent}}>Arrango</span>
      </div>
      <div style={{fontFamily:serif, fontStyle:"italic", fontSize:34, color:"#4a4638", marginTop:20, opacity:interpolate(spring({frame:frame-30,fps,config:{damping:30}}),[0,1],[0,1])}}>
        {subtitle}
      </div>
    </AbsoluteFill>
  );
};

// gap scene
const Gap: React.FC = () => <AbsoluteFill />;

export const MainVideo: React.FC = () => {
  // Build alternating scene + gap sequences
  const items: React.ReactNode[] = [];
  SCENES.forEach((sc, i) => {
    items.push(
      <Series.Sequence key={sc.key} durationInFrames={sc.frames}>
        {sc.key === "s1_intro" ? <IntroScene subtitle="Administration Walkthrough" />
         : sc.key === "s8_outro" ? <IntroScene subtitle="One home for every arrangement." />
         : <SceneCard scene={sc} />}
      </Series.Sequence>
    );
    if (i < SCENES.length - 1) {
      items.push(
        <Series.Sequence key={`${sc.key}-gap`} durationInFrames={GAP}>
          <Gap />
        </Series.Sequence>
      );
    }
  });

  return (
    <AbsoluteFill style={{fontFamily:sans, background:C.bg}}>
      <BackgroundGrain />
      <Series>{items}</Series>
      {/* bottom brand bar */}
      <div style={{position:"absolute", left:0, right:0, bottom:0, height:52, background:"linear-gradient(180deg, rgba(11,18,32,0) 0%, rgba(11,18,32,0.04) 100%)", display:"flex", alignItems:"center", justifyContent:"space-between", padding:"0 60px"}}>
        <div style={{fontFamily:sans, fontSize:12, color:"#6b6558", letterSpacing:2, textTransform:"uppercase"}}>KVS Arrango · Administration</div>
        <div style={{fontFamily:sans, fontSize:12, color:"#6b6558", letterSpacing:2, textTransform:"uppercase"}}>PM SHRI KVS No. 2 · Delhi Cantt</div>
      </div>
      <Audio src={staticFile("audio/voiceover.mp3")} />
    </AbsoluteFill>
  );
};
