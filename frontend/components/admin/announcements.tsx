"use client";

import { deleteAnnouncement, saveAnnouncement } from "@/backend/actions/admin";
import type { Announcement } from "@/backend/types";
import { ActionButton, ActionForm, Field, text, TextArea, Tick } from "../form";
import { showMoment } from "../format";

/** Without `item` it writes a new one. */
export function AnnouncementForm({ item }: { item?: Announcement }) {
  const form = (
    <>
      <ActionForm submit={item ? "Save" : "Add announcement"} done="Saved." reset={!item}
        extra={item && <ActionButton action={() => deleteAnnouncement({ id: item.id })} confirm={`Delete "${item.title}"? This cannot be undone.`} busy="Deleting…">Delete</ActionButton>}
        action={(data) => saveAnnouncement({ id: item?.id, title: text(data, "title"), body: text(data, "body"), published: data.has("published") })}>
        <Field name="title" label="Title" defaultValue={item?.title} />
        <TextArea name="body" label="Text" defaultValue={item?.body} />
        <Tick name="published" defaultChecked={item?.published ?? true}>Show on the site</Tick>
      </ActionForm>
    </>
  );
  if (!item) return form;
  return (
    <details className="per an">
      <summary>
        <span className="n">{item.title} {!item.published && <b className="tag q">Draft</b>}</span>
        <span className="muted">Created {showMoment(item.createdAt)}, last changed {showMoment(item.editedAt)}</span>
        <i className="arr" />
      </summary>
      <div className="more one"><div className="stack">{form}</div></div>
    </details>
  );
}
