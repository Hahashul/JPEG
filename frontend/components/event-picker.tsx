"use client";

import type { EventInfo } from "@/backend/types";
import { FieldError } from "./form";
import { rupees, showDay, showTime } from "./format";

export function EventPicker({ events, legend }: { events: EventInfo[]; legend: string }) {
  return (
    <fieldset className="stack">
      <legend>{legend}</legend>
      {events.map((e) => {
        return (
          <label key={e.id} className="choice">
            <input type="checkbox" name="eventIds" value={e.id} disabled={!e.open} />
            <span className="stack-tight">
              <span><strong>{e.name}</strong>, {rupees(e.price)}{e.type === "team" && " per person"}</span>
              <span className="muted">{showDay(e.day)}, {showTime(e.startTime)}</span>
              {!e.open && <span className="muted">Registration is closed</span>}</span>
          </label>
        );
      })}
      <FieldError name="eventIds" />
    </fieldset>
  );
}
