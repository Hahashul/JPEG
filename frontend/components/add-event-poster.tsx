"use client";

// The Add an event screens in the poster look. The data and the actions are the same as before.
import { useRef, useState } from "react";
import Link from "next/link";
import { LandingInit } from "@/app/(landing)/landing-init";
import { startUpgrade, submitUpgrade } from "@/backend/actions/participant";
import type { Contact, EventInfo, Quote } from "@/backend/types";
import { AccountHeader } from "./dashboard-poster";
import { ActionForm, type Errors } from "./form";
import { PaymentStep } from "./payment-step";
import { Footer, GoButton, Paper, Pocket, PosterEvents, Top, Warn } from "./register-poster";
import { store, useStored } from "./stored";
import { ContactLine } from "./ui";

const FONTS = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Yusei+Magic&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap";
const QUOTE = "add-event-quote";

export function AddEventPoster({ events, contact, closed }: { events: EventInfo[]; contact: Contact; closed: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const quote = useStored<Quote>(QUOTE);
  const [done, setDone] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const stage = done ? "done" : quote ? "pay" : "pick";
  const sync = () => setChosen([...(form.current?.querySelectorAll<HTMLInputElement>("[name=eventIds]:checked") ?? [])].map((c) => c.value));
  // No discount is drawn here: the price is worked out on the server.
  const total = events.reduce((a, e) => a + e.price, 0);

  return (
    <div className="lp rg ae mv">
      <link rel="stylesheet" href={FONTS} />
      <AccountHeader />
      {done && (
        <>
          <Top kind="done" sheet="" title="Your event is added">
            <div className="kana d" lang="ja" style={{ color: "var(--strong)" }}>やった！</div>
            <div className="st guy" data-st="punk" data-ink="" />
          </Top>
          <main className="one">
            <Link className="go" href="/dashboard">
              <span className="p" style={{ display: "block" }}><span className="fib" data-tear="9" /><span className="t or" data-tear="8">See my events</span></span>
            </Link>
          </main>
        </>
      )}
      {quote && !done && (
        <PaymentStep quote={quote} contact={contact} submit={submitUpgrade} poster={{}}
          onBack={() => store(QUOTE, null)} onDone={() => { setDone(true); store(QUOTE, null); }} />
      )}
      <div hidden={stage !== "pick"}>
        <Top kind="register add" sheet="or" title="Add an event">
          <div className="kana d" lang="ja">追加</div>
          <div className="st guy" data-st="punk" data-ink="" />
        </Top>
        {events.length ? (
          <main>
            <ActionForm bare ref={form} submit="See price and pay"
              check={(data): Errors => (data.has("eventIds") ? {} : { eventIds: "Choose at least one event." })}
              action={async (data) => {
                const result = await startUpgrade({ eventIds: data.getAll("eventIds").map(String) });
                if (result.ok) store(QUOTE, result.data);
                return result;
              }}
              onInput={sync}
              help={(code) => (code === "closed" || code === "seats_full" ? <>Contact: <ContactLine contact={contact} /></> : null)}>
              {({ busy, general }) => (
                <>
                  <div className="col"><PosterEvents events={events} legend="Events you can add" /></div>
                  <div className="col ord">
                    <Pocket events={events} chosen={chosen} allThreePrice={total} />
                    {general && <Warn>{general}</Warn>}
                    <GoButton busy={busy} busyText="Checking…">See price and pay</GoButton>
                  </div>
                </>
              )}
            </ActionForm>
          </main>
        ) : (
          <main className="one">
            <Paper>
              <div className="trio">
                <div className="ar"><div className="st" data-st="key" /></div>
                <div className="ar three"><div className="st" data-st="rock" /><div className="st" data-st="paper" /><div className="st" data-st="scissors" /></div>
                <div className="ar"><div className="st" data-st="camera" /></div>
              </div>
              <p className="bigp">{closed ? "Registration is closed." : "You are already in every event."}</p>
              {closed && <p>Contact: <ContactLine contact={contact} /></p>}
            </Paper>
          </main>
        )}
      </div>
      <Footer />
      <LandingInit watch={stage} />
    </div>
  );
}
