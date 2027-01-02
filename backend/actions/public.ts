"use server";

import { details, email, eventIds, pattern } from "../server/check.ts";
import { sendSoon } from "../server/emails.ts";
import { galleryPhotos } from "../server/images.ts";
import { io } from "../server/io.ts";
import { startQuote, submitQuote } from "../server/quotes.ts";
import { Refused } from "../server/refused.ts";
import { limit, limitAddress, open, sha256, startSession } from "../server/run.ts";
import { call, supabase, visitor } from "../server/supabase.ts";
import type { AfterLogin, GalleryPhoto, Landing, Quote, QuoteSubmission, RegistrationForm, Result } from "../types.ts";

export async function getLanding(): Promise<Result<Landing>> {
  return open(() => call<Landing>("landing"));
}

/** The photos an admin chose, with the name of the person. Empty until the gallery is published. */
export async function getGallery(): Promise<Result<GalleryPhoto[]>> {
  return open(async () => {
    await limitAddress("gallery", 600, 60);
    return galleryPhotos();
  });
}

/** Checks the form and returns the price, the QR and a place for the screenshot. */
export async function startRegistration(input: RegistrationForm): Promise<Result<Quote>> {
  return open(async () => {
    if (input.trap) throw new Refused("failed");
    await limitAddress("register", 600, 60);
    const form = details(input);
    await limit(`register:${form.email}`, 5, 60);
    const events = eventIds(input.eventIds);
    return startQuote({ events, form });
  });
}

export async function submitRegistration(input: QuoteSubmission): Promise<Result<{ email: string }>> {
  return open(() => submitQuote(input));
}

// Both email actions give the same answer for every address, also when it is limited.
async function sendLink(kind: "login" | "forgot_password", input: { email: string; trap: string }) {
  if (input.trap) return null;
  const address = email(input.email);
  await limitAddress("email", 100, 60);
  await limit(`email:${address}`, 30, 60);
  sendSoon([await call<string | null>("email_request", { kind, email: address })]);
  return null;
}

/** Gives the same answer for every address. */
export async function resendMyEmail(input: { email: string; trap: string }): Promise<Result> {
  return open(() => sendLink("login", input));
}

/** `token` comes from the link in the email. Logs the person in. */
export async function setPassword(input: { token: string; password: string }): Promise<Result<AfterLogin>> {
  return open(async () => {
    // Checked first, because the link works only once.
    const password = pattern(input.password, "password", /^[^]{8,72}$/, "Use a password with 8 to 72 characters.");
    if (Buffer.byteLength(password) > 72) throw new Refused("invalid", "This password is too long. Use a shorter one.", "password");
    const token_hash = pattern(input.token, "token", /^\S{1,500}$/, "Open the link in the email again.");
    await limitAddress("password", 300, 15);
    const { data, error } = await visitor().auth.verifyOtp({ token_hash, type: "recovery" });
    if (error && (error.status ?? 500) >= 500) throw error;
    if (error?.status === 429) throw new Refused("limited");
    if (error || !data.user) throw new Refused("link_used");
    const change = await supabase().auth.admin.updateUserById(data.user.id, { password });
    if (change.error?.code === "weak_password") throw new Refused("link_used", "This password is too easy to guess. Ask for a new link and choose another one.");
    if (change.error) throw change.error;
    // The record behind "Password set" in the admin lists. The password is already saved, so an older database without it must not fail this.
    await call("password_mark", { person: data.user.id }).catch(() => null);
    return startSession(data.user.id, true);
  });
}

export async function logIn(input: { email: string; password: string }): Promise<Result<AfterLogin>> {
  return open(async () => {
    const address = email(input.email);
    const password = pattern(input.password, "password", /^[^]{1,200}$/, "Write your password.");
    await limitAddress("login", 300, 15);
    await limit(`login:${address}:${await io.ip()}`, 10, 15);
    await limit(`login:${address}`, 300, 60); // high, so that strangers cannot lock someone out
    const { data, error } = await visitor().auth.signInWithPassword({ email: address, password });
    if (error?.code === "invalid_credentials") throw new Refused("wrong_login");
    if (error?.status === 429) throw new Refused("limited");
    if (error) throw error;
    return startSession(data.user.id, false);
  });
}

export async function logOut(): Promise<Result> {
  return open(async () => {
    const token = await io.getCookie();
    if (token) await call("session_end", { hash: sha256(token) });
    await io.setCookie(null);
    return null;
  });
}

/** Gives the same answer for every address. */
export async function forgotPassword(input: { email: string; trap: string }): Promise<Result> {
  return open(() => sendLink("forgot_password", input));
}
