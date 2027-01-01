// The three emails as the owner pastes them into Supabase, shown with made-up data.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { renderTemplate } from "./go-template.ts";

const file = (name: string) => readFileSync(`database/${name}`, "utf8");
const vars = (Data: Record<string, unknown>) => ({ Data, Email: "sample@example.com", SiteURL: "https://site.example", TokenHash: "abc123" });
const events = [
  { name: "Treasure Hunt", who: "Team of 3 to 4", when: "Sat, 30 January, 10:30" },
  { name: "Rock Paper Scissor", who: "Solo", when: "To be announced" },
];
const person = { name: "Sample Student", code: "JPEG-001", venue: "Sample venue", events };
const more = { branch: "Sample Branch", year: "2nd year", enrollment: "SAMPLE0001", paid: "₹118" };
const BUTTON = "set-password?token=abc123";

const reset = (data: Record<string, unknown>) => renderTemplate(file("email-reset-password.html"), vars(data));
const resetSubject = (data: Record<string, unknown>) => renderTemplate(file("email-reset-password-subject.txt"), vars(data)).trim();
const magic = (data: Record<string, unknown>) => renderTemplate(file("email-magic-link.html"), vars(data));
const magicSubject = (data: Record<string, unknown>) => renderTemplate(file("email-magic-link-subject.txt"), vars(data)).trim();

test("templates: each file says first which Supabase template it goes in", () => {
  assert.match(file("email-reset-password.html"), /^<!-- Supabase > Authentication > Emails > Reset password\./);
  assert.match(file("email-magic-link.html"), /^<!-- Supabase > Authentication > Emails > Magic link\./);
});

test("welcome email: thank you, ID, events, venue and the password button", () => {
  const html = reset({ mail: "welcome", ...person });
  for (const text of ["Welcome to JPEG", "Sample Student", "JPEG-001", "Treasure Hunt", "Team of 3 to 4", "Sample venue", "Choose my password", BUTTON, "If you did not register"])
    assert.ok(html.includes(text), text);
  assert.ok(!html.includes("Reset your password") && !html.includes("<no value>"));
  assert.equal(resetSubject({ mail: "welcome", ...person }), "Welcome to JPEG, choose your password");
});

test("invite email: the short password email, no events", () => {
  const html = reset({ mail: "invite", name: "Sample", code: null, venue: "x", events: null });
  assert.ok(html.includes("Choose your password") && html.includes(BUTTON) && !html.includes("Venue") && !html.includes("Treasure"));
  assert.equal(resetSubject({ mail: "invite", events: null }), "Choose your JPEG password");
});

test("reset email: titled Reset your password, with the button, whatever details were saved before", () => {
  const html = reset({ mail: "reset", events: null, name: "Old", code: "JPEG-009" });
  for (const text of ["Reset your password", "Choose a new password", BUTTON, "If you did not ask for this"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes("Treasure") && !html.includes("JPEG-009"));
  assert.equal(resetSubject({ mail: "reset", events: null }), "Reset your JPEG password");
});

test("an older site (no mail saved) still gets the old two emails", () => {
  assert.ok(reset({ ...person }).includes("Welcome to JPEG"));
  assert.ok(reset({ events: null }).includes("Choose your password"));
});

test("thank-you email: events, ID and venue, and no button, link or password words", () => {
  const html = magic({ mail: "thanks", ...person });
  for (const text of ["Thank you for registering", "Sample Student", "JPEG-001", "Rock Paper Scissor", "Sample venue"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes("set-password") && !html.includes("Choose my password") && !html.includes("Reset") && !/href="https?:\/\/(?!jpeg-eta)/.test(html.replace(/href="mailto:[^"]*"/g, "")));
  assert.ok(!html.includes("<no value>"));
  assert.equal(magicSubject({ mail: "thanks", ...person }), "Thank you for registering for JPEG");
});

test("thank-you email: a person with no ID yet shows no ID and never the word null", () => {
  const html = magic({ mail: "thanks", ...person, code: null });
  assert.ok(!html.includes(">ID</span>") && !html.includes("JPEG-001") && !html.includes("null"));
});

test("the magic-link template is always the thank-you, never a plain test message", () => {
  const html = magic({ name: "Sample" });
  assert.ok(html.includes("Thank you for registering") && !html.includes("JPEG test email") && !html.includes("<no value>"));
  assert.equal(magicSubject({ name: "Sample" }), "Thank you for registering for JPEG");
});

test("player details: branch, year, enrollment and amount paid show when saved, and the rows are hidden when not", () => {
  for (const html of [magic({ mail: "thanks", ...person, ...more }), reset({ mail: "welcome", ...person, ...more })])
    for (const text of ["Branch / year", "Sample Branch, 2nd year", "SAMPLE0001", "Paid", "₹118", "JPEG-001"]) assert.ok(html.includes(text), text);
  for (const html of [magic({ mail: "thanks", ...person }), reset({ mail: "welcome", ...person }), magic({ mail: "thanks", ...person, year: "2nd year" })]) {
    assert.ok(!html.includes("Enrollment") && !html.includes("₹") && !html.includes("undefined") && !html.includes("<no value>"));
  }
  assert.ok(!magic({ mail: "thanks", ...person }).includes("Branch / year"));
  assert.ok(magic({ mail: "thanks", ...person, year: "2nd year" }).includes("Branch / year"));
});

test("emails: the pictures come from the live site and every one exists in public/", () => {
  for (const html of [magic({ mail: "thanks", ...person }), reset({ mail: "welcome", ...person }), reset({ mail: "reset" }), reset({ mail: "invite" })]) {
    const urls = [...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(urls.some((u) => /\/email\/hero-(thanks|welcome|key)\.gif$/.test(u)));
    for (const u of urls) {
      assert.ok(u.startsWith("https://jpeg-eta.vercel.app/"), u);
      assert.ok(existsSync(`public/${u.slice("https://jpeg-eta.vercel.app/".length)}`), u);
    }
  }
});

test("events: each event shows its own picture, time and the venue", () => {
  const html = magic({ mail: "thanks", ...person });
  for (const text of ["ev-treasure.png", "ev-rps.png", "Time: Sat, 30 January, 10:30", "Time: To be announced", "Sample venue"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes("ev-jpeg.png") && magic({ mail: "thanks", ...person, venue: null }).includes("To be announced</td>"));
});
