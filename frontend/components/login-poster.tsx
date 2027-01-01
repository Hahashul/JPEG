"use client";

// The login screen in the poster look. The login itself is the same logIn action as before.
import { useState } from "react";
import Link from "next/link";
import { forgotPassword, logIn, setPassword } from "@/backend/actions/public";
import { cleanEmail } from "@/backend/details";
import { ActionForm, text, Trap } from "./form";
import { LandingInit } from "@/app/(landing)/landing-init";
import { Envelope, Footer, GoButton, Header, Paper, PField, PosterEmail } from "./register-poster";

const open = ({ next }: { next: string }) => window.location.assign(next);

/** The page frame both screens share: header, big title strip with a picture, footer. */
export function Screen({ kana, art, grips, title, wide, className, watch, status, still, children }: {
  kana: string; art: string; grips: number; title: string; wide?: boolean; className?: string; watch?: unknown; status?: boolean; still?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className={`lp rg lg${still ? "" : " mv"}`}>
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Yusei+Magic&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap" />
      <Header />
      <div className={`top login ${className ?? ""}`}>
        <div className="p sheet"><span className="fib" data-tear="9" /><div className="t blu" data-tear="14"><div className="kana d" lang="ja">{kana}</div></div></div>
        <div className="st peek" data-st={art} />
        <div className="p ttl"><span className="fib" data-tear="9" /><div className="t bk" data-tear="8"><h1 role={status ? "status" : undefined}>{title}</h1></div></div>
        {Array.from({ length: grips }, (_, i) => <div key={i} className={`st grip g${i + 1}`} data-st="grip" />)}
      </div>
      {children && <main className={wide ? undefined : "one"}>{children}</main>}
      <Footer />
      <LandingInit watch={watch} />
    </div>
  );
}

const Show = ({ shown, set }: { shown: boolean; set: (v: boolean) => void }) => (
  <label className="show"><input type="checkbox" checked={shown} onChange={(e) => set(e.target.checked)} />Show password</label>
);

export function PosterLogin() {
  const [shown, setShown] = useState(false);
  return (
    <Screen kana="入口" art="peek" grips={2} title="Log in" wide>
      <ActionForm plain bare submit="Log in" onDone={open}
        action={(data) => logIn({ email: cleanEmail(text(data, "email")), password: String(data.get("password")) })}>
        {({ busy, general }) => (
          <div className="col">
            <div className="lf">
              <Paper>
                <PField name="email" label="Email" type="email" inputMode="email" autoComplete="email" enterKeyHint="next" required bad={!!general} />
                <PField name="password" label="Password" type={shown ? "text" : "password"} autoComplete="current-password" enterKeyHint="go" required bad={!!general} />
                <Show shown={shown} set={setShown} />
                {general && <p className="lnote" role="alert">{general}</p>}
              </Paper>
              <GoButton busy={busy} busyText="Logging in…">Log in</GoButton>
              <Link className="lk fg" href="/forgot-password">Forgot password?</Link>
            </div>
          </div>
        )}
      </ActionForm>
      <div className="col nr">
        <div className="p nw2" style={{ "--r": ".8deg" } as React.CSSProperties}>
          <span className="fib" data-tear="9" />
          <div className="t blu" data-tear="9"><p>Not registered yet?</p><Link className="lk" href="/register">Register</Link></div>
          <div className="st" data-st="onigiri" />
        </div>
      </div>
    </Screen>
  );
}

/** `token` is missing when the link was cut short. */
export function PosterSetPassword({ token }: { token?: string }) {
  const [shown, setShown] = useState(false);
  const again = <Link className="lk" href="/forgot-password">Get a new link</Link>;
  return (
    <Screen kana="鍵" art="key" grips={1} title="Set your password" className="setpw">
      <div className="col">
        <div className="lf">
          {token ? (
            <ActionForm plain bare submit="Save password and log in" onDone={open}
              action={(data) => setPassword({ token, password: String(data.get("password")) })}
              help={(code) => (code === "link_used" ? again : null)}>
              {({ busy, general }) => (
                <>
                  <Paper>
                    <PField name="password" label="New password" hint="At least 8 characters" type={shown ? "text" : "password"} autoComplete="new-password" enterKeyHint="go" required />
                    <Show shown={shown} set={setShown} />
                    {general && <p className="lnote" role="alert">{general}</p>}
                  </Paper>
                  <GoButton busy={busy} busyText="Saving…">Save password and log in</GoButton>
                </>
              )}
            </ActionForm>
          ) : (
            <Paper><p className="lnote" role="alert">This link is not complete. Open it from the email again. {again}</p></Paper>
          )}
        </div>
      </div>
    </Screen>
  );
}

/** Asks for a link by email. The answer is the same for every address, so the sent screen never says who is registered. */
export function PosterForgot() {
  const [sent, setSent] = useState(false);
  return (
    <Screen kana="忘れた" art="cat" grips={2} title="Forgot password?" className="forgot" wide={sent} watch={sent}>
      {sent ? (
        <>
          <div className="col nx" style={{ alignSelf: "center" }}>
            <Paper tone="or" style={{ "--r": ".6deg" }}>
              <div role="status">
                <p>If this email is registered, a link is on its way.</p>
                <p>Check the spam folder too.</p>
                <p>Use the newest email: older links stop working.</p>
              </div>
            </Paper>
          </div>
          <div className="col"><Envelope /></div>
        </>
      ) : (
        <ActionForm plain bare submit="Send me the link" onDone={() => setSent(true)}
          action={(data) => forgotPassword({ email: cleanEmail(text(data, "email")), trap: text(data, "trap") })}>
          {({ busy, general }) => (
            <div className="col">
              <div className="lf">
                <Paper>
                  <PosterEmail hint="We send a link to set a new password." enterKeyHint="send" />
                  {general && <p className="lnote" role="alert">{general}</p>}
                </Paper>
                <Trap />
                <GoButton busy={busy} busyText="Sending…">Send me the link</GoButton>
              </div>
            </div>
          )}
        </ActionForm>
      )}
    </Screen>
  );
}
