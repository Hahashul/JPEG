"use client";

import { addAdmin, removeAdmin, removeQrImage, savePrices, saveQrImage, saveUpi, setOpen } from "@/backend/actions/super-admin";
import { cleanEmail } from "@/backend/details";
import type { OwnerSettings } from "@/backend/types";
import { EmailField } from "../details";
import { ActionButton, ActionForm, Field, text } from "../form";
import { rupees } from "../format";
import { checkImage, ImageField, pickedImage } from "../image";
import { Img } from "../ui";

export function OpenSwitches({ settings }: { settings: OwnerSettings }) {
  const switches = [{ id: undefined, name: "Whole site", open: settings.siteOpen }, ...settings.events];
  return (
    <ul className="rows sw">
      {switches.map(({ id, name, open }) => (
        <li key={id ?? "site"}>
          <span><b>{name}</b>: {open ? "open" : "closed"}</span>
          <ActionButton action={() => setOpen({ eventId: id, open: !open })} confirm={`${open ? "Close" : "Open"} registration: ${name}?`}>{open ? "Close" : "Open"}</ActionButton>
        </li>
      ))}
    </ul>
  );
}

export function PricesForm({ settings: { events, prices } }: { settings: OwnerSettings }) {
  const price = { type: "number", min: 0, step: 1, required: true } as const;
  return (
    <ActionForm submit="Save prices" done="Saved. The site shows them now."
      confirm={() => "Change the prices? Earlier payments stay as they are."}
      action={(data) => savePrices({
        events: prices.events.map(({ id }) => ({ id, price: Number(data.get(id)) })),
        allThreePrice: Number(data.get("allThreePrice")),
        clubFee: Number(data.get("clubFee")),
      })}>
      {prices.events.map((p) => <Field key={p.id} {...price} name={p.id} label={`${events.find((e) => e.id === p.id)?.name ?? p.id}, rupees per person`} defaultValue={p.price} />)}
      <Field {...price} name="allThreePrice" label="All three together, rupees" defaultValue={prices.allThreePrice} />
      <Field {...price} name="clubFee" label="Club member fee, rupees" defaultValue={prices.clubFee} />
    </ActionForm>
  );
}

export function UpiForm({ settings }: { settings: OwnerSettings }) {
  return (
    <ActionForm submit="Save UPI details" done="Saved."
      confirm={(data) => (settings.upiId && text(data, "upiId") !== settings.upiId ? "A new UPI ID switches off all uploaded QR images. Continue?" : null)}
      action={(data) => saveUpi({ upiId: text(data, "upiId"), payeeName: text(data, "payeeName") })}>
      <Field name="upiId" label="UPI ID" autoComplete="off" autoCapitalize="none" spellCheck={false} required defaultValue={settings.upiId ?? ""} />
      <Field name="payeeName" label="Name that payers see" defaultValue={settings.payeeName ?? ""} />
    </ActionForm>
  );
}

export function QrSlots({ slots }: { slots: OwnerSettings["qrSlots"] }) {
  return (
    <div className="qrs">
      {slots.map(({ amount, inUse, imageUrl }) => (
        <article key={amount} className="stack">
          <h3>{rupees(amount)} {!inUse && <span className="tag">Not in use</span>}</h3>
          {imageUrl ? (
            <>
              <Img src={imageUrl} alt={`Uploaded QR code for ${rupees(amount)}`} />
              <p className="muted">Scan it with your UPI app and check that it asks for {rupees(amount)}.</p>
              <ActionButton action={() => removeQrImage({ amount })} confirm={`Remove the QR image for ${rupees(amount)}?`}>Remove image</ActionButton>
            </>
          ) : <p className="muted">No image. The site makes a QR code from the UPI ID and the amount.</p>}
          {inUse && (
            <ActionForm check={checkImage} submit={imageUrl ? "Replace image" : "Upload image"} busy="Uploading…" done="Saved. Now scan it to check the amount."
              action={(data) => saveQrImage({ amount, file: pickedImage(data) })}>
              <ImageField label="QR image" hint="JPEG, PNG or WebP, at most 400 KB" />
            </ActionForm>
          )}
        </article>
      ))}
    </div>
  );
}

export function Admins({ admins }: { admins: OwnerSettings["admins"] }) {
  return (
    <div className="stack">
      {!admins.length && <p>No admins yet.</p>}
      <ul className="rows sw">
        {admins.map((a) => (
          <li key={a.personId}>
            <span>{a.name}, {a.email}</span>
            <ActionButton action={() => removeAdmin({ personId: a.personId })} confirm={`Remove ${a.name} as an admin?`}>Remove</ActionButton>
          </li>
        ))}
      </ul>
      <ActionForm reset submit="Add admin" busy="Adding…" done="Added." action={(data) => addAdmin({ name: text(data, "name"), email: cleanEmail(text(data, "email")) })}>
        <Field name="name" label="Name" autoComplete="off" required />
        <EmailField required hint="They get an email to set a password." />
      </ActionForm>
    </div>
  );
}
