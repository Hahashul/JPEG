"use client";

import { useRef, useState } from "react";
import { changeRegistration, exportPeople, sendLoginEmail, updatePerson, viewScreenshot } from "@/backend/actions/admin";
import type { AdminPerson } from "@/backend/types";
import { checkDetailsOf, DetailsFields, readDetails } from "../details";
import { saveFile } from "../download";
import { ActionButton, ActionForm, FieldError, Tick, type Errors } from "../form";
import { showMoment } from "../format";
import { PrivateImage } from "../image";

type EventName = { id: string; name: string };
const EMAIL = { waiting: "Email waiting", sending: "Email sending", sent: "Email sent", failed: "Email failed" };
const queued = ({ queued }: { queued: number }) => (queued === 1 ? "The email is in the queue." : `${queued} emails are in the queue.`);

export function ExportButton() {
  return <ActionButton action={exportPeople} busy="Preparing…" done="Downloaded." onDone={(f) => saveFile(f.filename, f.content)}>Export list</ActionButton>;
}

export function ResendFailedButton({ personIds }: { personIds: string[] }) {
  return <ActionButton action={() => sendLoginEmail({ personIds })} done={queued}>Send failed emails on this page again ({personIds.length})</ActionButton>;
}

const TABS = [["details", "Details"], ["events", "Events"], ["payments", "Payments"], ["email", "Email"]] as const;

/** The list and, next to it (on a phone instead of it), the details of the person chosen. */
export function PeopleBoard({ people, events }: { people: AdminPerson[]; events: EventName[] }) {
  const [id, setId] = useState<string | null>(null);
  const person = people.find((p) => p.id === id);
  return (
    <div className="md">
      <div className={`list plist${person ? " hide-p" : ""}`}>
        <div className="pcols" aria-hidden="true"><span>Name</span><span>Events</span><span>Login</span></div>
        {people.map((p) => {
          const email = p.loginEmail;
          const names = events.filter((e) => p.eventIds.includes(e.id)).map((e) => e.name).join(", ");
          return (
            <button key={p.id} type="button" className="prow" aria-pressed={p.id === id} onClick={() => setId(p.id)}>
              <span className="n">{p.name} {p.isAdmin && <b className="tag q">Admin</b>}<small>{p.code ? `${p.code} · ` : ""}{p.enrollment} {p.checkEnrollment && <b className="tag">check</b>}</small></span>
              <span className="ev">{names || "No events"}</span>
              <span className="em">{email ? email.status === "failed" ? <b className="tag">{EMAIL[email.status]}</b> : EMAIL[email.status] : "No email yet"}{p.passwordSet !== undefined && <small>{p.passwordSet ? "Password set" : "Not set"}</small>}</span>
            </button>
          );
        })}
      </div>
      {person && <PersonPanel key={person.id} person={person} events={events} close={() => setId(null)} />}
    </div>
  );
}

function PersonPanel({ person, events, close }: { person: AdminPerson; events: EventName[]; close: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("details");
  const eventsForm = useRef<HTMLFormElement>(null);
  const email = person.loginEmail;
  return (
    <section className="pn" aria-label={person.name}>
      <div className="who">
        <h2>{person.name}</h2>
        <button type="button" className="btn-plain" onClick={close}>Close</button>
        <span>{person.code ? `${person.code} · ` : ""}{person.enrollment}{person.passwordSet !== undefined && ` · ${person.passwordSet ? "Password set" : "Password not set"}`}</span>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map(([key, name]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "on" : ""} onClick={() => setTab(key)}>{name}</button>)}
      </div>
      <div className="in stack">
        {tab === "details" && (
          <ActionForm check={checkDetailsOf(person)} submit="Save details" done="Saved." action={(data) => updatePerson({ ...readDetails(data), personId: person.id })}>
            <div className="fields"><DetailsFields person={person} /></div>
          </ActionForm>
        )}
        {tab === "events" && (
          <ActionForm ref={eventsForm} submit="Save events" done="Saved."
            check={(data): Errors => (data.has("eventIds") ? {} : { eventIds: "A person needs at least one event. Keep one ticked." })}
            onFail={() => eventsForm.current?.reset()}
            action={(data) => changeRegistration({ personId: person.id, eventIds: data.getAll("eventIds").map(String) })}
            confirm={(data) => (person.eventIds.some((id) => !data.getAll("eventIds").includes(id)) ? `Remove ${person.name} from an event?` : null)}>
            <div>{events.map((e) => <Tick quiet key={e.id} name="eventIds" value={e.id} defaultChecked={person.eventIds.includes(e.id)}>{e.name}</Tick>)}</div>
            <FieldError name="eventIds" />
          </ActionForm>
        )}
        {tab === "payments" && (
          <>
            {!person.payments.length && <p>No payments.</p>}
            {person.payments.map((p) => (
              <div key={p.id} className="pay">
                <p>{showMoment(p.paidAt)} {p.late && <b className="tag">late</b>}</p>
                {p.hasImage ? <PrivateImage label="View screenshot" load={() => viewScreenshot({ paymentId: p.id })} /> : <p className="muted">No screenshot</p>}
              </div>
            ))}
          </>
        )}
        {tab === "email" && (
          <>
            <p>
              {email ? `${EMAIL[email.status]}. Tries: ${email.attempts}.` : "Not sent yet."}{email?.sentAt && ` Sent ${showMoment(email.sentAt)}.`}{" "}
              <span className="muted">&quot;Sent&quot; does not prove that it arrived. If the address is wrong, correct and save it on the Details tab first.</span>
            </p>
            <ActionButton action={() => sendLoginEmail({ personIds: [person.id] })} done={queued}>Send login email</ActionButton>
          </>
        )}
        <p className="muted">Registered {showMoment(person.registeredAt)}</p>
      </div>
    </section>
  );
}
