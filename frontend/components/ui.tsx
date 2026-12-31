import type { ReactNode } from "react";
import Link from "next/link";
import type { Announcement, Contact, EventInfo, Team } from "@/backend/types";
import { showDay, showMoment, showTime, TBA } from "./format";

export function Bar({ home = "/", children }: { home?: string; children: ReactNode }) {
  return (
    <header className="bar no-print">
      <nav className="bar-inside" aria-label="Main">
        <Link href={home} className="brand">JPEG</Link>
        {children}
      </nav>
    </header>
  );
}

export function Loading() {
  return <main className="page"><p role="status">Loading…</p></main>;
}

// Private images and QR codes come from links that expire, so the image service of the host cannot be used.
export function Img({ className = "picture", ...props }: { src: string; alt: string; className?: string; onError?: () => void }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img loading="lazy" decoding="async" {...props} alt={props.alt} className={className} />;
}

export function ContactLine({ contact }: { contact: Contact }) {
  if (!contact.name && !contact.phone) return <>{TBA}</>;
  return (
    <>
      {contact.name} {contact.phone && <a href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a>}
    </>
  );
}

export function EventFacts({ event, venue }: { event: Pick<EventInfo, "type" | "minTeam" | "maxTeam" | "day" | "startTime">; venue: string | null }) {
  return (
    <dl className="facts">
      <dt>Day</dt><dd>{showDay(event.day)}</dd>
      <dt>Time</dt><dd>{showTime(event.startTime)}</dd>
      <dt>Place</dt><dd>{venue || TBA}</dd>
      <dt>Who</dt><dd>{event.type === "team" ? `Team of ${event.minTeam} to ${event.maxTeam}` : "On your own"}</dd>
    </dl>
  );
}

export function Plan({ title, text }: { title: string; text: string | null }) {
  return <div className="stack-tight"><h3>{title}</h3><p className="text">{text || TBA}</p></div>;
}

export function Announcements({ list }: { list: Announcement[] }) {
  if (!list.length) return null;
  return (
    <section className="stack">
      <h2>Announcements</h2>
      {list.map((a) => (
        <article key={a.id} className="card">
          <h3>{a.title}</h3>
          <p className="text">{a.body}</p>
          <p className="muted">{showMoment(a.createdAt)}</p>
        </article>
      ))}
    </section>
  );
}

export function TeamMembers({ team }: { team: Team }) {
  return (
    <ul className="stack-tight">
      {team.members.map((m) => <li key={m.id}>{m.name} {m.leader && <span className="tag">Leader</span>}</li>)}
    </ul>
  );
}
