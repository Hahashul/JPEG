"use server";

import * as check from "../server/check.ts";
import { csv } from "../server/csv.ts";
import { sendSoon } from "../server/emails.ts";
import { checkUpload, COPY, forgetGallery, links, soon, uploadLink } from "../server/images.ts";
import { randomPassword, withLogin } from "../server/logins.ts";
import { Refused } from "../server/refused.ts";
import { limit, only } from "../server/run.ts";
import { call, supabase } from "../server/supabase.ts";
import type {
  UploadLink, AdminPerson, AdminResult, AdminSettings, Announcement, DownloadFile, Faq, ImageLink, Page, PersonDetails, PhotoRow, Result, SiteSettings, Team,
} from "../types.ts";

type Rows<T> = { rows: T[]; total: number };
const EVERYONE = 100_000;
const page = (v: unknown) => check.whole(v ?? 1, "page", 1);

/** `search` looks in name, enrollment number, email and phone. Pages start at 1. */
export async function listPeople(input: { search?: string; eventId?: string; page?: number }): Promise<Result<Page<AdminPerson>>> {
  return only("admin", async () => {
    const n = page(input.page), size = 50;
    const found = await call<Rows<AdminPerson>>("people", {
      search: check.optional(input.search, "search"), event: input.eventId || undefined, size, offset: (n - 1) * size,
    });
    return { ...found, page: n, pageSize: size };
  });
}

export async function updatePerson(input: PersonDetails & { personId: string }): Promise<Result> {
  return only("admin", async (me) => {
    const person = check.id(input.personId);
    // An admin added by name and email has no student details. The database refuses this for participants.
    const bare = !input.enrollment && !input.phone && !input.branch && !input.year;
    const clean = bare
      ? { name: check.words(input.name, "name", "Write the full name."), email: check.email(input.email) }
      : check.details(input);
    const { emailId, old } = await call<{ emailId?: string; old?: object }>("person_update", { person, ...clean }, me.id);
    if (old) {
      // The old address may belong to a stranger: a new password closes it, and the new email cancels the old link.
      // shortcut: over the daily cap the old link lives until that email goes out; if it matters, send by hand first.
      const { error } = await supabase().auth.admin.updateUserById(person, { email: clean.email, password: randomPassword(), email_confirm: true });
      if (error) {
        await call("person_update", old, me.id);
        if (error.code === "email_exists") throw new Refused("known_email", "Someone else has this email.", "email");
        throw error;
      }
      sendSoon([emailId]);
    }
    return null;
  });
}

/** `eventIds` is the full new list. */
export async function changeRegistration(input: { personId: string; eventIds: string[] }): Promise<Result> {
  return only("admin", (me) => call("registration_change", { person: check.id(input.personId), events: check.eventIds(input.eventIds) }, me.id));
}

/** For admins, and for participants on their own payment. */
export async function viewScreenshot(input: { paymentId: string }): Promise<Result<ImageLink>> {
  return only("user", async (me) => {
    const path = await call<string>("screenshot", { payment: check.id(input.paymentId), person: me.id, admin: me.role !== "user" });
    const url = (await links("screenshots", [path])).get(path);
    if (!url) throw new Refused("not_found");
    return { url, expiresAt: soon() };
  });
}

export async function exportPeople(): Promise<Result<DownloadFile>> {
  return only("admin", async (me) => {
    const [{ rows }, settings] = await Promise.all([
      call<Rows<AdminPerson>>("people", { size: EVERYONE }),
      call<AdminSettings>("admin_settings"),
    ]);
    await call("log_export", { what: "people" }, me.id);
    const head = ["ID", "Name", "Enrollment", "Check", "Email", "Phone", "Branch", "Year", ...settings.events.map((e) => e.name), "Registered", "Late", "Login email"];
    const body = rows.map((p) => [
      p.code ?? "", p.name, p.enrollment, p.checkEnrollment ? "check" : "", p.email, p.phone, p.branch, p.year || "",
      ...settings.events.map((e) => (p.eventIds.includes(e.id) ? "yes" : "")),
      new Date(p.registeredAt).toLocaleString("en-GB", { timeZone: "Asia/Kolkata" }),
      p.payments.some((x) => x.late) ? "late" : "", p.loginEmail?.status ?? "",
    ]);
    return { filename: "people.csv", content: csv([head, ...body]) };
  });
}

export async function sendLoginEmail(input: { personIds: string[] }): Promise<Result<{ queued: number }>> {
  return only("admin", async () => {
    const queued = await call<string[]>("emails_queue", { people: check.ids(input.personIds, "personIds", 1000) });
    sendSoon(queued);
    return { queued: queued.length };
  });
}

type Me = { id: string; role: string };
/** Any address, registered or not. The answer is the same for all of them, the owner's included. */
async function emailTo(kind: "test", address: unknown, me: Me) {
  const email = check.email(address);
  await limit(`adminmail:${me.id}`, 30, 60);
  const send = (login?: string) => call<{ needsLogin?: boolean; emailId?: string }>("email_to", { kind, email, role: me.role, login }, me.id);
  let sent = await send();
  if (sent.needsLogin) {
    try {
      sent = await withLogin(email, send);
    } catch (error) {
      if (!(error instanceof Refused && error.code === "known_email")) throw error; // a login that is not ours to use: do nothing
      sent = {};
    }
  }
  sendSoon([sent.emailId]);
  return null;
}

