"use client";
import { useEffect } from "react";
import { rupees } from "@/frontend/components/format";

const digits = (s: string | null | undefined) => Number((s ?? "").replace(/\D/g, "")) || 0;
const hands = ["rock", "paper", "scissors"] as const;
const beats: Record<string, string> = { rock: "scissors", paper: "rock", scissors: "paper" };

/**
 * The landing page touches: price tabs tear off into the pocket, and the warm-up round of Rock Paper Scissor.
 * Everything is plain page markup that reads fine without this.
 */
export function LandingLive() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp");
    const pocket = root?.querySelector<HTMLElement>(".pkt");
    if (!root || !pocket) return;
    const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Tabs and the pocket
    const posters = [...root.querySelectorAll<HTMLElement>(".ev > .p")];
    const rows = [...pocket.querySelectorAll<HTMLElement>(".rc > div")]; // 3 events, the all-three line, the total
    const pocketTabs = [...pocket.querySelectorAll<HTMLElement>(".tab")];
    const prices = [0, 1, 2].map((i) => digits(rows[i]?.lastElementChild?.textContent));
    const sum = prices.reduce((a, b) => a + b, 0);
    const total = rows[4]?.querySelector<HTMLElement>("b");
    if (total && !total.dataset.all) total.dataset.all = total.textContent ?? ""; // the page's own all-three price, kept if this runs twice
    const all = digits(total?.dataset.all) || sum;
    const torn: (HTMLElement | null)[] = [null, null, null];
    const name = (i: number) => posters[i]?.querySelector("h3")?.textContent ?? "";

    const draw = () => {
      const on = torn.map(Boolean);
      const full = on.every(Boolean);
      const now = full ? all : prices.reduce((a, p, i) => a + (on[i] ? p : 0), 0);
      [0, 1, 2].forEach((i) => {
        rows[i]?.classList.toggle("off", !on[i]);
        pocketTabs[i]?.classList.toggle("in", on[i]);
        // One stop per poster for the keyboard: the torn stub, else the first whole tab.
        posters[i]?.querySelectorAll<HTMLElement>(".tabs b").forEach((b) => b.removeAttribute("tabindex"));
        const stop = torn[i] ?? posters[i]?.querySelector<HTMLElement>(".tabs b:not(.g)");
        stop?.setAttribute("tabindex", "0");
        stop?.setAttribute("aria-pressed", String(on[i]));
      });
      rows[3]?.classList.toggle("off", !full);
      if (total && total.textContent !== rupees(now)) {
        total.textContent = rupees(now);
        total.classList.remove("fresh");
        void total.offsetWidth;
        total.classList.add("fresh");
      }
    };

    posters.forEach((poster, i) => {
      poster.querySelectorAll<HTMLElement>(".tabs b:not(.g)").forEach((b) => {
        b.setAttribute("role", "button");
        b.setAttribute("aria-label", `${name(i)} ${b.textContent}`);
      });
    });
    root.classList.add("live");
    draw();

    const fly = (tab: HTMLElement) => {
      const holder = tab.parentElement!;
      const ghost = tab.cloneNode(true) as HTMLElement;
      ghost.removeAttribute("role");
      ghost.removeAttribute("tabindex");
      ghost.className = "fly";
      ghost.style.cssText = `left:${tab.offsetLeft}px;top:${tab.offsetTop}px;width:${tab.offsetWidth}px;height:${tab.offsetHeight}px`;
      holder.append(ghost);
      requestAnimationFrame(() => requestAnimationFrame(() => ghost.classList.add("gone")));
      setTimeout(() => ghost.remove(), 1200);
    };

    const onTab = (tab: HTMLElement) => {
      const i = posters.indexOf(tab.closest(".ev > .p") as HTMLElement);
      if (i < 0) return;
      if (tab.hasAttribute("data-torn")) {
        tab.removeAttribute("data-torn"); // put it back
        torn[i] = null;
      } else if (!torn[i]) {
        if (!calm()) fly(tab);
        tab.setAttribute("data-torn", "");
        torn[i] = tab;
      } else return;
      draw();
    };

    // Warm-up round
    const vs = root.querySelector<HTMLElement>(".vs");
    const setHand = (who: string, hand: string) => {
      const to = root.querySelector(`[data-hand="${who}"]`);
      const from = root.querySelector(`.hs .st:nth-child(${hands.indexOf(hand as (typeof hands)[number]) + 1})`);
      for (const part of [".s", ".c"]) {
        const a = to?.querySelector(part), b = from?.querySelector(part);
        if (a && b) a.innerHTML = b.innerHTML;
      }
    };
    const play = (mine: string) => {
      const wall = hands[Math.floor(Math.random() * hands.length)];
      setHand("you", mine);
      setHand("wall", wall);
      if (vs) {
        vs.textContent = mine === wall ? "A draw!" : beats[mine] === wall ? "You win!" : "The wall wins!";
        vs.classList.add("show");
      }
    };

    const click = (e: Event) => {
      const t = e.target as Element;
      const tab = t.closest<HTMLElement>(".tabs b:not(.g):not(.fly)");
      if (tab) return onTab(tab);
      const pick = t.closest<HTMLElement>("[data-pick]");
      if (pick) play(pick.dataset.pick!);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const t = (e.target as Element).closest<HTMLElement>(".tabs b, [data-pick]");
      if (!t) return;
      e.preventDefault();
      t.click();
    };
    root.addEventListener("click", click);
    root.addEventListener("keydown", key);
    return () => {
      root.removeEventListener("click", click);
      root.removeEventListener("keydown", key);
      root.classList.remove("live");
    };
  }, []);
  return null;
}
