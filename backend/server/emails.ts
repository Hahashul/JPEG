import { call, supabase, visitor } from "./supabase.ts";
import { io } from "./io.ts";

type Claimed = {
  id: string; email: string; kind: string; userId: string;
  name?: string; code?: string | null; venue?: string | null;
  events?: { name: string; type: string; minTeam: number; maxTeam: number; day: string | null; startTime: string | null }[];
};
const TBA = "To be announced";
const when = (day: string | null, time: string | null) => !day ? TBA
  : new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }) + (time ? `, ${time}` : "");

/** What the email template shows, kept on the login. Only for the email, never for permissions. */
const forTemplate = ({ kind, name, code, venue, events }: Claimed) => kind !== "login" ? { events: null } : {
  name, code, venue: venue || TBA,
  events: events?.length
    ? events.map((e) => ({ name: e.name, who: e.type === "team" ? `Team of ${e.minTeam} to ${e.maxTeam}` : "Solo", when: when(e.day, e.startTime) }))
    : null, // no events: the short "choose your password" email
};

/** Sends waiting emails, within the daily cap. Supabase writes them and makes a link that works once. */
export async function sendEmails(ids?: string[], limit = 30) {
  const claimed = await call<Claimed[]>("emails_claim", { ids, limit });
  for (let i = 0; i < claimed.length; i += 5) {
    await Promise.all(claimed.slice(i, i + 5).map(async (mail) => {
      const { id, email, kind } = mail;
      // A test email uses Supabase's "magic link" template, so it does not cancel the person's real login link.
      let { error } = kind === "test" ? { error: null } : await supabase().auth.admin.updateUserById(mail.userId, { user_metadata: forTemplate(mail) });
      // If the data cannot be saved, nothing is sent: the email counts as failed and is tried again.
      if (!error) ({ error } = kind === "test"
        ? await visitor().auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
        : await visitor().auth.resetPasswordForEmail(email));
      if (error) console.error("email not sent:", error.code ?? error.status);
      await call("email_done", { id, ok: !error });
    }));
  }
}
/** At once, but without making anyone wait. What fails or is over the cap goes out with the hourly job. */
export function sendSoon(ids: (string | null | undefined)[]) {
  const real = ids.filter((id) => id != null);
  if (real.length) io.later(() => sendEmails(real));
}
