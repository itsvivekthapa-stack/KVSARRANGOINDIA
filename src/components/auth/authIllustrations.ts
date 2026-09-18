import mobileTouch from "@/assets/auth/auth-mobile-touch.png.asset.json";
import collaboration from "@/assets/auth/auth-collaboration.png.asset.json";
import workspace from "@/assets/auth/auth-workspace.png.asset.json";
import aiAssist from "@/assets/auth/auth-ai-assist.png.asset.json";

export type AuthIllustration = {
  id: string;
  title: string;
  subtitle: string;
  alt: string;
  asset: { url: string };
};

export const AUTH_ILLUSTRATIONS: AuthIllustration[] = [
  {
    id: "mobile-touch",
    title: "Fast on every device",
    subtitle: "Responsive authentication built for touch and desktop.",
    alt: "Blue illustration of a hand tapping a mobile device.",
    asset: mobileTouch,
  },
  {
    id: "collaboration",
    title: "Connected teams",
    subtitle: "Smooth access for coordinated school operations.",
    alt: "Blue illustration of two people collaborating across screens.",
    asset: collaboration,
  },
  {
    id: "workspace",
    title: "Clean workspace",
    subtitle: "Focused access screens with calm, premium structure.",
    alt: "Blue illustration of a laptop workspace setup.",
    asset: workspace,
  },
  {
    id: "ai-assist",
    title: "Helpful support",
    subtitle: "Guided recovery and communication when needed.",
    alt: "Blue illustration of a user interacting with an AI assistant.",
    asset: aiAssist,
  },
];
