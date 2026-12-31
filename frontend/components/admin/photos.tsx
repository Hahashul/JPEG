"use client";

import { useState } from "react";
import { getPhotoLinks, listPhotos, setGallery, setPhotoForm, startGalleryCopy, submitGalleryCopy } from "@/backend/actions/admin";
import { uploadImage } from "@/frontend/upload";
import type { AdminSettings, ImageLink, PhotoRow, Result } from "@/backend/types";
import { saveImages } from "../download";
import { ActionButton, ActionForm, Field, text, Tick } from "../form";
import { indiaInput, showMoment } from "../format";
import { PrivateImage } from "../image";

export function PhotoFormSettings({ photoForm }: { photoForm: AdminSettings["photoForm"] }) {
  return (
    <ActionForm submit="Save" done="Saved." action={(data) => setPhotoForm({ open: data.has("open"), deadline: text(data, "deadline") || null })}>
      <Tick name="open" defaultChecked={photoForm.open}>Open the photo form</Tick>
      <Field name="deadline" label="Deadline" hint="India time" type="datetime-local" defaultValue={indiaInput(photoForm.deadline)} />
    </ActionForm>
  );
}

/** The public gallery shows a small copy, made here in the browser, so the full photos are never downloaded by visitors. */
async function makeCopy(personId: string): Promise<Result> {
  const links = await getPhotoLinks({ personIds: [personId] });
  if (!links.ok) return links;
  const found = links.data[0];
  const photo = found && (await fetch(found.url).catch(() => null));
  if (!photo?.ok) return { ok: false, code: "failed", message: "A photo could not be opened. Try again." };
  const start = await startGalleryCopy({ personId });
  if (!start.ok) return start;
  const sent = await uploadImage(new File([await photo.blob()], "photo"), start.data.upload);
  if (!sent.ok) return sent;
  return submitGalleryCopy({ personId, path: start.data.path });
}

/** Names only, so a long list stays light. The photos are in the list below. */
export function GalleryForm({ photos, published }: { photos: PhotoRow[]; published: boolean }) {
  return (
    <ActionForm submit="Save gallery" done="Saved."
      check={(data) => (data.getAll("shown").length > 30 ? { shown: "Choose at most 30 photos." } : {})}
      action={async (data) => {
        const shown = data.getAll("shown").map(String);
        for (const id of shown) {
          if (photos.find((p) => p.personId === id)?.hasCopy) continue;
          const copy = await makeCopy(id);
          if (!copy.ok) return copy;
        }
        return setGallery({ personIds: shown, published: data.has("published") });
      }}>
      <Tick name="published" defaultChecked={published}>Show the gallery on the landing page</Tick>
      <p>Choose at most 30 photos. People see their name next to their photo.</p>
      <div className="picks">
        {photos.map((p) => <Tick key={p.personId} name="shown" value={p.personId} defaultChecked={p.show}>{p.name}, {p.enrollment}</Tick>)}
      </div>
    </ActionForm>
  );
}

export function PhotoItem({ photo }: { photo: PhotoRow }) {
  async function load(): Promise<Result<ImageLink>> {
    const links = await getPhotoLinks({ personIds: [photo.personId] });
    if (!links.ok) return links;
    return links.data[0] ? { ok: true, data: links.data[0] } : { ok: false, code: "failed", message: "This photo is not there any more." };
  }
  return (
    <li>
      <span><b>{photo.name}</b><br />{photo.enrollment}<br /><span className="muted">{photo.code}. Sent {showMoment(photo.submittedAt)}</span></span>
      <PrivateImage label="View photo" load={load} />
    </li>
  );
}

/** One button per page of the list, so a batch is never too big. */
export function DownloadPhotos({ total, pageSize }: { total: number; pageSize: number }) {
  const [progress, setProgress] = useState("");
  const batches = Array.from({ length: Math.ceil(total / pageSize) }, (_, i) => i + 1);

  async function download(page: number): Promise<Result<string>> {
    const list = await listPhotos({ page });
    if (!list.ok) return list;
    const { rows } = list.data;
    const failed: string[] = [];
    let count = 0;
    // Links last a few minutes, so ask for them ten at a time.
    for (let i = 0; i < rows.length; i += 10) {
      const part = rows.slice(i, i + 10);
      const links = await getPhotoLinks({ personIds: part.map((r) => r.personId) });
      if (!links.ok) return links;
      failed.push(...part.filter((r) => !links.data.some((l) => l.personId === r.personId)).map((r) => r.name));
      const missed = await saveImages(links.data, () => setProgress(`${++count} of ${rows.length}`));
      failed.push(...missed.map((m) => rows.find((r) => r.personId === m.personId)!.name));
    }
    setProgress("");
    if (failed.length) return { ok: false, code: "failed", message: `These did not download: ${failed.join(", ")}. Open them one by one in the list.` };
    return { ok: true, data: `${rows.length} downloaded.` };
  }

  return (
    <>
      <p>Your browser may ask to allow several downloads. Choose Allow.</p>
      <div className="row">
        {batches.map((page) => (
          <ActionButton key={page} action={() => download(page)} busy={`Downloading ${progress}`} done={(message) => message}>
            Download photos {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)}
          </ActionButton>
        ))}
      </div>
    </>
  );
}
