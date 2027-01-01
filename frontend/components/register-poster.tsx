"use client";

// The registration screens in the poster look. The logic lives in registration.tsx and payment-step.tsx.
import { useId, useState, type Ref, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import type { ErrorCode, EventInfo, Quote, Result } from "@/backend/types";
import { BRANCHES, ENROLLMENT_EXAMPLE, suggestEmail, YEAR_NAMES, YEARS } from "@/backend/details";
import { ActionForm, useFieldError, type Errors } from "./form";
import { rupees, showDay, showMoment, showTime, TBA } from "./format";
import { Img } from "./ui";

const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** A torn paper card. */
export const Paper = ({ tone, children, style, className }: { tone?: string; children: ReactNode; style?: Record<string, string | number>; className?: string }) => (
  <div className={`p sh ${className ?? ""}`} style={{ "--r": "0deg", ...style } as CSSProperties}>
    <span className="fib" data-tear="9" />
    <div className={`t ${tone ?? ""}`} data-tear="9">{children}</div>
  </div>
);

export const Header = () => (
  <header>
    <Link className="tape d" href="/">JPEG</Link>
    <span className="sp" />
    {/* Opens the login page for people who are logged out. */}
    <Link className="tape" href="/dashboard" prefetch={false}>Log in</Link>
  </header>
);

export const Footer = () => (
  <footer>
    <span className="by-l">JPEG by <span className="p em"><span className="fib" data-tear="4" /><span className="t bk" data-tear="4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="phv" src="/landing/phovic-emblem.webp" width="560" height="510" alt="PHOVIC" />
    </span></span></span>
    <span>30 and 31 January 2027</span>
  </footer>
);

/** The big title strip at the top of a screen. */
export function Top({ kind, sheet, children, title, headingRef, between }: {
  kind: "register" | "register add" | "pay" | "pay priv" | "done";
  sheet: string;
  children: ReactNode;
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  between?: ReactNode;
}) {
  return (
    <div className={`top ${kind}`}>
      <div className="p sheet" style={vars({ "--r": "-1.2deg" })}>
        <span className="fib" data-tear="9" />
        <div className={`t ${sheet}`} data-tear="14">{children}</div>
      </div>
      {between}
      <div className="p ttl" style={vars({ "--r": "-1.5deg" })}>
        <span className="fib" data-tear="9" />
        <div className="t bk" data-tear="8"><h1 ref={headingRef} tabIndex={-1}>{title}</h1></div>
      </div>
    </div>
  );
}

export const Notice = ({ children }: { children: ReactNode }) => <Paper tone="or" style={{ "--r": "0deg" }}><p>{children}</p></Paper>;

export function Warn({ children }: { children: ReactNode }) {
  return <p className="warn" role="alert">{children}</p>;
}

type FieldProps = { name: string; label: string; hint?: ReactNode; after?: ReactNode };

/** `bad` marks the field when the problem is about the form as a whole. */
export function PField({ name, label, hint, after, bad, ...input }: FieldProps & { bad?: boolean } & ComponentProps<"input">) {
  const id = useId();
  const error = useFieldError(name);
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`f${error || bad ? " bad" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <input {...input} id={id} name={name} aria-invalid={!!error} aria-describedby={described} />
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {after}
      {error && <p className="err" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

export function PSelect({ name, label, children, ...input }: { name: string; label: string } & ComponentProps<"select">) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className={`f sel${error ? " bad" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="sx"><select {...input} id={id} name={name} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}>{children}</select></div>
      {error && <p className="err" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

/** Offers a fix for an obvious slip, never forces it. */
export function PosterEmail({ hint = "Your login link goes here", enterKeyHint = "next" }: { hint?: string; enterKeyHint?: "next" | "send" }) {
  const [better, setBetter] = useState<string | null>(null);
  return (
    <PField name="email" label="Email" hint={hint} type="email" inputMode="email" autoComplete="email" enterKeyHint={enterKeyHint} required
      onInput={(e) => setBetter(suggestEmail(e.currentTarget.value))}
      after={better && (
        <p role="status">
          Did you mean {better}?{" "}
          <button type="button" className="lk" onClick={(e) => {
            const input = e.currentTarget.form!.elements.namedItem("email") as HTMLInputElement;
            input.value = better;
            input.dispatchEvent(new Event("input", { bubbles: true })); // so that the form remembers it
          }}>Yes, use it</button>
        </p>
      )} />
  );
}

export function PosterDetails() {
  return (
    <>
      <Paper>
        <PField name="name" label="Full name" autoComplete="name" enterKeyHint="next" required />
        <PField name="enrollment" label="Enrollment number" hint={`Usually looks like ${ENROLLMENT_EXAMPLE}`} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="next" required />
      </Paper>
      <Paper tone="blu">
        <PosterEmail />
        <PField name="phone" label="Phone number" hint="For calls and WhatsApp" type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" required />
      </Paper>
      <Paper>
        <PSelect name="branch" label="Branch" defaultValue="" required>
          <option value="">Choose</option>
          {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
        </PSelect>
        <PSelect name="year" label="Year" defaultValue="" required>
          <option value="">Choose</option>
          {YEARS.map((y) => <option key={y} value={y}>{YEAR_NAMES[y]}</option>)}
        </PSelect>
      </Paper>
    </>
  );
}

const FIRST = ["treasure_hunt", "rps", "jpeg"];
/** The three main events as drawn, then any later event in the order it came. */
const inDrawnOrder = (events: EventInfo[]) => [...events].sort((a, b) => (FIRST.indexOf(a.id) + 1 || 99) - (FIRST.indexOf(b.id) + 1 || 99));

const COLOURS = ["var(--paper)", "var(--accent)", "var(--second)"];
/** Each event keeps its own colour: Treasure Hunt paper, Rock Paper Scissor pink, JPEG purple. Later events follow in turn. */
const colour = (id: string, i: number) => COLOURS[FIRST.includes(id) ? FIRST.indexOf(id) : i % 3];
const art = (e: EventInfo) => {
  const n = `${e.id} ${e.name}`.toLowerCase();
  if (n.includes("treasure")) return <div className="ar"><div className="st" data-st="key" /></div>;
  if (n.includes("rock") || n.includes("rps")) return <div className="ar three"><div className="st" data-st="rock" /><div className="st" data-st="paper" /><div className="st" data-st="scissors" /></div>;
  return <div className="ar"><div className="st" data-st="camera" /></div>;
};

export function PosterEvents({ events, legend }: { events: EventInfo[]; legend: string }) {
  const error = useFieldError("eventIds");
  return (
    <fieldset>
      <legend className="p lab" style={vars({ "--r": "-1.2deg", marginBottom: 18 })}>
        <span className="fib" data-tear="8" />
        <span className="t bk" data-tear="7" style={{ display: "block" }}><span className="d" style={{ fontSize: 34 }}>{legend}</span></span>
      </legend>
      {inDrawnOrder(events).map((e, i) => {
        const full = e.seatsLeft === 0;
        return (
          <label key={e.id} className={`pick1${full ? " full" : ""}`} style={vars({ "--c": colour(e.id, i) })}>
            <input type="checkbox" name="eventIds" value={e.id} disabled={!e.open || full} />
            <div className="p">
              <span className="fib" data-tear="7" />
              <div className="t" data-tear="6">
                {art(e)}
                <div>
                  <b>{e.name}</b>
                  <div className="wh">
                    Per person<br />
                    {e.type === "team" ? `Team of ${e.minTeam} to ${e.maxTeam}` : "Solo"}<br />
                    {e.day || e.startTime ? `${showDay(e.day)}, ${showTime(e.startTime)}` : TBA}
                    {(!e.open || full || e.seatsLeft !== null) && <br />}
                    {!e.open ? "Registration is closed" : full ? "No seats left" : e.seatsLeft !== null && `${e.seatsLeft} seats left`}
                  </div>
                </div>
              </div>
            </div>
            <div className="stub">{rupees(e.price)}<i /></div>
          </label>
        );
      })}
      {error && <Warn>{error}</Warn>}
    </fieldset>
  );
}

/** The chosen events and what they cost. The server works out the real amount. */
export function Pocket({ events, chosen, allThreePrice }: { events: EventInfo[]; chosen: string[]; allThreePrice: number }) {
  const picked = inDrawnOrder(events).filter((e) => chosen.includes(e.id));
  const sum = picked.reduce((a, e) => a + e.price, 0);
  const bundle = ["treasure_hunt", "rps", "jpeg"].every((id) => chosen.includes(id));
  const three = events.filter((e) => ["treasure_hunt", "rps", "jpeg"].includes(e.id)).reduce((a, e) => a + e.price, 0);
  const off = bundle ? three - allThreePrice : 0;
  return (
    <div className="pkt">
      {picked[0] && <div className="tab" style={vars({ "--c": colour(picked[0].id, 0), left: "22%", "--r": "-9deg" })}>{rupees(picked[0].price)}</div>}
      {picked[1] && <div className="tab" style={vars({ "--c": colour(picked[1].id, 1), left: "58%", "--r": "6deg", top: 0 })}>{rupees(picked[1].price)}</div>}
      <svg className="b" viewBox="0 0 600 490" preserveAspectRatio="none" aria-hidden="true">
        <path d="M14 10L586 4L592 392L306 486L8 396Z" style={{ fill: "var(--block)" }} />
        <path d="M14 10L586 4L587 58L13 64Z" style={{ fill: "color-mix(in srgb,var(--block) 82%,#000)" }} />
        <path d="M30 76L570 70L574 380L306 466L26 384ZM26 22L574 16M26 50L574 44" fill="none" style={{ stroke: "var(--accent)" }} strokeWidth="3" strokeDasharray="11 7" />
        <circle cx="24" cy="36" r="9" style={{ fill: "var(--second)" }} />
        <circle cx="576" cy="30" r="9" style={{ fill: "var(--second)" }} />
      </svg>
      <div className="rc" role="status">
        <h3>Your pocket</h3>
        {picked.map((e) => <div key={e.id}><span>{e.name}</span><span>{rupees(e.price)}</span></div>)}
        {off > 0 && <div className="off"><span>All three together</span><span>−{rupees(off)}</span></div>}
        <div className="sum"><span>Total</span><b key={sum - off}>{rupees(sum - off)}</b></div>
      </div>
    </div>
  );
}

export function GoButton({ busy, children, busyText }: { busy: boolean; children: ReactNode; busyText: string }) {
  return (
    <button className="go" disabled={busy}>
      <span className="p" style={{ display: "block" }}><span className="fib" data-tear="9" /><span className="t or" data-tear="8">{busy ? busyText : children}</span></span>
    </button>
  );
}

/** The envelope with the stamp and the postmark. */
export function Envelope({ children }: { children?: ReactNode }) {
  return (
    <div className="p env">
      <span className="fib" data-tear="8" />
      <div className="t blu" data-tear="6">
            <svg className="fl" viewBox="0 0 340 330" preserveAspectRatio="none" fill="none" strokeWidth="3" style={{ stroke: "var(--block)" }} aria-hidden="true">
              <path d="M0 0L170 176L340 0Z" style={{ fill: "color-mix(in srgb,var(--second) 82%,var(--block))" }} />
            </svg>
            <div className="stamp">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/landing/jpeg-logo-720.webp" alt="JPEG by PHOVIC" style={{ display: "block", width: "100%" }} />
            </div>
            <svg className="pm" viewBox="0 0 120 120" fill="none" strokeWidth="4" style={{ stroke: "var(--ink)" }} aria-hidden="true">
              <circle cx="60" cy="60" r="54" /><circle cx="60" cy="60" r="40" />
              <g style={{ fill: "var(--ink)", stroke: "none", font: "400 14px 'Dela Gothic One'" }} textAnchor="middle">
                <text x="60" y="52">30 · 31</text><text x="60" y="68">JAN</text><text x="60" y="84">2027</text>
              </g>
            </svg>
        {children}
      </div>
    </div>
  );
}

export function PosterDone({ email }: { email: string }) {
  return (
    <>
      <Top kind="done" sheet="" title="You are registered">
        <div className="kana d" lang="ja" style={{ color: "var(--strong)" }}>やった！</div>
        <div className="st guy" data-st="punk" data-ink="" />
      </Top>
      <main>
        <div className="col">
          <Envelope><div className="to">Email on its way to<b>{email}</b></div></Envelope>
        </div>
        <div className="col nx" style={{ alignSelf: "center" }}>
          <Paper tone="or" style={{ "--r": ".6deg" }}>
            <p>Open the link in it to set your password, then log in to see your events.</p>
            <p>Check the spam folder too.</p>
          </Paper>
        </div>
      </main>
    </>
  );
}

/** The payment screen: price, QR, UPI details and the screenshot. */
export function PosterPay<T>({ quote, email, note, late, copied, copy, send, check, help, onDone, onBack, headingRef }: {
  quote: Quote;
  email?: string;
  note?: ReactNode;
  late: boolean;
  copied: string;
  copy: () => void;
  send: (data: FormData) => Promise<Result<T>>;
  check: (data: FormData) => Errors;
  help: (code: ErrorCode) => ReactNode;
  onDone: (data: T) => void;
  onBack: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const [preview, setPreview] = useState("");
  return (
    <>
      <Top kind="pay" sheet="blu" title="Pay and send your screenshot" headingRef={headingRef} between={<div className="st stk cam dk" data-st="camera" />}>
        <div className="kana d" lang="ja">お会計</div>
      </Top>
      <main>
        {note && <div className="col" style={{ gridColumn: "1 / -1" }}>{note}</div>}
        {email && <Paper tone="or" style={{ "--r": "0deg" }}>
          <div><p>Your login link will go to</p><h2 className="s" style={{ marginTop: 6, overflowWrap: "anywhere" }}>{email}</h2></div>
          <button className="bt" type="button" style={{ justifySelf: "start" }} onClick={onBack}>Change email</button>
        </Paper>}
        <div className="col">
          <div className="p sh amt" style={vars({ "--r": "0deg" })}>
            <span className="fib" data-tear="9" />
            <div className="t bk" data-tear="9">
              <h2 className="s">1. Pay exactly this amount</h2>
              <div className="d big">{rupees(quote.amount)}</div>
              {late
                ? <Warn>This price was held until {showMoment(quote.expiresAt)}. If you have already paid, send your screenshot now. If not, go back and get the price again before you pay.</Warn>
                : <p>Price held until {showMoment(quote.expiresAt)}</p>}
            </div>
          </div>
          <Paper>
            <div className="qr"><Img className="" src={quote.qrSrc} alt={`Payment QR code for ${rupees(quote.amount)}`} /></div>
            <div className="upi">
              <div>UPI ID<b>{quote.upiId}</b></div>
              <button className="bt" type="button" onClick={copy}>Copy</button>
            </div>
            <p role="status" className="sm" style={{ marginTop: -8 }}>{copied}</p>
            {quote.payeeName && <div className="nm">Name<b>{quote.payeeName}</b></div>}
            <p className="sm">Paying on this phone? Screenshot the QR code and open it in your UPI app, or copy the UPI ID.</p>
          </Paper>
        </div>
        <ActionForm bare action={send} check={check} help={help} submit="Finish" onDone={onDone}>
          {({ busy, general }) => (
            <div className="col">
              <Paper>
                <h2 className="s">2. Send the payment screenshot</h2>
                <div className="strip">
                  <label className="drop">
                    <input type="file" name="image" accept="image/*" aria-label="Payment screenshot" onChange={(e) => {
                      if (preview) URL.revokeObjectURL(preview);
                      const file = e.target.files?.[0];
                      setPreview(file ? URL.createObjectURL(file) : "");
                    }} />
                    {preview
                      ? <div key="shot" className="shotp"><Img className="" src={preview} alt="The screenshot you chose" onError={() => setPreview("")} /></div>
                      : <div key="film" className="st" data-st="film" />}
                    <span className="bt">{preview ? "Change screenshot" : "Choose screenshot"}</span>
                  </label>
                </div>
                <ImageError />
                <p>Each person pays separately and sends their own screenshot.</p>
              </Paper>
              {general && <Warn>{general}</Warn>}
              <GoButton busy={busy} busyText="Sending… keep this page open">Finish</GoButton>
              <button className="lk" type="button" onClick={onBack}>Go back and change something</button>
            </div>
          )}
        </ActionForm>
      </main>
    </>
  );
}

function ImageError() {
  const error = useFieldError("image");
  return error ? <Warn>{error}</Warn> : null;
}
