"use server";

import { randomUUID } from "node:crypto";
import * as check from "../server/check.ts";
import { sendSoon } from "../server/emails.ts";
import { links, removeFiles, saveImage, type Bucket } from "../server/images.ts";
import { withLogin } from "../server/logins.ts";
import { Refused } from "../server/refused.ts";
import { only } from "../server/run.ts";
import { call, supabase } from "../server/supabase.ts";
import { planTeams, type TeamsState } from "../server/team-plan.ts";
import type { Backup, Money, OwnerSettings, PersonDetails, Prices, Result, TeamPlan } from "../types.ts";

/** Only the owner gets ok: the admin top bar shows its extra link on this, decided on the server. */
export async function isOwner(): Promise<Result<true>> {
  return only("super_admin", async () => true as const);
}

/** Current values for the owner page. */
export async function getOwnerSettings(): Promise<Result<OwnerSettings>> {
  return only("super_admin", async () => {
    type Stored = Omit<OwnerSettings, "qrSlots"> & { qrSlots: { amount: number; inUse: boolean; path: string | null }[] };
    const { qrSlots, ...rest } = await call<Stored>("owner_settings");
    const urls = await links("qr", qrSlots.flatMap((s) => s.path ?? []));
    return { ...rest, qrSlots: qrSlots.map(({ path, ...s }) => ({ ...s, imageUrl: (path && urls.get(path)) || null })) };
  });
}

export async function savePrices(input: Prices): Promise<Result> {
  return only("super_admin", (me) => call("prices_save", {
    events: check.list(input.events, "events", 50).map((v) => {
      const { id, price } = v as Prices["events"][number];
      return { id, price: check.whole(price, id, 1) };
    }),
    allThreePrice: check.whole(input.allThreePrice, "allThreePrice", 1),
    clubFee: check.whole(input.clubFee, "clubFee", 1),
  }, me.id));
}

/** A new UPI ID switches off all uploaded QR images. */
export async function saveUpi(input: { upiId: string; payeeName: string }): Promise<Result> {
  return only("super_admin", (me) => call("upi_save", {
    upiId: check.pattern(input.upiId?.trim?.(), "upiId", /^[\w.-]{2,256}@[a-z0-9]{2,64}$/i, "A UPI ID looks like name@bank."),
    payeeName: check.optional(input.payeeName, "payeeName", 100),
  }, me.id));
}

/** `file`: JPEG, PNG or WebP, at most 400 KB. */
export async function saveQrImage(input: { amount: number; file: File }): Promise<Result> {
  return only("super_admin", async (me) => {
    const path = randomUUID();
    await saveImage("qr", path, input.file);
    try {
      return await call("qr_save", { amount: check.whole(input.amount, "amount", 1, 10_000_000), path }, me.id);
    } catch (error) {
      await removeFiles("qr", [path]);
      throw error;
    }
  });
}

export async function removeQrImage(input: { amount: number }): Promise<Result> {
  return only("super_admin", (me) => call("qr_remove", { amount: check.whole(input.amount, "amount", 1, 10_000_000) }, me.id));
}

/** Without `eventId` it opens or closes the whole site. */
export async function setOpen(input: { eventId?: string; open: boolean }): Promise<Result> {
  return only("super_admin", (me) => call("open_set", { event: input.eventId, open: input.open === true }, me.id));
}

export async function getMoney(): Promise<Result<Money>> {
  return only("super_admin", () => call<Money>("money"));
}

export async function addClubMember(input: PersonDetails): Promise<Result> {
  return only("super_admin", async (me) => {
    const person = check.details(input);
    const { emailId } = await withLogin(person.email, (login) => call<{ emailId: string }>("club_add", { ...person, login }, me.id));
    sendSoon([emailId]);
    return null;
  });
}

/** Changes nothing. */
export async function previewTeams(): Promise<Result<TeamPlan>> {
  return only("super_admin", async () => {
    const state = await call<TeamsState>("teams_state");
    const { filled, made, left } = planTeams(state);
    const names = (people: { name: string }[]) => people.map((p) => p.name);
    return {
      previewId: state.key,
      filled: filled.map(({ team, added }) => ({ teamId: team.id, teamCode: team.code, joinCode: team.joinCode, members: names(team.members), added: names(added) })),
      made: made.map((members) => ({ members: names(members) })),
      left: names(left),
    };
  });
}

export async function confirmTeams(input: { previewId: string }): Promise<Result> {
  return only("super_admin", async (me) => {
    // The same people and teams give the same plan. The database checks once more that they are the same.
    const state = await call<TeamsState>("teams_state");
    if (state.key !== input.previewId) throw new Refused("preview_outdated");
    const { filled, made } = planTeams(state);
    const ids = (people: { id: string }[]) => people.map((p) => p.id);
    return call("teams_apply", { key: state.key, filled: filled.map(({ team, added }) => ({ teamId: team.id, added: ids(added) })), made: made.map(ids) }, me.id);
  });
}

/** `teamId` null takes the person out of their team. */
export async function movePerson(input: { personId: string; teamId: string | null }): Promise<Result> {
  return only("super_admin", (me) => call("person_move", { person: check.id(input.personId), team: input.teamId === null ? null : check.id(input.teamId) }, me.id));
}

/** Makes a login and sends the set-password email. Someone already registered just becomes an admin. */
export async function addAdmin(input: { name: string; email: string }): Promise<Result> {
  return only("super_admin", async (me) => {
    const person = { name: check.words(input.name, "name", "Write the full name."), email: check.email(input.email) };
    const add = (login?: string) => call<{ needsLogin?: boolean; emailId?: string }>("admin_add", { ...person, login }, me.id);
    let added = await add();
    if (added.needsLogin) added = await withLogin(person.email, add);
    sendSoon([added.emailId]);
    return null;
  });
}

/** Someone who registered for events stays a participant. */
export async function removeAdmin(input: { personId: string }): Promise<Result> {
  return only("super_admin", async (me) => {
    const person = check.id(input.personId);
    const { deleteLogin } = await call<{ deleteLogin?: boolean }>("admin_remove", { person }, me.id);
    if (deleteLogin) {
      // Without a profile the login opens nothing, so a failure here is only untidy.
      const { error } = await supabase().auth.admin.deleteUser(person);
      if (error) console.error(error);
    }
    return null;
  });
}

/** Images added since the last backup, or all of them. */
export async function exportBackup(input: { allImages?: boolean } = {}): Promise<Result<Backup>> {
  return only("super_admin", async (me) => {
    const { tables, images } = await call<{ tables: object; images: { bucket: Bucket; path: string }[] }>("backup", { all: input.allImages === true }, me.id);
    await call("log_export", { what: "backup" }, me.id);
    const found = await Promise.all([...Map.groupBy(images, (i) => i.bucket)].map(async ([bucket, list]) =>
      // An hour, because hundreds of images take longer than the usual five minutes.
      [...(await links(bucket, list.map((i) => i.path), 3600))].map(([path, url]) => ({ filename: `${bucket}/${path}.jpg`, url }))));
    return { filename: `backup-${new Date().toISOString().slice(0, 10)}.json`, content: JSON.stringify(tables, null, 1), images: found.flat() };
  });
}
