"use server";

import { eventIds, words } from "../server/check.ts";
import { checkUpload, forgetGallery, uploadLink } from "../server/images.ts";
import { startQuote, submitQuote } from "../server/quotes.ts";
import { Refused } from "../server/refused.ts";
import { limit, only } from "../server/run.ts";
import { call } from "../server/supabase.ts";
import type { Dashboard, Quote, QuoteSubmission, Result, Team, UploadLink } from "../types.ts";

export async function getDashboard(): Promise<Result<Dashboard>> {
  return only("user", (me) => call<Dashboard>("dashboard", { person: me.id }));
}

export async function startUpgrade(input: { eventIds: string[] }): Promise<Result<Quote>> {
  return only("user", async (me) => {
    await limit(`upgrade:${me.id}`, 30, 60);
    return startQuote({ events: eventIds(input.eventIds), person: me.id });
  });
}

export async function submitUpgrade(input: QuoteSubmission): Promise<Result> {
  return only("user", async (me) => {
    await submitQuote(input, me.id);
    return null;
  });
}

export async function createTeam(): Promise<Result<Team>> {
  return only("user", (me) => call<Team>("team_create", { person: me.id }));
}

export async function joinTeam(input: { code: string }): Promise<Result<Team>> {
  return only("user", async (me) => {
    await limit(`join:${me.id}`, 20, 10);
    return call<Team>("team_join", { person: me.id, code: words(input.code, "code", "Write the team code.").toUpperCase() });
  });
}

export async function startPhotoUpload(): Promise<Result<UploadLink>> {
  return only("user", async (me) => {
    await limit(`photo:${me.id}`, 20, 60);
    return uploadLink("photos", await call<string>("photo_start", { person: me.id }));
  });
}

/** Call after uploadImage has put the photo in the place from startPhotoUpload. */
export async function submitPhoto(): Promise<Result<{ submittedAt: string }>> {
  return only("user", async (me) => {
    const path = await call<string | null>("photo_pending", { person: me.id });
    if (!path) throw new Refused("bad_image");
    await checkUpload("photos", path);
    const submittedAt = await call<string>("photo_submit", { person: me.id, path });
    forgetGallery(); // a replaced photo leaves the gallery
    return { submittedAt };
  });
}
