import type { AfterLogin, Result } from "../types.ts";
import { io } from "./io.ts";
import { createHash, randomBytes } from "node:crypto";
import { Refused } from "./refused.ts";
import { call } from "./supabase.ts";

type Role = "user" | "admin" | "super_admin";
type Me = { id: string; role: Role };
const LEVEL = { user: 1, admin: 2, super_admin: 3 };

export const sha256 = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");

async function answer<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (!(error instanceof Refused)) console.error(error);
    const { code, message, field } = error instanceof Refused ? error : new Refused("failed");
    return { ok: false, code, message, field };
  }
}

/** For actions that anyone may call. */
export async function open<T>(work: () => Promise<T>) {
  await io.dynamic();
  return answer(work);
}

/** For everyone else. The role is read from the database each time, so a removed admin is out at once. */
export async function only<T>(role: Role, work: (me: Me) => Promise<T>) {
  await io.dynamic();
  return answer(async () => {
    const token = await io.getCookie();
    const me = token ? await call<Me | null>("session_person", { hash: sha256(token) }) : null;
    // The owner's actions give every other person the same answer, logged in or not.
    if (!me && role !== "super_admin") throw new Refused("not_logged_in");
    if (!me || LEVEL[me.role] < LEVEL[role]) throw new Refused("forbidden");
    return work(me);
  });
}

/** `fresh` logs out every other device. */
export async function startSession(person: string, fresh: boolean): Promise<AfterLogin> {
  const token = randomBytes(32).toString("base64url");
  const role = await call<Role | null>("session_start", { person, hash: sha256(token), fresh });
  if (!role) throw new Refused("wrong_login");
  await io.setCookie(token);
  return { next: { user: "/dashboard", admin: "/admin", super_admin: "/owner" }[role] };
}

/** At most `max` tries in `minutes`. */
export async function limit(key: string, max: number, minutes: number) {
  if (!(await call<boolean>("hit", { key, max, minutes }))) throw new Refused("limited");
}
/** Generous, because the whole college may share one internet address. */
export const limitAddress = async (what: string, max: number, minutes: number) => limit(`${what}:${await io.ip()}`, max, minutes);
