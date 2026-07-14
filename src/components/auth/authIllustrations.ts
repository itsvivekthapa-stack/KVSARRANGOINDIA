import secureLock from "@/assets/auth/auth-secure-lock.png.asset.json";
import mobileTouch from "@/assets/auth/auth-mobile-touch.png.asset.json";
import collaboration from "@/assets/auth/auth-collaboration.png.asset.json";
import workspace from "@/assets/auth/auth-workspace.png.asset.json";
import identityKey from "@/assets/auth/auth-identity-key.png.asset.json";
import verifiedAccess from "@/assets/auth/auth-verified-access.png.asset.json";
import aiAssist from "@/assets/auth/auth-ai-assist.png.asset.json";
import recoveryKey from "@/assets/auth/auth-recovery-key.png.asset.json";

export type AuthIllustration = {
  id: string;
  title: string;
  subtitle: string;
  alt: string;
  asset: { url: string };
};

export const AUTH_ILLUSTRATIONS: AuthIllustration[] = [
  {
    id: "secure-lock",
    title: "Protected access",
    subtitle: "Secure sign-in for administration workflows.",
    alt: "Blue lock illustration symbolizing protected account access.",
    asset: secureLock,
  },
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
    id: "identity-key",
    title: "Identity first",
    subtitle: "Account identity, verification, and safe recovery.",
    alt: "Blue illustration of an identity key with face and fingerprint icons.",
    asset: identityKey,
  },
  {
    id: "verified-access",
    title: "Verified entry",
    subtitle: "Clear confirmation states for account access.",
    alt: "Blue illustration of a verified mobile login screen with shield and key.",
    asset: verifiedAccess,
  },
  {
    id: "ai-assist",
    title: "Helpful support",
    subtitle: "Guided recovery and communication when needed.",
    alt: "Blue illustration of a user interacting with an AI assistant.",
    asset: aiAssist,
  },
  {
    id: "recovery-key",
    title: "Recovery ready",
    subtitle: "Reliable password reset and access restoration.",
    alt: "Minimal illustration of a recovery key and secure envelope.",
    asset: recoveryKey,
  },
];
