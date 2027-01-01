"use client";

import { useEffect, useRef, useState, type CSSProperties, type SubmitEvent, type InputEvent } from "react";
import Link from "next/link";
import { LandingInit } from "@/app/(landing)/landing-init";
import { startRegistration, submitRegistration } from "@/backend/actions/public";
import { ENROLLMENT_EXAMPLE, enrollmentLooksUsual } from "@/backend/details";
import type { Contact, EventInfo, Quote } from "@/backend/types";
import { checkDetails, readDetails } from "./details";
import { ActionForm, text, Trap, type Errors } from "./form";
import { rupees } from "./format";
import { PaymentStep } from "./payment-step";
import { Footer, GoButton, Header, Notice, Pocket, PosterDetails, PosterDone, PosterEvents, Top } from "./register-poster";
import { readStored, store, useStored } from "./stored";
import { ContactLine } from "./ui";

const DRAFT = "register-form";
const QUOTE = "register-quote";
const ASKED = "register-asked";

export function Registration({ events, allThreePrice, contact, closed }: { events: EventInfo[]; allThreePrice: number; contact: Contact; closed: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const paying = useStored<{ quote: Quote; email: string }>(QUOTE);
  const [doneEmail, setDoneEmail] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);

  const sync = () => setChosen([...(form.current?.querySelectorAll<HTMLInputElement>("[name=eventIds]:checked") ?? [])].map((c) => c.value));

  // Puts back what was typed before a reload.
  useEffect(() => {
    for (const [name, value] of readStored<[string, string][]>(DRAFT) ?? []) {
      for (const field of form.current?.querySelectorAll<HTMLInputElement>(`[name="${name}"]`) ?? []) {
        if (field.type !== "checkbox") field.value ||= value;
        else if (field.value === value && !field.disabled) field.checked = true;
      }
    }
    sync();
  }, []);

  function check(data: FormData): Errors {
    const errors = checkDetails(data);
    if (!data.has("eventIds")) errors.eventIds = "Choose at least one event.";
    const { enrollment } = readDetails(data);
    if (!Object.keys(errors).length && !enrollmentLooksUsual(enrollment) && readStored(ASKED) !== enrollment) {
      store(ASKED, enrollment);
      errors.enrollment = <>Is {enrollment} right? It usually looks like {ENROLLMENT_EXAMPLE}. <button className="lk">Yes, it is right</button></>;
    }
    return errors;
  }

  async function start(data: FormData) {
    const details = readDetails(data);
    const result = await startRegistration({ ...details, eventIds: data.getAll("eventIds").map(String), trap: text(data, "trap") });
    if (result.ok) store(QUOTE, { quote: result.data, email: details.email });
    return result;
  }

  // Closed: only someone holding a started payment (kept in this browser) goes on to the pay-and-send screen. Everyone else just sees it is shut.
  const shut = closed && !paying;
  const note = <Notice>Registration is not open right now.</Notice>;
  const stage = doneEmail ? "done" : paying ? "pay" : "register";

  return (
    <div className="lp rg mv">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Yusei+Magic&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap" />
      <Header />
      {doneEmail && <PosterDone email={doneEmail} />}
      {paying && !doneEmail && (
        <PaymentStep quote={paying.quote} contact={contact} submit={submitRegistration} onBack={() => store(QUOTE, null)} poster={{ email: paying.email, note: closed ? <Notice>Registration is not open right now. You can still send your payment screenshot here.</Notice> : undefined }}
          onDone={({ email }) => {
            setDoneEmail(email);
            store(QUOTE, null);
            store(DRAFT, null);
            store(ASKED, null);
            window.scrollTo(0, 0);
          }} />
      )}
      <div hidden={stage !== "register"}>
        <Top kind="register" sheet="or" title="Register">
          <div className="kana d" lang="ja">参加</div>
          <div className="st guy" data-st="punk" data-ink="" />
        </Top>
        <main>
          {shut && <div className="col" style={{ gridColumn: "1 / -1" }}>{note}</div>}
          {!shut && <ActionForm bare ref={form} action={start} check={check} submit="See price and pay"
            onInput={(e: InputEvent<HTMLFormElement> | SubmitEvent<HTMLFormElement>) => {
              store(DRAFT, [...new FormData(e.currentTarget)].filter(([name]) => name !== "trap"));
              sync();
            }}
            help={(code) =>
              code === "known_email" || code === "known_enrollment" ? <Link className="lk" href="/login">Log in</Link>
              : code === "closed" || code === "seats_full" ? <>Contact: <ContactLine contact={contact} /></> : null}>
            {({ busy, general }) => (
              <>
                <div className="col">
                  <PosterDetails />
                  <div className="wall dk">
                    <div className="p old" style={{ "--r": "-3deg" } as CSSProperties}><span className="fib" data-tear="9" /><div className="t nw" data-tear="16"><div className="d" lang="ja">撮れ！</div></div></div>
                    <div className="st stk" data-st="onigiri" />
                  </div>
                </div>
                <div className="col">
                  <PosterEvents events={events} legend="Events" />
                  <Pocket events={events} chosen={chosen} allThreePrice={allThreePrice} />
                  <p className="tape deal">All three events together: {rupees(allThreePrice)}</p>
                  <div><p>We use your details only to run this event.</p><Link className="lk" href="/privacy" target="_blank">Privacy note</Link></div>
                  <Trap />
                  {general && <p className="warn" role="alert">{general}</p>}
                  <GoButton busy={busy} busyText="Checking…">See price and pay</GoButton>
                </div>
              </>
            )}
          </ActionForm>}
        </main>
      </div>
      <Footer />
      <LandingInit watch={stage} />
    </div>
  );
}
