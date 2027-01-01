"use client";

// The participant dashboard in the poster look. The data and the actions are the same as before.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { viewScreenshot } from "@/backend/actions/admin";
import { createTeam, joinTeam, startPhotoUpload, submitPhoto } from "@/backend/actions/participant";
import { uploadImage } from "@/frontend/upload";
import type { Dashboard } from "@/backend/types";
import { LandingInit } from "@/app/(landing)/landing-init";
import { LogOutButton } from "./account";
import { ActionForm, attempt, text, useFieldError } from "./form";
import { rupees, showDay, showMoment, showTime, TBA } from "./format";
import { checkImage, pickedImage } from "./image";
import { Footer, GoButton, Paper, PField } from "./register-poster";
import { ContactLine } from "./ui";

const FONTS = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Yusei+Magic&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap";
const lean = { "--r": "0deg" } as React.CSSProperties;

/** The header for logged-in screens: home, my events, log out. */
export function AccountHeader({ current }: { current?: boolean }) {
  return (
    <header>
      <Link className="tape d" href="/">JPEG</Link>
      <span className="sp" />
      <Link className={current ? "tape k" : "tape"} href="/dashboard" {...(current ? { "aria-current": "page" as const } : {})}>My events</Link>
      <LogOutButton className="tape" />
    </header>
  );
}

