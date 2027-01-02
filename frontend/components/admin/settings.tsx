"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { saveSettings } from "@/backend/actions/admin";
import type { AdminSettings } from "@/backend/types";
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

const GENERAL = ["venue", "contactName", "contactPhone", "tagline", "eventDate", "privacyNote", "dailyEmailCap"];
const EVENT_PARTS = ["name", "day", "startTime", "rules", "schedule", "prizes", "whatsappLink", "contactName", "contactPhone"];

export function SettingsForm({ settings }: { settings: AdminSettings }) {
  return (
    <ActionForm submit="Save settings" done="Saved. The site shows it now."
      action={(data) => {
        const value = (name: string) => text(data, name) || null;
        return saveSettings({
          venue: value("venue"),
          contact: { name: value("contactName"), phone: value("contactPhone") },
          tagline: value("tagline"),
          about: settings.about,
          privacyNote: value("privacyNote"),
          eventDate: value("eventDate"),
          schedule: settings.schedule,
          prizes: settings.prizes,
          previewTitle: settings.previewTitle,
          previewDescription: settings.previewDescription,
          previewImage: settings.previewImage,
          dailyEmailCap: Number(value("dailyEmailCap")),
          events: settings.events.map(({ id }) => ({
            id,
            name: text(data, `${id}.name`),
            day: value(`${id}.day`),
            startTime: value(`${id}.startTime`),
            description: settings.events.find((e) => e.id === id)!.description,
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
            <Field name="eventDate" label="Day of the event" hint="The landing page counts the days to it." type="date" defaultValue={settings.eventDate ?? ""} />
            <TextArea wide name="privacyNote" label="Privacy note" rows={6} defaultValue={settings.privacyNote ?? ""} />
            <Field name="dailyEmailCap" label="Most emails in 24 hours" hint="The rest wait and go out later." type="number" min={0} required defaultValue={settings.dailyEmailCap} />
          </div>
        </Box>
        {settings.events.map((e) => (
          <Box key={e.id} title={e.name} names={EVENT_PARTS.map((n) => `${e.id}.${n}`)} open={e === settings.events[0]}>
            <div className="fields">
              <Field wide name={`${e.id}.name`} label="Name" required defaultValue={e.name} />
              <Field name={`${e.id}.day`} label="Day" type="date" defaultValue={e.day ?? ""} />
              <Field name={`${e.id}.startTime`} label="Start time" type="time" defaultValue={e.startTime ?? ""} />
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