/** A test email (the thank-you sample). It uses the daily cap. Only the owner. */
export async function sendTestEmail(input: { email: string }): Promise<Result> {
  return only("super_admin", (me) => emailTo("test", input.email, me));
}

/** The total only, for every admin. The owner's breakdown stays in getMoney. */
export async function getMoneyTotal(): Promise<Result<{ total: number }>> {
  return only("admin", async () => ({ total: (await call<{ total: number }>("money")).total }));
}

export async function listTeams(): Promise<Result<Team[]>> {
  return only("admin", () => call<Team[]>("teams_list"));
}

export async function listWithoutTeam(): Promise<Result<AdminPerson[]>> {
  return only("admin", async () => (await call<Rows<AdminPerson>>("people", { withoutTeam: true, size: EVERYONE })).rows);
}

/** Current values for the settings, announcement, FAQ and photo form screens. */
export async function getAdminSettings(): Promise<Result<AdminSettings>> {
  return only("admin", () => call<AdminSettings>("admin_settings"));
}

/** Without `id` it makes a new one. */
export async function saveAnnouncement(input: { id?: string; title: string; body: string; published: boolean }): Promise<Result<Announcement>> {
  return only("admin", (me) => call<Announcement>("announcement_save", {
    id: input.id ? check.id(input.id) : undefined,
    title: check.words(input.title, "title", "Write a title."),
    body: check.words(input.body, "body", "Write the text.", 5000),
    published: input.published === true,
  }, me.id));
}

export async function deleteAnnouncement(input: { id: string }): Promise<Result> {
  return only("admin", (me) => call("announcement_delete", { id: check.id(input.id) }, me.id));
}

const address = (v: unknown, field: string) => {
  const clean = check.optional(v, field, 500);
  return clean && check.pattern(clean, field, /^https:\/\/\S+$/, "Write the full address, starting with https://");
};
const whatsapp = (v: unknown, field: string) => {
  const clean = check.optional(v, field, 500);
  return clean && check.pattern(clean, field, /^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com\/channel)\/\S+$/, "Write the WhatsApp group link, like https://chat.whatsapp.com/...");
};

export async function saveSettings(input: SiteSettings): Promise<Result> {
  return only("admin", (me) => {
    const day = (v: unknown, field: string) => (v ? check.pattern(v, field, /^\d{4}-\d\d-\d\d$/, "Choose a day.") : "");
    const time = (v: unknown, field: string) => (v ? check.pattern(v, field, /^\d\d:\d\d$/, "Choose a time.") : "");
    return call("settings_save", {
      venue: check.optional(input.venue, "venue"),
      contact: { name: check.optional(input.contact?.name, "contactName"), phone: check.optional(input.contact?.phone, "contactPhone") },
      tagline: check.optional(input.tagline, "tagline"),
      about: check.optional(input.about, "about", 5000),
      privacyNote: check.optional(input.privacyNote, "privacyNote", 10_000),
      eventDate: day(input.eventDate, "eventDate"),
      schedule: check.optional(input.schedule, "schedule", 5000),
      prizes: check.optional(input.prizes, "prizes", 5000),
      previewTitle: check.optional(input.previewTitle, "previewTitle", 100),
      previewDescription: check.optional(input.previewDescription, "previewDescription", 300),
      previewImage: address(input.previewImage, "previewImage"),
      dailyEmailCap: check.whole(input.dailyEmailCap, "dailyEmailCap", me.role === "super_admin" ? 0 : 1, me.role === "super_admin" ? 100_000 : 450),
      events: check.list(input.events, "events", 50).map((v) => {
        const e = v as SiteSettings["events"][number];
        return {
          id: e.id,
          name: check.words(e.name, `${e.id}.name`, "Write the name of the event."),
          day: day(e.day, `${e.id}.day`),
          startTime: time(e.startTime, `${e.id}.startTime`),
          description: check.optional(e.description, `${e.id}.description`, 5000),
          rules: check.optional(e.rules, `${e.id}.rules`, 5000),
          schedule: check.optional(e.schedule, `${e.id}.schedule`, 5000),
          prizes: check.optional(e.prizes, `${e.id}.prizes`, 5000),
          whatsappLink: whatsapp(e.whatsappLink, `${e.id}.whatsappLink`),
          contactName: check.optional(e.contact?.name, `${e.id}.contactName`),
          contactPhone: check.optional(e.contact?.phone, `${e.id}.contactPhone`),
        };
      }),
    }, me.id);
  });
}

/** Replaces the whole list, in this order. */
export async function saveFaq(input: Faq[]): Promise<Result> {
  return only("admin", (me) => call("faq_save", {
    items: check.list(input, "question", 100).map((v) => {
      const { question, answer } = v as Faq;
      return { question: check.words(question, "question", "Write the question.", 500), answer: check.words(answer, "answer", "Write the answer.", 5000) };
    }),
  }, me.id));
}

