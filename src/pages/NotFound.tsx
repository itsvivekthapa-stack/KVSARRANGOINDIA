import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const NotFound = () => {
  useDocumentTitle("Page not found");
  return (
    <div className="min-h-dvh flex flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 dotted-bg flex items-center justify-center px-4 py-12">
        <div className="institutional-card w-full max-w-md p-8 sm:p-10 text-center animate-fade-up">
          <p className="text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-3">
            Error 404
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-foreground mb-3">
            Page not found
          </h1>
          <p className="text-sm text-muted-foreground mb-7 leading-relaxed">
            The page you are looking for does not exist or has been moved.
          </p>
          <Button asChild size="lg" className="gap-2">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
};

export default NotFound;
