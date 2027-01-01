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

export function PersonRow({ person, events }: { person: AdminPerson; events: EventName[] }) {
  const [open, setOpen] = useState(false);
  const eventsForm = useRef<HTMLFormElement>(null);
  const email = person.loginEmail;
  const names = events.filter((e) => person.eventIds.includes(e.id)).map((e) => e.name).join(", ");
  return (
    <details className="per" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="n">{person.name} {person.isAdmin && <b className="tag q">Admin</b>}{person.code && <small className="id">{person.code}</small>}</span>
        <span>{person.enrollment} {person.checkEnrollment && <b className="tag">check</b>}</span>
        <span className="e">{names || "No events"}</span>
        <span className="m">{email ? email.status === "failed" ? <b className="tag">{EMAIL[email.status]}</b> : EMAIL[email.status] : "No email yet"}</span>
        <i className="arr" />
      </summary>
      {open && (
        <div className="more">
          <section className="stack">
            <h3>Details</h3>
            <ActionForm check={checkDetailsOf(person)} submit="Save details" done="Saved." action={(data) => updatePerson({ ...readDetails(data), personId: person.id })}>
              <div className="fields"><DetailsFields person={person} /></div>
            </ActionForm>
          </section>
          <div className="side">
            <section className="stack">
              <h3>Events</h3>
              <ActionForm ref={eventsForm} submit="Save events" done="Saved."
                check={(data): Errors => (data.has("eventIds") ? {} : { eventIds: "A person needs at least one event. Keep one ticked." })}
                onFail={() => eventsForm.current?.reset()}
                action={(data) => changeRegistration({ personId: person.id, eventIds: data.getAll("eventIds").map(String) })}
                confirm={(data) => (person.eventIds.some((id) => !data.getAll("eventIds").includes(id)) ? `Remove ${person.name} from an event?` : null)}>
                <div>{events.map((e) => <Tick quiet key={e.id} name="eventIds" value={e.id} defaultChecked={person.eventIds.includes(e.id)}>{e.name}</Tick>)}</div>
                <FieldError name="eventIds" />
              </ActionForm>
            </section>
            <section className="stack">
              <h3>Payments</h3>
              {!person.payments.length && <p>No payments.</p>}
              {person.payments.map((p) => (
                <div key={p.id} className="pay">
                  <p>{showMoment(p.paidAt)} {p.late && <b className="tag">late</b>}</p>
                  {p.hasImage ? <PrivateImage label="View screenshot" load={() => viewScreenshot({ paymentId: p.id })} /> : <p className="muted">No screenshot</p>}
                </div>
              ))}
            </section>
            <section className="stack">
              <h3>Login email</h3>
              <p>
                {email ? `${EMAIL[email.status]}. Tries: ${email.attempts}.` : "Not sent yet."}{email?.sentAt && ` Sent ${showMoment(email.sentAt)}.`}{" "}
                <span className="muted">&quot;Sent&quot; does not prove that it arrived. If the address is wrong, correct and save it first.</span>
              </p>
              <ActionButton action={() => sendLoginEmail({ personIds: [person.id] })} done={queued}>Send login email</ActionButton>
            </section>
            <p className="muted">{person.code ? `${person.code}. ` : ""}Registered {showMoment(person.registeredAt)}</p>
          </div>
        </div>
      )}
    </details>
  );
}
