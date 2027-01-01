"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { saveFaq, saveSettings } from "@/backend/actions/admin";
import type { AdminSettings, Faq } from "@/backend/types";
import { ActionForm, Field, text, TextArea, useErrors } from "../form";

/** One section that opens with a tap. A section with a mistake in it opens by itself. */
function Box({ title, names, open, children }: { title: string; names: string[]; open?: boolean; children: ReactNode }) {
  const errors = useErrors();
  const ref = useRef<HTMLDetailsElement>(null);
  const bad = names.some((n) => errors[n]);
  useEffect(() => {
    if (!bad || !ref.current) return;
    ref.current.open = true;
    ref.current.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [bad, errors]);
  return (
    <details ref={ref} className="box" open={open}>
      <summary><h2>{title}</h2><i className="arr" /></summary>
      <div className="in stack">{children}</div>
    </details>
  );
}

const GENERAL = ["venue", "contactName", "contactPhone", "tagline", "about", "eventDate", "schedule", "prizes", "privacyNote", "dailyEmailCap"];
const PREVIEW = ["previewTitle", "previewDescription", "previewImage"];
const EVENT_PARTS = ["name", "day", "startTime", "description", "rules", "schedule", "prizes", "whatsappLink", "contactName", "contactPhone"];

export function SettingsForm({ settings }: { settings: AdminSettings }) {
  return (
    <ActionForm submit="Save settings" done="Saved. The site shows it now."
      action={(data) => {
        const value = (name: string) => text(data, name) || null;
        return saveSettings({
          venue: value("venue"),
          contact: { name: value("contactName"), phone: value("contactPhone") },
          tagline: value("tagline"),
          about: value("about"),
          privacyNote: value("privacyNote"),
          eventDate: value("eventDate"),
          schedule: value("schedule"),
          prizes: value("prizes"),
          previewTitle: value("previewTitle"),
          previewDescription: value("previewDescription"),
          previewImage: value("previewImage"),
          dailyEmailCap: Number(value("dailyEmailCap")),
          events: settings.events.map(({ id }) => ({
            id,
            name: text(data, `${id}.name`),
            day: value(`${id}.day`),
            startTime: value(`${id}.startTime`),
            description: text(data, `${id}.description`),
            rules: text(data, `${id}.rules`),
            schedule: text(data, `${id}.schedule`),
            prizes: text(data, `${id}.prizes`),
            whatsappLink: value(`${id}.whatsappLink`),
            contact: { name: value(`${id}.contactName`), phone: value(`${id}.contactPhone`) },
          })),
        });
      }}>
      <div className="stack narrow">
        <Box title="General" names={GENERAL} open>
          <p>Leave a field empty and the site shows &quot;To be announced&quot;.</p>
          <div className="fields">
            <Field wide name="venue" label="Venue" defaultValue={settings.venue ?? ""} />
            <Field name="contactName" label="Contact name" defaultValue={settings.contact.name ?? ""} />
            <Field name="contactPhone" label="Contact phone" type="tel" defaultValue={settings.contact.phone ?? ""} />
            <Field wide name="tagline" label="Line under the title" defaultValue={settings.tagline ?? ""} />
            <TextArea wide name="about" label="About the event" defaultValue={settings.about ?? ""} />
            <Field name="eventDate" label="Day of the event" hint="The landing page counts the days to it." type="date" defaultValue={settings.eventDate ?? ""} />
            <TextArea wide name="schedule" label="Schedule, all events" defaultValue={settings.schedule ?? ""} />
            <TextArea wide name="prizes" label="Prizes, all events" defaultValue={settings.prizes ?? ""} />
            <TextArea wide name="privacyNote" label="Privacy note" rows={6} defaultValue={settings.privacyNote ?? ""} />
            <Field name="dailyEmailCap" label="Most emails in 24 hours" hint="The rest wait and go out later." type="number" min={0} required defaultValue={settings.dailyEmailCap} />
          </div>
        </Box>
        <Box title="Link preview" names={PREVIEW}>
          <p>What shows when the link is shared in a chat. Empty: the site name, the line under the title and a plain picture.</p>
          <div className="fields">
            <Field wide name="previewTitle" label="Title" defaultValue={settings.previewTitle ?? ""} />
            <Field wide name="previewDescription" label="Description" defaultValue={settings.previewDescription ?? ""} />
            <Field wide name="previewImage" label="Picture address" hint="A full address starting with https://" type="url" defaultValue={settings.previewImage ?? ""} />
          </div>
        </Box>
        {settings.events.map((e) => (
          <Box key={e.id} title={e.name} names={EVENT_PARTS.map((n) => `${e.id}.${n}`)} open={e === settings.events[0]}>
            <div className="fields">
              <Field wide name={`${e.id}.name`} label="Name" required defaultValue={e.name} />
              <Field name={`${e.id}.day`} label="Day" type="date" defaultValue={e.day ?? ""} />
              <Field name={`${e.id}.startTime`} label="Start time" type="time" defaultValue={e.startTime ?? ""} />
              <TextArea wide name={`${e.id}.description`} label="Description" defaultValue={e.description} />
              <TextArea wide name={`${e.id}.rules`} label="Rules" rows={5} defaultValue={e.rules} />
              <TextArea wide name={`${e.id}.schedule`} label="Schedule" defaultValue={e.schedule} />
              <TextArea wide name={`${e.id}.prizes`} label="Prizes" defaultValue={e.prizes} />
              <Field name={`${e.id}.whatsappLink`} label="WhatsApp group link" hint="Only people in this event see it." type="url" defaultValue={e.whatsappLink ?? ""} />
              <Field name={`${e.id}.contactName`} label="Contact name" hint="Shown under this event on the registration form and dashboard. Empty shows nothing." defaultValue={e.contact.name ?? ""} />
              <Field name={`${e.id}.contactPhone`} label="Contact phone" type="tel" defaultValue={e.contact.phone ?? ""} />
            </div>
          </Box>
        ))}
      </div>
    </ActionForm>
  );
}

export function FaqForm({ faq }: { faq: Faq[] }) {
  const [rows, setRows] = useState(() => faq.map((f, id) => ({ ...f, id })));
  const [nextId, setNextId] = useState(faq.length);
  return (
    <ActionForm submit="Save questions" done="Saved. The site shows them now."
      action={(data) => {
        const answers = data.getAll("answer").map(String);
        return saveFaq(data.getAll("question").map((q, i) => ({ question: String(q).trim(), answer: answers[i].trim() })));
      }}>
      {!rows.length && <p>No questions yet.</p>}
      {rows.map((row, i) => (
        <div key={row.id} className="box pan stack">
          <Field name="question" label="Question" required defaultValue={row.question} />
          <TextArea name="answer" label="Answer" required defaultValue={row.answer} />
          <div className="row">
            {i > 0 && <button type="button" className="btn-plain" onClick={() => setRows(rows.toSpliced(i - 1, 2, row, rows[i - 1]))}>Move up</button>}
            <button type="button" className="btn-plain" onClick={() => setRows(rows.filter((r) => r !== row))}>Remove</button>
          </div>
        </div>
      ))}
      <div className="row"><button type="button" className="btn-plain" onClick={() => { setRows([...rows, { id: nextId, question: "", answer: "" }]); setNextId(nextId + 1); }}>Add a question</button></div>
    </ActionForm>
  );
}
