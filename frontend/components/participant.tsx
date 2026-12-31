"use client";

import { viewScreenshot } from "@/backend/actions/admin";
import { createTeam, joinTeam, startPhotoUpload, submitPhoto } from "@/backend/actions/participant";
import { uploadImage } from "@/frontend/upload";
import { ActionButton, ActionForm, Field, text } from "./form";
import { checkImage, ImageField, pickedImage, PrivateImage } from "./image";

export function ScreenshotButton({ paymentId }: { paymentId: string }) {
  return <PrivateImage label="View payment screenshot" load={() => viewScreenshot({ paymentId })} />;
}

export function TeamForms() {
  return (
    <div className="stack">
      <p>Make a team and share its code, or join a friend&apos;s team.</p>
      <ActionButton className="btn" action={createTeam} busy="Making your team…">Make a new team</ActionButton>
      <ActionForm submit="Join team" busy="Joining…" action={(data) => joinTeam({ code: text(data, "code").toUpperCase().replace(/\s/g, "") })}>
        <Field name="code" label="Team code from a friend" autoCapitalize="characters" autoComplete="off" spellCheck={false} required />
      </ActionForm>
    </div>
  );
}

export function PhotoForm({ replace }: { replace: boolean }) {
  return (
    <ActionForm check={checkImage} submit={replace ? "Replace my photo" : "Send my photo"} busy="Sending… keep this page open" done="Your photo is in."
      action={async (data) => {
        const place = await startPhotoUpload();
        if (!place.ok) return place;
        const upload = await uploadImage(pickedImage(data), place.data);
        return upload.ok ? submitPhoto() : upload;
      }}>
      <ImageField label="Your photo" />
      <p className="muted">Chosen photos may be shown publicly with your name.</p>
    </ActionForm>
  );
}
