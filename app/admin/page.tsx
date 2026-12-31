import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { pageNumber, Pages } from "@/frontend/components/admin/pages";
import { EmailBox } from "@/frontend/components/admin/email-box";
import { ExportButton, PersonRow, ResendFailedButton } from "@/frontend/components/admin/people";
import { need } from "@/frontend/components/load";
import { getAdminSettings, listPeople } from "@/backend/actions/admin";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: PageProps<"/admin">) {
  const query = await searchParams;
  const search = String(query.search ?? "");
  const eventId = String(query.event ?? "");
  const [people, settings] = await Promise.all([listPeople({ search, eventId: eventId || undefined, page: pageNumber(query.page) }), getAdminSettings()]);
  const list = need(people);
  const { events } = need(settings);
  const failed = list.rows.filter((p) => p.loginEmail?.status === "failed").map((p) => p.id);

  return (
    <main>
      <div className="head"><h1>People</h1><ExportButton /></div>
      <EmailBox />
      <Form action="/admin" className="search" key={`${search}|${eventId}`}>
        <div className="field">
          <label htmlFor="search">Name, enrollment number, email or phone</label>
          <input className="input" id="search" name="search" type="search" defaultValue={search} />
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="event">Event</label>
            <select className="input" id="event" name="event" defaultValue={eventId}>
              <option value="">All events</option>
              {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <button className="btn">Search</button>
        </div>
      </Form>
      <div className="row">
        <p className="count" role="status">{list.total === 1 ? "1 person" : `${list.total} people`}</p>
        {(search || eventId) && <Link className="lk" href="/admin">Show everyone</Link>}
        {failed.length > 0 && <ResendFailedButton personIds={failed} />}
      </div>
      {!list.rows.length && <p>{search || eventId ? "Nobody matches this search." : "Nobody has registered yet."}</p>}
      {list.rows.length > 0 && (
        <div className="list">
          <div className="cols" aria-hidden="true"><span>Name</span><span>Enrollment number</span><span>Events</span><span>Login email</span><span /></div>
          <div>{list.rows.map((p) => <PersonRow key={p.id} person={p} events={events} />)}</div>
        </div>
      )}
      <Pages list={list} href={(page) => `/admin?${new URLSearchParams({ search, event: eventId, page: String(page) })}`} />
    </main>
  );
}
