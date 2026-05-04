import { CreditLine } from "@/components/CreditLine";

export function SiteFooter() {
  return (
    <footer className="mt-16">
      <div className="footer-band py-4 px-4">
        <div className="container">
          <CreditLine inverted />
        </div>
      </div>
    </footer>
  );
}