/** Frame for both dashboard screens: header, title strip, content, footer. */
function Frame({ kana, art, sheet, title, nr, watch, children }: {
  kana: string; art: string; sheet?: string; title: string; nr?: boolean; watch?: unknown; children: React.ReactNode;
}) {
  return (
    <div className="lp rg lg mv">
      <link rel="stylesheet" href={FONTS} />
      <AccountHeader current />
      <div className={`top register dash${nr ? " nr" : ""}`}>
        <div className="p sheet" style={{ "--r": "-1.2deg" } as React.CSSProperties}>
          <span className="fib" data-tear="9" />
          <div className={`t ${sheet ?? ""}`} data-tear="14">
            <div className="kana d" lang="ja">{kana}</div>
            <div className="st guy" data-st={art} {...(nr ? {} : { "data-ink": "" })} />
          </div>
        </div>
        <div className="p ttl" style={{ "--r": "-1.5deg" } as React.CSSProperties}>
          <span className="fib" data-tear="9" />
          <div className="t bk" data-tear="8"><h1>{title}</h1></div>
        </div>
      </div>
      {children}
      <Footer />
      <LandingInit watch={watch} />
    </div>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => (
  <h2 className="p lb" style={{ "--r": "-1.2deg" } as React.CSSProperties}>
    <span className="fib" data-tear="8" />
    <span className="t bk" data-tear="7">{children}</span>
  </h2>
);

const TONES = ["", "or", "blu"];
function eventLook(id: string, name: string, i: number) {
  const n = `${id} ${name}`.toLowerCase();
  if (n.includes("treasure")) return { tone: "", art: <div className="st" data-st="key" /> };
  if (n.includes("rock") || n.includes("rps")) return { tone: "or", art: <div className="three"><div className="st" data-st="rock" /><div className="st" data-st="paper" /><div className="st" data-st="scissors" /></div> };
  if (n.includes("jpeg")) return { tone: "blu", art: <div className="st" data-st="camera" /> };
  return { tone: TONES[i % 3], art: <div className="st" data-st="camera" /> };
}

export function PosterNotRegistered() {
  return (
    <Frame kana="未登録" art="onigiri" sheet="or" title="You are not registered yet" nr>
      <main className="one">
        <div className="col">
          <Paper><p className="bigp">Register for the events to see them here.</p></Paper>
          <Link className="go" href="/register">
            <span className="p" style={{ display: "block" }}><span className="fib" data-tear="9" /><span className="t or" data-tear="8">Register</span></span>
          </Link>
        </div>
      </main>
    </Frame>
  );
}

function Shot({ paymentId }: { paymentId: string }) {
  const [state, setState] = useState<{ busy?: boolean; url?: string; error?: string }>({});
  async function open() {
    if (state.url) return setState({});
    setState({ busy: true });
    const result = await attempt(() => viewScreenshot({ paymentId }));
    setState(result.ok ? { url: result.data.url } : { error: result.message });
  }
  return (
    <>
      <button type="button" className="lk" disabled={state.busy} onClick={open}>{state.busy ? "Loading…" : state.url ? "Hide" : "View payment screenshot"}</button>
      {state.error && <p className="err" role="alert">{state.error}</p>}
      {state.url && (
        <div className="shotp">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={state.url} alt="Payment screenshot" onError={() => setState({ error: "The image did not load. Try again." })} />
        </div>
      )}
    </>
  );
}

function Teams({ eventName, d }: { eventName: string; d: Dashboard }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const team = d.team;
  if (team) {
    const min = d.events.find((e) => e.type === "team")?.minTeam ?? 3;
    const slots = Math.max(4, team.members.length);
    return (
      <div className="p sh team" style={lean}>
        <span className="fib" data-tear="9" />
        <div className="t bk" data-tear="9">
          <h2 className="s">My {eventName} team</h2>
          <p className="tid">{team.code}</p>
          <div>
            <p>Team code</p>
            <div className="tiles" aria-label={team.joinCode}>{[...team.joinCode].map((c, i) => <span key={i}>{c}</span>)}</div>
          </div>
          <ol className="mem">
            {team.members.map((m) => <li key={m.id}>{m.name}{m.leader && <b>Leader</b>}</li>)}
            {Array.from({ length: slots - team.members.length }, (_, i) => <li key={`e${i}`} className="no" aria-hidden="true" />)}
          </ol>
          {team.incomplete && <p className="inc">Incomplete: a team needs at least {min} people.</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="p sh team" style={lean}>
      <span className="fib" data-tear="9" />
      <div className="t" data-tear="9">
        {d.canJoinTeam ? (
          <>
            <div className="hd"><h2 className="s">My {eventName} team</h2><div className="ar"><div className="st" data-st="key" /></div></div>
            <button type="button" className="bt" disabled={busy} onClick={async () => {
              setBusy(true); setFailed("");
              const result = await attempt(createTeam);
              setBusy(false);
              if (!result.ok) return setFailed(result.message);
              router.refresh();
            }}>{busy ? "Making your team…" : "Make a new team"}</button>
            {failed && <p className="err" role="alert">{failed}</p>}
            <div className="or2"><span>or</span></div>
            <ActionForm plain bare submit="Join team" action={(data) => joinTeam({ code: text(data, "code").toUpperCase().replace(/\s/g, "") })}>
              {({ busy: joining, general }) => (
                <div className="lf">
                  <PField name="code" label="Team code from a friend" className="cd" autoCapitalize="characters" autoComplete="off" spellCheck={false} enterKeyHint="go" required bad={!!general} />
                  {general && <p className="err" role="alert">{general}</p>}
                  <button className="bt" disabled={joining}>{joining ? "Joining…" : "Join team"}</button>
                </div>
              )}
            </ActionForm>
          </>
        ) : (
          <>
            <h2 className="s">My {eventName} team</h2>
            <p>You have no team yet.<br />Contact: <ContactLine contact={d.contact} /></p>
          </>
        )}
      </div>
    </div>
  );
}

function PhotoError() {
  const error = useFieldError("image");
  return error ? <div className="f"><p className="err" role="alert">{error}</p></div> : null;
}

function PhotoForm({ replace, deadline, submittedAt }: { replace: boolean; deadline: string | null; submittedAt: string | null }) {
  const [preview, setPreview] = useState("");
  const [name, setName] = useState("");
  return (
    <ActionForm bare submit={replace ? "Replace my photo" : "Send my photo"} check={checkImage}
      action={async (data) => {
        const place = await startPhotoUpload();
        if (!place.ok) return place;
        const upload = await uploadImage(pickedImage(data), place.data);
        return upload.ok ? submitPhoto() : upload;
      }}>
      {({ busy, general }) => (
        <div className="col ph1">
          <Paper tone="blu">
            <h2 className="s">My JPEG photo</h2>
            {submittedAt && <p className="lnote">Your photo is in. Sent {showMoment(submittedAt)}.</p>}
            <p>Send one photo{deadline && ` before ${showMoment(deadline)}`}. You can replace it until then.</p>
            <div className="strip">
              <label className="drop">
                <input type="file" name="image" accept="image/*" aria-label="Your photo" onChange={(e) => {
                  if (preview) URL.revokeObjectURL(preview);
                  const file = e.target.files?.[0];
                  setPreview(file ? URL.createObjectURL(file) : "");
                  setName(file?.name ?? "");
                }} />
                {preview
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="pv" src={preview} alt="The image you chose" onError={() => setPreview("")} />
                  : <div className="st" data-st="film" />}
                <span className="bt">{name || "Choose photo"}</span>
              </label>
            </div>
            <PhotoError />
            {general && <p className="lnote" role="alert">{general}</p>}
            <p>Chosen photos may be shown publicly with your name.</p>
          </Paper>
          <GoButton busy={busy} busyText="Sending… keep this page open">{replace ? "Replace my photo" : "Send my photo"}</GoButton>
        </div>
      )}
    </ActionForm>
  );
}

const FIRST = ["treasure_hunt", "rps", "jpeg"];
/** The three main events as drawn, then any later event in the order it came. */
const inDrawnOrder = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => (FIRST.indexOf(a.id) + 1 || 99) - (FIRST.indexOf(b.id) + 1 || 99));

export function PosterDashboard({ d }: { d: Dashboard }) {
  const { person, canAdd, venue, contact, announcements, payments, photoForm } = d;
  const events = inDrawnOrder(d.events);
  const teamEvent = events.find((e) => e.type === "team");
  return (
    <Frame kana="出番" art="punk" title={`Hello, ${person.name}`} watch={`${events.length}${d.team?.members.length ?? "x"}${!!photoForm?.submittedAt}${payments.length}`}>
      <main className="board">
        {person.isAdmin && <Link className="lk adm" href="/admin">Open the admin pages</Link>}
        {person.code && <p className="myid">{person.code}</p>}
        {announcements.length > 0 && (
          <section>
            <Label>Announcements</Label>
            <div className="notes">
              {announcements.map((a, i) => (
                <article key={a.id} className="an" style={{ "--r": i % 2 ? "0.5deg" : "-0.6deg" } as React.CSSProperties}>
                  <span className="tp" />
                  <h3>{a.title}</h3>
                  <p>{a.body}</p>
                  <small>{showMoment(a.createdAt)}</small>
                </article>
              ))}
            </div>
          </section>
        )}

        <section>
          <Label>My events</Label>
          <div className="evs">
            {!events.length && <Paper><p className="bigp">You are not in any event yet.</p></Paper>}
            {events.map((e, i) => {
              const look = eventLook(e.id, e.name, i);
              return (
                <article key={e.id} className="p sh evc" style={lean}>
                  <span className="fib" data-tear="9" />
                  <div className={`t ${look.tone}`} data-tear="9">
                    <div className="hd"><h3>{e.name}</h3><div className="ar">{look.art}</div></div>
                    <dl className="fx">
                      <div><dt>Day</dt><dd>{showDay(e.day)}</dd></div>
                      <div><dt>Time</dt><dd>{showTime(e.startTime)}</dd></div>
                      <div><dt>Place</dt><dd>{venue || TBA}</dd></div>
                      <div><dt>Who</dt><dd>{e.type === "team" ? `Team of ${e.minTeam} to ${e.maxTeam}` : "On your own"}</dd></div>
                      {(e.contact?.name || e.contact?.phone) && <div><dt>Contact</dt><dd><ContactLine contact={e.contact} /></dd></div>}
                    </dl>
                    {e.whatsappLink && <a className="bt" href={e.whatsappLink} target="_blank" rel="noreferrer">Join the WhatsApp group</a>}
                    <div className="more">
                      <details><summary>Schedule</summary><p>{e.schedule || TBA}</p></details>
                      <details><summary>Prizes</summary><p>{e.prizes || TBA}</p></details>
                      <details><summary>Rules</summary><p>{e.rules || TBA}</p></details>
                    </div>
                  </div>
                </article>
              );
            })}
            {canAdd.length > 0 && <Link className="add" href="/dashboard/add-event"><i /><b>Add an event</b></Link>}
          </div>
        </section>

        <div className="r2">
          <div className="cl">
            {teamEvent && <Teams eventName={teamEvent.name} d={d} />}
            {person.enrollment && (
              <div className="p sh det" style={lean}>
                <span className="fib" data-tear="9" />
                <div className="t" data-tear="9">
                  <h2 className="s">My details</h2>
                  <dl className="de">
                    <div><dt>Enrollment</dt><dd>{person.enrollment}</dd></div>
                    <div><dt>Email</dt><dd>{person.email}</dd></div>
                    <div><dt>Phone</dt><dd>{person.phone}</dd></div>
                    <div><dt>Branch, year</dt><dd>{person.branch}, {person.year}</dd></div>
                  </dl>
                  <p>Something wrong?<br />Contact: <ContactLine contact={contact} /></p>
                </div>
              </div>
            )}
          </div>
          <div className="cl">
            {photoForm && (photoForm.open
              ? <PhotoForm replace={!!photoForm.submittedAt} deadline={photoForm.deadline} submittedAt={photoForm.submittedAt} />
              : (
                <div className="col ph1">
                  <Paper tone="blu">
                    <h2 className="s">My JPEG photo</h2>
                    {photoForm.submittedAt && <p className="lnote">Your photo is in. Sent {showMoment(photoForm.submittedAt)}.</p>}
                    <p>{photoForm.deadline ? "The photo form is closed." : "The photo form is not open yet."}</p>
                  </Paper>
                </div>
              ))}
            <div className="p sh pay1" style={lean}>
              <span className="fib" data-tear="9" />
              <div className="t nw" data-tear="9">
                <h2 className="s">My payments</h2>
                {!payments.length && <p>No payments.</p>}
                {payments.map((p) => (
                  <div key={p.id} className="py">
                    <b>{rupees(p.amount)}</b>
                    <span>{showMoment(p.paidAt)}</span>
                    {p.hasImage && <Shot paymentId={p.id} />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </Frame>
  );
}
