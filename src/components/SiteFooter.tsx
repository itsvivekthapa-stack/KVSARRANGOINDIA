import { CreditLine } from "@/components/CreditLine";

export function SiteFooter({ home = false }: { home?: boolean }) {
  return (
    <footer className="mt-12 sm:mt-16">
      <div className="footer-band py-3 sm:py-4 px-4">
        <div className="container">
          <CreditLine inverted variant={home ? "home" : "default"} />
        </div>
      </div>
    </footer>
  );
}
