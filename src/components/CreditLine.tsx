export function CreditLine({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-muted-foreground text-center leading-relaxed ${className}`}>
      Developed &amp; Programmed by{" "}
      <span className="font-medium text-foreground">Vivek Thapa</span>{" "}
      (
      <a
        href="mailto:itsvivekthapa@gmail.com"
        className="text-primary hover:underline focus-ring rounded-sm"
      >
        itsvivekthapa@gmail.com
      </a>
      ) and{" "}
      <span className="font-medium text-foreground">Nikunj Kumar</span>{" "}
      (
      <a
        href="mailto:nikunj.010218@kvsrodelhi.in"
        className="text-primary hover:underline focus-ring rounded-sm"
      >
        nikunj.010218@kvsrodelhi.in
      </a>
      )
    </p>
  );
}
