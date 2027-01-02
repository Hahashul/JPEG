import type { Metadata } from "next";
import { pageNumber, Pages } from "@/frontend/components/admin/pages";
import { DownloadPhotos, PhotoFormSettings, PhotoItem } from "@/frontend/components/admin/photos";
import { need } from "@/frontend/components/load";
import { getAdminSettings, listPhotos } from "@/backend/actions/admin";

export const metadata: Metadata = { title: "Photos" };

export default async function PhotosPage({ searchParams }: PageProps<"/admin/photos">) {
  const { page } = await searchParams;
  const [settings, photos] = await Promise.all([getAdminSettings(), listPhotos({ page: pageNumber(page) })]);
  const { photoForm } = need(settings);
  const list = need(photos);
  return (
    <main>
      <h1>JPEG photos</h1>
      <div className="duo">
        <section className="box pan stack"><h2>Photo form: {photoForm.open ? "open" : "closed"}</h2><PhotoFormSettings photoForm={photoForm} /></section>
        {list.total > 0 && <section className="box pan stack"><h2>Download all</h2><DownloadPhotos total={list.total} pageSize={list.pageSize} /></section>}
      </div>
      <section className="stack">
        <h2>Photos sent ({list.total})</h2>
        {!list.rows.length && <p>No photos yet.</p>}
        {list.rows.length > 0 && <ul className="list rows two pics">{list.rows.map((p) => <PhotoItem key={p.personId} photo={p} />)}</ul>}
        <Pages list={list} href={(n) => `/admin/photos?page=${n}`} />
      </section>
    </main>
  );
}