/** `deadline` is India time, as a datetime-local input gives it: 2027-01-31T18:00 */
export async function setPhotoForm(input: { open: boolean; deadline: string | null }): Promise<Result> {
  return only("admin", (me) => {
    const open = input.open === true;
    if (open && !input.deadline) throw new Refused("invalid", "Set a deadline first.", "deadline");
    const deadline = input.deadline ? check.pattern(input.deadline, "deadline", /^\d{4}-\d\d-\d\dT\d\d:\d\d$/, "Choose a day and a time.") : "";
    return call("photo_form_save", { open, deadline }, me.id);
  });
}

type StoredPhoto = PhotoRow & { path: string };
const PHOTOS_SHOWN = 30; // the free plan allows 5 GB of downloads a month

export async function listPhotos(input: { page?: number }): Promise<Result<Page<PhotoRow>>> {
  return only("admin", async () => {
    const n = page(input.page), size = 100;
    const { rows, total } = await call<Rows<StoredPhoto>>("photos_list", { size, offset: (n - 1) * size });
    return { rows: rows.map(({ personId, code, name, enrollment, submittedAt, show, hasCopy }) => ({ personId, code, name, enrollment, submittedAt, show, hasCopy })), total, page: n, pageSize: size };
  });
}

/** One person to view a photo, up to 100 for "Download all". */
export async function getPhotoLinks(input: { personIds: string[] }): Promise<Result<(ImageLink & { personId: string; filename: string })[]>> {
  return only("admin", async () => {
    const people = check.ids(input.personIds, "personIds", 100);
    const { rows } = await call<Rows<StoredPhoto>>("photos_list", { people, size: 100 });
    const urls = await links("photos", rows.map((r) => r.path));
    const expiresAt = soon();
    return rows.filter((r) => urls.has(r.path)).map((r) => ({
      personId: r.personId, url: urls.get(r.path)!, expiresAt,
      filename: `${r.enrollment} ${r.name.replace(/[^\p{L}\p{M}\p{N} ]/gu, "")}.jpg`,
    }));
  });
}

/** Winners of every event, published or not. Find people with listPeople and teams with listTeams. */
export async function getResults(): Promise<Result<AdminResult[]>> {
  return only("admin", () => call<AdminResult[]>("results_list"));
}

/** Replaces the winners of one event. Each winner is a person or a team. `published` shows them on the landing page. */
export async function saveResults(input: {
  eventId: string; winners: { place: number; personId?: string; teamId?: string }[]; published: boolean;
}): Promise<Result> {
  return only("admin", (me) => {
    const winners = check.list(input.winners, "winners", 10).map((v) => {
      const w = v as (typeof input.winners)[number];
      if (!!w.personId === !!w.teamId) throw new Refused("invalid", "Choose a person or a team.", "winners");
      return { place: check.whole(w.place, "winners", 1, 10), personId: w.personId && check.id(w.personId), teamId: w.teamId && check.id(w.teamId) };
    });
    if (new Set(winners.map((w) => w.personId ?? w.teamId)).size < winners.length) throw new Refused("invalid", "Each winner can be listed once.", "winners");
    return call("results_save", { eventId: check.words(input.eventId, "eventId", "Choose an event."), winners, published: input.published === true }, me.id);
  });
}

/** After the event. On: each registered person can print a certificate for each event, from the dashboard. */
export async function setCertificates(input: { on: boolean }): Promise<Result> {
  return only("admin", (me) => call("certificates_set", { on: input.on === true }, me.id));
}

/**
 * Before a photo can be shown it needs a small copy (100 KB at most). Make it in the browser: shrink the photo with
 * uploadImage (frontend/upload.ts) to this place, then call submitGalleryCopy. A new photo from the person removes the copy.
 */
export async function startGalleryCopy(input: { personId: string }): Promise<Result<{ path: string; upload: UploadLink }>> {
  return only("admin", async (me) => {
    await limit(`copy:${me.id}`, 100, 60);
    const path = await call<string>("gallery_copy_start", { person: check.id(input.personId) }, me.id);
    return { path, upload: await uploadLink("photos", path, COPY) };
  });
}

export async function submitGalleryCopy(input: { personId: string; path: string }): Promise<Result> {
  return only("admin", async (me) => {
    const path = check.id(input.path), person = check.id(input.personId);
    await checkUpload("photos", path, COPY);
    await call("gallery_copy_save", { person, path }, me.id);
    forgetGallery();
    return null;
  });
}

/** The photos to show, at most 30, and whether the gallery is public. Sending the list again replaces it. */
export async function setGallery(input: { personIds: string[]; published: boolean }): Promise<Result> {
  return only("admin", async (me) => {
    const people = [...new Set(check.ids(input.personIds, "personIds", PHOTOS_SHOWN))];
    await call("gallery_save", { people, published: input.published === true }, me.id);
    forgetGallery();
    return null;
  });
}
