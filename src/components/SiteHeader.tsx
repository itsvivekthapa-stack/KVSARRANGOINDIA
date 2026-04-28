import { Link } from "react-router-dom";
import { Brand } from "./Brand";

interface SiteHeaderProps {
  right?: React.ReactNode;
}

export function SiteHeader({ right }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full bg-background/85 backdrop-blur border-b border-border">
      <div className="container flex h-16 sm:h-20 items-center justify-between gap-4">
        <Link to="/" className="focus-ring rounded-md">
          <Brand size="md" subtitle="Kendriya Vidyalaya Sangathan" />
        </Link>
        <div className="flex items-center gap-3">{right}</div>
      </div>
      <div className="gold-rule" />
    </header>
  );
}
