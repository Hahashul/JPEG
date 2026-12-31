// What the server takes from Next.js. An object, so the tests can replace its parts and run the real actions.
import { cookies, headers } from "next/headers.js";
import { after, connection } from "next/server.js";

const NAME = "session";

export const io = {
  /** Every answer depends on the database, so nothing is made at build time. */
  dynamic: () => connection(),
  getCookie: async () => (await cookies()).get(NAME)?.value,
  setCookie: async (value: string | null) => {
    const jar = await cookies();
    if (value === null) jar.delete(NAME);
    else jar.set(NAME, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 14 * 24 * 3600 });
  },
  // shortcut: trusts the first address, which Vercel sets itself; check what the host sends if the site moves.
  ip: async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown",
  /** Runs after the answer has gone out. */
  later: (work: () => Promise<unknown>) => after(work),
};
