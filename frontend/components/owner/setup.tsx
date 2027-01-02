"use client";

import { useState } from "react";
import { addAdmin, removeAdmin, savePrices, saveUpi, setOpen } from "@/backend/actions/super-admin";
import { cleanEmail } from "@/backend/details";
import type { OwnerSettings } from "@/backend/types";
import { EmailField } from "../details";
import { ActionButton, ActionForm, Field, text } from "../form";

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
      action={(data) => saveUpi({ upiId: text(data, "upiId"), payeeName: text(data, "payeeName") })}>
      <Field name="upiId" label="UPI ID" autoComplete="off" autoCapitalize="none" spellCheck={false} required defaultValue={settings.upiId ?? ""} />
      <Field name="payeeName" label="Name that payers see" defaultValue={settings.payeeName ?? ""} />
    </ActionForm>
  );
}

export function Admins({ admins }: { admins: OwnerSettings["admins"] }) {
  const [done, setDone] = useState("Added.");
  return (
    <div className="stack">
      {!admins.length && <p>No admins yet.</p>}
      <ul className="rows sw one">
        {admins.map((a) => (
          <li key={a.personId}>
            <span>{a.name}, {a.email}{a.passwordSet !== undefined && <small>{a.passwordSet ? "Password set" : "Not set"}</small>}</span>
            <ActionButton action={() => removeAdmin({ personId: a.personId })} confirm={`Remove ${a.name} as an admin?`}>Remove</ActionButton>
          </li>
        ))}
      </ul>
      <ActionForm reset submit="Add admin" busy="Adding…" done={done} onDone={(r: { emailed: boolean }) => setDone(r.emailed ? "Added. They get an email to set a password." : "Added. They log in with their usual password.")} action={(data) => addAdmin({ name: text(data, "name"), email: cleanEmail(text(data, "email")) })}>
        <Field name="name" label="Name" autoComplete="off" required />
        <EmailField required hint="They get an email to set a password." />
      </ActionForm>
    </div>
  );
}
