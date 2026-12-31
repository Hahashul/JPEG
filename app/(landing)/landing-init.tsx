"use client";
import { useEffect } from "react";

declare global { interface Window { landingInit?: () => void; landingTear?: (list: Iterable<Element>) => void } }

/**
 * Draws the stickers and tears the paper edges once the page is in place.
 * `watch`: draw again when it changes (a screen that swaps its content). Torn edges follow their paper when it grows.
 */
export function LandingInit({ watch }: { watch?: unknown }) {
  useEffect(() => {
    const draw = () => window.landingInit?.();
    if (window.landingInit) draw();
    else {
      const s = document.createElement("script");
      s.src = "/landing/landing.js";
      s.onload = draw;
      document.body.append(s);
    }
  }, [watch]);
  useEffect(() => {
    let first = true;
    const watcher = new ResizeObserver((entries) => {
      if (first) return void (first = false);
      window.landingTear?.(entries.filter((e) => e.contentRect.width > 0).map((e) => e.target));
    });
    document.querySelectorAll("[data-tear]").forEach((e) => watcher.observe(e));
    return () => watcher.disconnect();
  }, [watch]);
  return null;
}
