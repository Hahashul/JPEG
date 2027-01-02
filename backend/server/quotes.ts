import { renderSVG } from "uqr";
import type { Quote, QuoteSubmission } from "../types.ts";
import { id, pattern } from "./check.ts";
import { sendSoon } from "./emails.ts";
import { checkUpload, removeFiles, uploadLink } from "./images.ts";
import { withLogin } from "./logins.ts";
import { Refused } from "./refused.ts";
import { limit } from "./run.ts";
import { call } from "./supabase.ts";

export function upiQr(upiId: string, payeeName: string | null, amount: number) {
  const pay = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(payeeName ?? upiId)}&am=${amount}.00&cu=INR`;
  return `data:image/svg+xml,${encodeURIComponent(renderSVG(pay))}`;
}

type Started = { quoteId: string; amount: number; expiresAt: string; path: string; upiId: string; payeeName: string | null; qrPath?: string | null };

/** The price, the QR for exactly that price and a place for the screenshot. */
export async function startQuote(input: { events: string[]; form?: object; person?: string }): Promise<Quote> {
  const started = await call<Started>("quote_start", input);
  delete started.qrPath;
  const { path, ...quote } = started;
  // Always the code made from the UPI ID and this exact amount, even if an older uploaded image is still saved.
  return { ...quote, upload: await uploadLink("screenshots", path), qrSrc: upiQr(quote.upiId, quote.payeeName, quote.amount) };
}

export async function submitQuote(input: QuoteSubmission, person?: string) {
  const quote = { id: id(input.quoteId), person };
  const original = pattern(input.fingerprint, "file", /^[0-9a-f]{64}$/, "Choose the screenshot again.");
  await limit(`submit:${quote.id}`, 10, 60);
  const { path, email, submitted } = await call<{ path: string; email: string; submitted: boolean }>("quote_get", quote);
  if (submitted) return { email };

  const stored = await checkUpload("screenshots", path);
  const save = (login?: string) => call<{ emailId?: string | null }>("quote_submit", { ...quote, login, original, stored });
  try {
    const { emailId } = await (person ? save() : withLogin(email, save));
    sendSoon([emailId]);
  } catch (error) {
    // A double click: the other one was first.
    if ((await call<{ submitted: boolean }>("quote_get", quote).catch(() => null))?.submitted) return { email };
    // Frees the place for the right screenshot.
    if (error instanceof Refused && error.code === "same_screenshot") await removeFiles("screenshots", [path]);
    throw error;
  }
  return { email };
}
