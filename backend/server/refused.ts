import type { ErrorCode } from "../types.ts";

const MESSAGES = {
  invalid: "Check what you typed and try again.",
  limited: "Too many tries. Wait a while, then try again.",
  not_logged_in: "Log in first.",
  forbidden: "This page was not found.",
  closed: "Registration is closed.",
  seats_full: "No seats are left for an event you chose.",
  known_email: "This email is already registered. Log in to add an event.",
  known_enrollment: "This enrollment number is already registered. Log in to add an event.",
  quote_expired: "The time for this price is over. If you have paid, ask the contact person for help.",
  same_screenshot: "This screenshot was already used. Send the screenshot of your own payment.",
  bad_image: "This image did not arrive correctly. Choose a JPEG, PNG or WebP image and send it again.",
  wrong_login: "Wrong email or password.",
  link_used: "This link was already used or is too old. Ask for a new one.",
  wrong_code: "No team has this code. Check it with your friend.",
  team_full: "This team is already full.",
  already_in_team: "This person is already in a team.",
  in_team: "Take this person out of the team first.",
  has_photo: "This person has already sent a JPEG photo, so JPEG must stay.",
  not_found: "This was not found. Reload the page.",
  preview_outdated: "People or teams changed. Preview again.",
  failed: "That did not work. Try again in a moment.",
} satisfies Record<ErrorCode, string>;

// Reasons with their own sentence but no code of their own.
const SPECIAL: Record<string, [ErrorCode, string]> = {
  not_in_hunt: ["forbidden", "Only people registered for the Treasure Hunt can be in a team."],
  not_in_jpeg: ["forbidden", "Only people registered for JPEG can send a photo."],
  photo_closed: ["closed", "The photo form is closed."],
  no_upi: ["invalid", "Save the UPI ID first, then open registration."],
  other_admin: ["forbidden", "You cannot change another admin's details."],
};
const FIELDS: Record<string, string> = {
  eventIds: "Choose at least one event that is on offer.",
  amount: "This amount is not in use any more. Reload the page.",
};

/** An answer the user can act on. Anything else that is thrown becomes "failed" and goes to the server log. */
export class Refused extends Error {
  code: ErrorCode;
  field?: string;
  constructor(code: ErrorCode, message?: string, field?: string) {
    const special = SPECIAL[code];
    super(message ?? special?.[1] ?? (code === "invalid" && field ? FIELDS[field] : undefined) ?? MESSAGES[code]);
    this.code = special?.[0] ?? code;
    this.field = field;
  }
}
