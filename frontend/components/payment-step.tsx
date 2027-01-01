"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { uploadImage } from "@/frontend/upload";
import type { Contact, ErrorCode, Quote, QuoteSubmission, Result } from "@/backend/types";
import { ActionForm } from "./form";
import { rupees, showMoment } from "./format";
import { checkImage, ImageField, pickedImage } from "./image";
import { PosterPay } from "./register-poster";
import { ContactLine, Img } from "./ui";

/** Price, QR and screenshot. Used by registration and by "add event". */
export function PaymentStep<T>({ quote, contact, submit, onDone, onBack, children, poster }: {
  quote: Quote;
  contact: Contact;
  submit: (input: QuoteSubmission) => Promise<Result<T>>;
  onDone: (data: T) => void;
  onBack: () => void;
  children?: ReactNode;
  /** Draw the poster look for people who are registering. Their email is shown, so they can check it. */
  poster?: { email?: string; note?: ReactNode };
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const uploaded = useRef<{ image: string; fingerprint: string } | null>(null);
  const [late, setLate] = useState(false);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), Date.parse(quote.expiresAt) - Date.now());
    return () => clearTimeout(timer);
  }, [quote.expiresAt]);

  // The upload place takes one image, so a second try with the same image must not upload it again.
  async function send(data: FormData): Promise<Result<T>> {
    const file = pickedImage(data);
    const image = [file.name, file.size, file.lastModified].join("|");
    if (uploaded.current?.image !== image) {
      const upload = await uploadImage(file, quote.upload);
      if (!upload.ok) return upload;
      uploaded.current = { image, fingerprint: upload.data.fingerprint };
    }
    const result = await submit({ quoteId: quote.quoteId, fingerprint: uploaded.current.fingerprint });
    if (!result.ok && (result.code === "same_screenshot" || result.code === "bad_image")) uploaded.current = null;
    return result;
  }

  const help = (code: ErrorCode) => (["quote_expired", "closed", "seats_full"].includes(code) ? <>Contact: <ContactLine contact={contact} /></> : null);

  const copy = () => navigator.clipboard.writeText(quote.upiId).then(() => setCopied("Copied"), () => setCopied("Press and hold the UPI ID to copy it"));

  if (poster) {
    return <PosterPay quote={quote} email={poster.email} note={poster.note} late={late} copied={copied} copy={copy} send={send} check={checkImage} help={help} onDone={onDone} onBack={onBack} headingRef={heading} />;
  }

  return (
    <div className="stack">
      <h1 ref={heading} tabIndex={-1}>Pay and send your screenshot</h1>
      {children}
      {late && (
        <p className="note note-bad" role="alert">
          This price was held until {showMoment(quote.expiresAt)}. If you have already paid, send your screenshot now. If not, go back and get the price again before you pay.
        </p>
      )}
      <section className="card">
        <h2>1. Pay exactly this amount</h2>
        <p className="big">{rupees(quote.amount)}</p>
        <Img className="qr" src={quote.qrSrc} alt={`Payment QR code for ${rupees(quote.amount)}`} />
        <dl className="facts">
          <dt>UPI ID</dt><dd>{quote.upiId}</dd>
          {quote.payeeName && <><dt>Name</dt><dd>{quote.payeeName}</dd></>}
        </dl>
        <div className="row">
          <button type="button" className="btn-plain" onClick={copy}>Copy UPI ID</button>
          <span role="status" className="muted">{copied}</span>
        </div>
        <p className="muted">Paying on this phone? Take a screenshot of the QR code and open it in your UPI app, or copy the UPI ID.</p>
        {!late && <p className="muted">This price is held until {showMoment(quote.expiresAt)}.</p>}
      </section>
      <section className="card">
        <h2>2. Send the payment screenshot</h2>
        <ActionForm action={send} check={checkImage} help={help} submit="Finish" busy="Sending… keep this page open" onDone={onDone}>
          <ImageField label="Payment screenshot" hint="Each person pays separately and sends their own screenshot." />
        </ActionForm>
      </section>
      <p><button type="button" className="btn-link" onClick={onBack}>Go back and change something</button></p>
    </div>
  );
}
