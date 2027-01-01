"use client";
import { useEffect } from "react";

declare global { interface Window { landingMotion?: () => (() => void) | void } }

let pending: ReturnType<typeof setTimeout> | undefined;
let stop: (() => void) | void;

/** Loads the landing page motion: the arriving papers, hover and tap, the price tabs with the pocket, and the warm-up round. The page is complete markup without it. */
export function LandingLive() {
  useEffect(() => {
    clearTimeout(pending); // React may run this twice in development: keep the first run
    const start = () => {
      if (!stop) stop = window.landingMotion?.();
    };
    const drawn = () => !!document.querySelector(".lp [data-st] i"); // landing.js has drawn the stickers
    let wait = 0;
    const ready = () => {
      if (!window.landingMotion) return;
      if (drawn()) return start();
      if (wait++ < 100) setTimeout(ready, 50);
    };
    if (window.landingMotion) ready();
    else {
      const s = document.createElement("script");
      s.src = "/landing/motion.js";
      s.onload = ready;
      document.body.append(s);
    }
    return () => {
      pending = setTimeout(() => {
        stop?.();
        stop = undefined;
      }, 0);
    };
  }, []);
  return null;
}
