"use client";

import { useState } from "react";
import { getPhotoLinks, listPhotos, setPhotoForm } from "@/backend/actions/admin";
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
