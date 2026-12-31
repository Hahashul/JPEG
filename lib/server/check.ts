// Whatever a browser sends is checked here, whatever its type claims to be.
import { BRANCHES, cleanEmail, cleanEnrollment, cleanPhone, enrollmentOk, YEARS } from "../details.ts";
import type { PersonDetails } from "../types.ts";
import { Refused } from "./refused.ts";

export function words(v: unknown, field: string, message: string, max = 200) {
  const clean = optional(v, field, max);
  if (!clean) throw new Refused("invalid", message, field);
  return clean;
}
export function optional(v: unknown, field: string, max = 200) {
  const clean = typeof v === "string" ? v.trim() : "";
  if (clean.length > max) throw new Refused("invalid", `Use at most ${max} characters here.`, field);
  return clean;
}
export function whole(v: unknown, field: string, min: number, max = 100_000) {
  if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw new Refused("invalid", `Write a whole number from ${min} to ${max}.`, field);
  return v as number;
}
export function oneOf(v: unknown, field: string, allowed: readonly string[], message: string) {
  if (typeof v !== "string" || !allowed.includes(v)) throw new Refused("invalid", message, field);
  return v;
}
export function pattern(v: unknown, field: string, regex: RegExp, message: string) {
  if (typeof v !== "string" || !regex.test(v)) throw new Refused("invalid", message, field);
  return v;
}
export function list(v: unknown, field: string, max: number) {
  if (!Array.isArray(v) || v.length > max) throw new Refused("invalid", `Send at most ${max} at a time.`, field);
  return v as unknown[];
}
export const id = (v: unknown) => {
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) throw new Refused("not_found");
  return v;
};
export const ids = (v: unknown, field: string, max: number) => list(v, field, max).map(id);
export const eventIds = (v: unknown) => list(v, "eventIds", 50).map((e) => words(e, "eventIds", "Choose at least one event."));

export const email = (v: unknown) =>
  pattern(cleanEmail(typeof v === "string" ? v : "").slice(0, 201), "email", /^(?=.{3,200}$)[^\s@]+@[^\s@]+\.[^\s@]+$/, "Write the full email address, like name@gmail.com.");

export function details(v: PersonDetails): PersonDetails {
  const enrollment = cleanEnrollment(words(v.enrollment, "enrollment", "Write your enrollment number."));
  if (!enrollmentOk(enrollment)) throw new Refused("invalid", "Write the enrollment number with 6 to 20 letters and digits.", "enrollment");
  const phone = cleanPhone(words(v.phone, "phone", "Write your phone number."));
  if (!phone) throw new Refused("invalid", "Write the phone number with 10 digits.", "phone");
  return {
    name: words(v.name, "name", "Write your full name."),
    enrollment,
    email: email(v.email),
    phone,
    branch: oneOf(v.branch, "branch", BRANCHES, "Choose your branch."),
    year: whole(v.year, "year", 1, YEARS.length),
  };
}
