import { CreditLine } from "@/components/CreditLine";

export function SiteFooter() {
  return (
    <footer className="border-t border-border mt-16 py-8">
      <div className="container text-center">
        <div className="gold-rule mb-6 mx-auto w-32" />
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
          Official Application · Kendriya Vidyalaya Sangathan
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          तत् त्वं पूषन् अपावृणु · {new Date().getFullYear()}
        </p>
        <CreditLine className="mt-4 max-w-2xl mx-auto" />
      </div>
    </footer>
  );
}
