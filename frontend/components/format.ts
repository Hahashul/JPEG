export const TBA = "To be announced";

export const ordinal = (n: number) => {
  const end = n % 100 > 10 && n % 100 < 14 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${end}`;
};

/** Whole days from today (India date) to a day like 2027-01-30. Negative: it has passed. */
export const daysUntil = (day: string) =>
  Math.round((Date.parse(day) - Date.parse(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }))) / 86_400_000);

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** 2027-01-30 */
export const showDay = (day: string | null) =>
  day ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }) : TBA;

/** 14:00 */
export const showTime = (time: string | null) =>
  time ? new Date(`2027-01-01T${time}Z`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }) : TBA;

/** ISO date and time, shown in India time. */
export const showMoment = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** ISO date and time as a datetime-local input wants it, in India time. */
export const indiaInput = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).slice(0, 16).replace(" ", "T") : "";
