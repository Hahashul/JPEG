import { rupees } from "@/frontend/components/format";
import type { Landing } from "@/backend/types";
import { landingHtml } from "./landing-html";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const plus = (iso: string, n: number) => new Date(day(iso).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const long = (d: Date) => d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** The landing page markup with prices and dates from the settings. Never throws: missing data leaves the words "To be announced". */
export function fillLanding(site: Landing | null): string {
  const events = site?.events ?? [];
  const price = (id: string) => events.find((e) => e.id === id)?.price;
  const prices = events.map((e) => e.price);
  const days = events.map((e) => e.day).filter((d): d is string => !!d).sort();
  const first = site?.eventDate ?? days[0] ?? null;
  const last = days.at(-1) && days.at(-1)! > (first ?? "") ? days.at(-1)! : first ? plus(first, 1) : null;
  const sum = ["treasure_hunt", "rps", "jpeg"].reduce((a, id) => a + (price(id) ?? 0), 0);
  const all = site?.allThreePrice;
  const dates = first && last
    ? { d1: String(day(first).getUTCDate()), d2: String(day(last).getUTCDate()),
        w1: `${day(first).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" })}, ${long(day(first))}`,
        w2: `${day(last).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" })}, ${long(day(last))}`,
        line: `${day(first).getUTCDate()} and ${day(last).getUTCDate()} ${long(day(last))}` }
    : { d1: "", d2: "", w1: "To be announced", w2: "To be announced", line: "To be announced" };
  const value: Record<string, string> = {
    p1: rupees(price("treasure_hunt") ?? 0), p2: rupees(price("rps") ?? 0), p3: rupees(price("jpeg") ?? 0),
    min: rupees(prices.length ? Math.min(...prices) : 0), all: rupees(all ?? 0), off: rupees(Math.max(0, sum - (all ?? sum))),
    when: dates.line.replace(/ (\w+ \d{4})$/, "<br>$1"), whenLine: dates.line,
    d1: dates.d1, d2: dates.d2, w1: dates.w1, w2: dates.w2,
  };
  return landingHtml.replace(/\{\{(\w+)\}\}/g, (_, k: string) => value[k] ?? "");
}
