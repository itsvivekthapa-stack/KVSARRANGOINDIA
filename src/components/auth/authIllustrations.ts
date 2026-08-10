import illustration1 from "@/assets/illustration-1.png.asset.json";
import illustration2 from "@/assets/illustration-2.png.asset.json";

export type AuthIllustration = {
  id: string;
  title: string;
  subtitle: string;
  alt: string;
  asset: { url: string };
};

export const AUTH_ILLUSTRATIONS: AuthIllustration[] = [
  {
    id: "student-reading",
    title: "Student focused",
    subtitle: "Ensuring every classroom is supervised and learning continues.",
    alt: "Illustration of a student sitting on a stack of books reading.",
    asset: illustration1,
  },
  {
    id: "admin-planning",
    title: "Administrative clarity",
    subtitle: "Simplified school operations for vice-principals and staff.",
    alt: "Illustration of administrators planning on a board.",
    asset: illustration2,
  },
];
