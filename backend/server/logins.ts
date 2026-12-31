import { randomBytes } from "node:crypto";
import { Refused } from "./refused.ts";
import { call, supabase } from "./supabase.ts";

export const randomPassword = () => randomBytes(32).toString("base64url");

/** Makes a login, then does the work that needs it. When that fails, the login goes too. */
export async function withLogin<T>(email: string, work: (login: string) => Promise<T>): Promise<T> {
  const users = supabase().auth.admin;
  const { data, error } = await users.createUser({ email, password: randomPassword(), email_confirm: true });
  let login = data.user?.id ?? null;
  if (error) {
    if (error.code === "email_address_invalid" || error.code === "validation_failed") throw new Refused("invalid", "This email address does not work. Check it.", "email");
    if (error.code !== "email_exists") throw error;
    login = await call<string | null>("spare_login", { email });
    if (!login) throw new Refused("known_email", undefined, "email");
  }
  try {
    return await work(login!);
  } catch (error) {
    // When the work was saved after all, the database refuses this, because the profile needs the login.
    await users.deleteUser(login!).catch(() => {});
    throw error;
  }
}
