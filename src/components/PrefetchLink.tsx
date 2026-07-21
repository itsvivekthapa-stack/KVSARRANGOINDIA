import { forwardRef, useEffect, useRef } from "react";
import { Link, LinkProps, useNavigate } from "react-router-dom";
import { prefetchRoute } from "@/lib/prefetch";
import { startViewTransition } from "@/lib/viewTransition";

/**
 * Drop-in replacement for react-router's <Link> that:
 *  1. Prefetches the target route chunk when the link is hovered, focused,
 *     or scrolled into view (whichever happens first).
 *  2. Uses the View Transitions API for a native-app-style crossfade.
 *
 * Safe to nest inside existing markup — no visual change.
 */
export const PrefetchLink = forwardRef<HTMLAnchorElement, LinkProps>(
  function PrefetchLink({ to, onClick, onMouseEnter, onFocus, ...rest }, ref) {
    const internalRef = useRef<HTMLAnchorElement | null>(null);
    const navigate = useNavigate();
    const href = typeof to === "string" ? to : (to as { pathname?: string }).pathname ?? "";

    useEffect(() => {
      const el = internalRef.current;
      if (!el || typeof IntersectionObserver === "undefined") return;
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              prefetchRoute(href);
              io.disconnect();
              break;
            }
          }
        },
        { rootMargin: "200px" },
      );
      io.observe(el);
      return () => io.disconnect();
    }, [href]);

    return (
      <Link
        {...rest}
        to={to}
        ref={(node) => {
          internalRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) (ref as React.MutableRefObject<HTMLAnchorElement | null>).current = node;
        }}
        onMouseEnter={(e) => { prefetchRoute(href); onMouseEnter?.(e); }}
        onFocus={(e) => { prefetchRoute(href); onFocus?.(e); }}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented) return;
          // Only intercept plain left-click, same-tab navigations
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          const target = (rest as { target?: string }).target;
          if (target && target !== "_self") return;
          e.preventDefault();
          startViewTransition(() => navigate(to));
        }}
      />
    );
  },
);
