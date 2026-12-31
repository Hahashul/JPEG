import type { Metadata } from "next";
import { AnnouncementForm } from "@/frontend/components/admin/announcements";
import { need } from "@/frontend/components/load";
import { getAdminSettings } from "@/backend/actions/admin";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const { announcements } = need(await getAdminSettings());
  return (
    <main>
      <h1>Announcements</h1>
      <div className="split">
        <section className="box pan stack"><h2>New announcement</h2><AnnouncementForm /></section>
        <section className="stack">
          <h2>All announcements</h2>
          {!announcements.length && <p>No announcements yet.</p>}
          {announcements.length > 0 && <div className="list">{announcements.map((a) => <AnnouncementForm key={a.id} item={a} />)}</div>}
        </section>
      </div>
    </main>
  );
}
