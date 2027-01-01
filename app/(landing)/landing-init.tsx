"use client";
import { useEffect } from "react";

declare global { interface Window { landingInit?: () => void; landingTear?: (list: Iterable<Element>) => void; siteMotion?: () => (() => void) | void } }

const load = (src: string, then: () => void) => {
  const s = document.createElement("script");
  s.src = src;
  s.onload = then;
  document.body.append(s);
};

/**
 * Draws the stickers and tears the paper edges once the page is in place.
 * `watch`: draw again when it changes (a screen that swaps its content). Torn edges follow their paper when it grows.
 * Pages with the class "mv" also get the site motion (papers below the screen wait, scraps, drawings react).
 */
export function LandingInit({ watch }: { watch?: unknown }) {
  useEffect(() => {
    let stop: (() => void) | void;
    let gone = false;
    const move = () => {
      if (gone || !document.querySelector(".lp.mv")) return;
      const run = () => { if (!gone) stop = window.siteMotion?.(); };
      if (window.siteMotion) run();
      else if (!document.querySelector("script[data-site-motion]")) {
        load("/landing/site-motion.js", run);
        document.querySelector<HTMLElement>("script[src='/landing/site-motion.js']")?.setAttribute("data-site-motion", "");
      }
    };
    const draw = () => {
      window.landingInit?.();
      move();
    };
    if (window.landingInit) draw();
    else load("/landing/landing.js", draw);
    return () => {
      gone = true;
      stop?.();
    };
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
