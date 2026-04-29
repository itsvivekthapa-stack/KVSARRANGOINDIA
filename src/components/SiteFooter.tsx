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
        <div className="flex flex-col sm:flex-row items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground mt-4">
          <p>
            Developed by <span className="font-medium text-foreground">Nikunj Kumar</span> ·{" "}
            <a
              href="mailto:nikunj.010218@kvsrodelhi.in"
              className="text-primary hover:underline focus-ring rounded-sm"
            >
              nikunj.010218@kvsrodelhi.in
            </a>
          </p>
          <span className="hidden sm:inline text-border">|</span>
          <p>
            Programmed by <span className="font-medium text-foreground">Vivek Thapa</span> ·{" "}
            <a
              href="mailto:itsvivekthapa@gmail.com"
              className="text-primary hover:underline focus-ring rounded-sm"
            >
              itsvivekthapa@gmail.com
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
