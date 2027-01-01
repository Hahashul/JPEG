import { call, supabase, visitor } from "./supabase.ts";
import { io } from "./io.ts";

type Claimed = {
  id: string; email: string; kind: string; userId: string;
  name?: string; code?: string | null; venue?: string | null;
  branch?: string | null; year?: number | null; enrollment?: string | null; paid?: number | null;
  events?: { name: string; type: string; minTeam: number; maxTeam: number; day: string | null; startTime: string | null }[];
};
const TBA = "To be announced";
const when = (day: string | null, time: string | null) => !day ? TBA
  : new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }) + (time ? `, ${time}` : "");

/** The owner's Test button sends the thank-you design with made-up details: nobody is registered and no real ID is shown. */
const SAMPLE = {
  mail: "thanks", name: "Sample Student", code: "JPEG-001", venue: TBA,
  events: [
    { name: "Treasure Hunt", who: "Team of 3 to 4", when: TBA },
    { name: "Rock Paper Scissor", who: "Solo", when: TBA },
    { name: "JPEG", who: "Solo", when: TBA },
  ],
  branch: "Artificial Intelligence", year: "2nd year", enrollment: "BTXX25O0000", paid: "₹149",
};

const ORDINAL = ["", "1st", "2nd", "3rd", "4th", "5th", "6th"];

/**
 * What the email template shows, kept on the login. Only for the email, never for permissions.
 * mail picks the email: welcome (first registration), invite (no events yet), thanks (events added later), reset (forgot password).
 */
const forTemplate = ({ kind, name, code, venue, events, branch, year, enrollment, paid }: Claimed) => {
  if (kind === "test") return SAMPLE;
  if (kind !== "login" && kind !== "thanks") return { mail: "reset", events: null };
  const list = events?.length
    ? events.map((e) => ({ name: e.name, who: e.type === "team" ? `Team of ${e.minTeam} to ${e.maxTeam}` : "Solo", when: when(e.day, e.startTime) }))
    : null; // no events: the short "choose your password" email
  // Unknown things are null, which also clears what an earlier email saved.
  return {
    mail: kind === "thanks" ? "thanks" : list ? "welcome" : "invite", name, code, venue: venue || TBA, events: list,
    branch: branch || null, year: year ? `${ORDINAL[year]} year` : null, enrollment: enrollment || null, paid: paid ? `₹${paid}` : null,
  };
};

/** Sends waiting emails, within the daily cap. Supabase writes them and makes a link that works once. */
export async function sendEmails(ids?: string[], limit = 30) {
  const claimed = await call<Claimed[]>("emails_claim", { ids, limit, thanks: true }); // thanks: this version can send that email
  for (let i = 0; i < claimed.length; i += 5) {
    await Promise.all(claimed.slice(i, i + 5).map(async (mail) => {
      const { id, email, kind } = mail;
      // The thank-you and test emails use Supabase's "magic link" template, so they do not cancel the person's real login link.
      // If the data cannot be saved, nothing is sent: the email counts as failed and is tried again.
      let { error } = await supabase().auth.admin.updateUserById(mail.userId, { user_metadata: forTemplate(mail) });
      if (!error) ({ error } = kind === "test" || kind === "thanks"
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
