import React from "react";
import { Composition } from "remotion";
import { LogoIntro, LOGO_FRAMES } from "./LogoIntro";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="main"
    component={LogoIntro}
    durationInFrames={LOGO_FRAMES}
    fps={30}
    width={1920}
    height={1080}
  />
);
