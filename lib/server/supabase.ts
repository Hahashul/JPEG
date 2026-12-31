import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Refused } from "./refused.ts";
import type { ErrorCode } from "../types.ts";

function connect(key: "SUPABASE_SECRET_KEY" | "SUPABASE_PUBLISHABLE_KEY") {
  const url = process.env.SUPABASE_URL, value = process.env[key];
  if (!url || !value) throw new Error(`SUPABASE_URL or ${key} is not set`);
  return createClient(url, value, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

let shared: SupabaseClient | undefined;
/** Full rights. Never log anyone in with it: it would take over their rights. */
export const supabase = () => (shared ??= connect("SUPABASE_SECRET_KEY"));
/** For passwords and email links. A new one each time, because it remembers who logged in. */
export const visitor = () => connect("SUPABASE_PUBLISHABLE_KEY");

const RAISED = new Set<string>([
  "invalid", "limited", "closed", "seats_full", "known_email", "known_enrollment", "quote_expired", "same_screenshot", "bad_image", "wrong_code",
  "already_in_team", "in_team", "has_photo", "not_found", "preview_outdated", "forbidden", "not_in_hunt", "not_in_jpeg", "photo_closed", "no_upi", "other_admin",
]);

/** Runs a database function. `actor` is the admin named in the change log. */
export async function call<T = null>(name: string, p: object = {}, actor?: string): Promise<T> {
  const query = supabase().rpc(name, { p });
  const { data, error } = await (actor ? query.setHeader("x-actor", actor) : query);
  if (!error) return data as T;
  const { message } = error;
  if (RAISED.has(message)) throw new Refused(message as ErrorCode, undefined, error.details || undefined);
  if (message === "team is full") throw new Refused("team_full");
  if (error.code === "23505") { // two people at the same moment
    if (message.includes("profiles_email")) throw new Refused("known_email", undefined, "email");
    if (message.includes("unique_enrollment")) throw new Refused("known_enrollment", undefined, "enrollment");
    if (message.includes("fingerprint")) throw new Refused("same_screenshot");
    if (message.includes("team_members_pkey")) throw new Refused("already_in_team");
  }
  if (error.code === "23514" || error.code?.startsWith("22")) throw new Refused("invalid");
  throw new Error(`${name}: ${error.code} ${message}`);
}
