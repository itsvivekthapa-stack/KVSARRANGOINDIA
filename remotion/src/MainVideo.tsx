import React from "react";
import { AbsoluteFill, Series, Audio, staticFile } from "remotion";
import { Atmosphere, Particles, Grain } from "./components/Atmosphere";
import { Scene1, Scene2, Scene3, Scene4, Scene5, Scene6 } from "./scenes/Scenes";

// 1050 frames total @ 30fps = 35s
// Scenes: 135 + 195 + 180 + 210 + 180 + 150 = 1050
export const MainVideo: React.FC = () => {
  return (
    <AbsoluteFill>
      <Atmosphere />
      <Particles />
      <Series>
        <Series.Sequence durationInFrames={135}><Scene1 /></Series.Sequence>
        <Series.Sequence durationInFrames={195}><Scene2 /></Series.Sequence>
        <Series.Sequence durationInFrames={180}><Scene3 /></Series.Sequence>
        <Series.Sequence durationInFrames={210}><Scene4 /></Series.Sequence>
        <Series.Sequence durationInFrames={180}><Scene5 /></Series.Sequence>
        <Series.Sequence durationInFrames={150}><Scene6 /></Series.Sequence>
      </Series>
      <Grain />
      <Audio src={staticFile("audio/soundtrack.mp3")} />
    </AbsoluteFill>
  );
};
