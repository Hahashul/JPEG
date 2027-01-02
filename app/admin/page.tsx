import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { pageNumber, Pages } from "@/frontend/components/admin/pages";
import { ExportButton, PeopleBoard, ResendFailedButton } from "@/frontend/components/admin/people";
import { rupees } from "@/frontend/components/format";
import { need } from "@/frontend/components/load";
import { getAdminSettings, getMoneyTotal, listPeople } from "@/backend/actions/admin";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: PageProps<"/admin">) {
  const query = await searchParams;
  const search = String(query.search ?? "");
  const eventId = String(query.event ?? "");
  const [people, settings, money] = await Promise.all([listPeople({ search, eventId: eventId || undefined, page: pageNumber(query.page) }), getAdminSettings(), getMoneyTotal()]);
  const list = need(people);
  // The count at the top is everyone registered, not only what the search found.
  const everyone = search || eventId ? need(await listPeople({})).total : list.total;
  const link = (event: string) => `/admin?${new URLSearchParams({ search, event })}`;
  const { events } = need(settings);
  const failed = list.rows.filter((p) => p.loginEmail?.status === "failed").map((p) => p.id);

  return (
    <main>
      <div className="head"><h1>People</h1><ExportButton /></div>
      <section className="sum">
        <div className="cash">Total money collected<b className="num">{money.ok ? rupees(money.data.total) : "..."}</b><span>What people say they paid</span></div>
        <div className="ppl">Registered<b className="num">{everyone}</b><span>{everyone === 1 ? "person" : "people"}</span></div>
      </section>
      <Form action="/admin" className="search" key={`${search}|${eventId}`}>
        <div className="field">
          <label htmlFor="search">Name, enrollment number, email or phone</label>
          <input className="input" id="search" name="search" type="search" defaultValue={search} />
        </div>
        <nav className="chips" aria-label="Event">
          {[["", "All events"], ...events.map((e) => [e.id, e.name])].map(([id, name]) => <Link key={id} className={id === eventId ? "btn" : "btn-plain"} href={link(id)} aria-current={id === eventId ? "true" : undefined}>{name}</Link>)}
        </nav>
        <div className="two">
          <div className="field evsel">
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
      {list.rows.length > 0 && <PeopleBoard key={list.rows.map((p) => p.id).join()} people={list.rows} events={events} />}
      <Pages list={list} href={(page) => `/admin?${new URLSearchParams({ search, event: eventId, page: String(page) })}`} />
    </main>
  );
}
