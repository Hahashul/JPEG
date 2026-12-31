"use client";

import { useState } from "react";
import { BRANCHES, cleanEmail, cleanEnrollment, cleanPhone, enrollmentOk, ENROLLMENT_EXAMPLE, suggestEmail, YEAR_NAMES, YEARS } from "@/backend/details";
import type { PersonDetails } from "@/backend/types";
import { Field, Select, text, type Errors } from "./form";

export const readDetails = (data: FormData): PersonDetails => ({
  name: text(data, "name"),
  enrollment: cleanEnrollment(text(data, "enrollment")),
  email: cleanEmail(text(data, "email")),
  phone: cleanPhone(text(data, "phone")) ?? text(data, "phone"),
  branch: text(data, "branch"),
  year: Number(data.get("year")),
});

export function checkDetails(data: FormData): Errors {
  const d = readDetails(data);
  const errors: Errors = {};
  if (!d.name) errors.name = "Write the full name.";
  if (!enrollmentOk(d.enrollment)) errors.enrollment = "Write the enrollment number with letters and digits only, 6 to 20 of them.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.email = "Write a full email address, like name@example.com.";
  if (!cleanPhone(d.phone)) errors.phone = "Write a phone number with 10 digits.";
  if (!d.branch) errors.branch = "Choose the branch.";
  if (!d.year) errors.year = "Choose the year.";
  return errors;
}

/** An admin or a login sent by hand can have no student details yet: then all four stay empty, or all four are filled. */
const withoutDetails = (person?: PersonDetails) => !!person && !person.enrollment && !person.phone && !person.branch && !person.year;

/** Like checkDetails, but a person with no student details may keep all four empty. */
export const checkDetailsOf = (person?: PersonDetails) => (data: FormData): Errors => {
  const d = readDetails(data);
  if (withoutDetails(person) && !d.enrollment && !d.phone && !d.branch && !d.year) {
    const errors: Errors = {};
    if (!d.name) errors.name = "Write the full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.email = "Write a full email address, like name@example.com.";
    return errors;
  }
  return checkDetails(data);
};

export function DetailsFields({ person }: { person?: PersonDetails }) {
  const need = !withoutDetails(person);
  return (
    <>
      <Field wide name="name" label="Full name" autoComplete="name" required defaultValue={person?.name} />
      <Field name="enrollment" label="Enrollment number" hint={`Usually looks like ${ENROLLMENT_EXAMPLE}`} autoComplete="off" autoCapitalize="characters" spellCheck={false} required={need} defaultValue={person?.enrollment} />
      <EmailField hint="The login link goes to this address." defaultValue={person?.email} />
      <Field wide name="phone" label="Phone number" hint="For calls and WhatsApp" type="tel" autoComplete="tel" required={need} defaultValue={person?.phone} />
      <Select wide name="branch" label="Branch" required={need} defaultValue={person?.branch ?? ""}>
        <option value="">Choose</option>
        {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
      </Select>
      <Select wide name="year" label="Year" required={need} defaultValue={person?.year ?? ""}>
        <option value="">Choose</option>
        {YEARS.map((y) => <option key={y} value={y}>{YEAR_NAMES[y]}</option>)}
      </Select>
    </>
  );
}

/** Offers a fix for an obvious slip, never forces it. */
export function EmailField({ hint, defaultValue, required = true }: { hint?: string; defaultValue?: string; required?: boolean }) {
  const [better, setBetter] = useState<string | null>(null);
  return (
    <Field name="email" label="Email" hint={hint} type="email" autoComplete="email" defaultValue={defaultValue} required={required}
      onInput={(e) => setBetter(suggestEmail(e.currentTarget.value))}
      after={better && (
        <p role="status">
          Did you mean {better}?{" "}
          <button type="button" className="btn-link" onClick={(e) => {
            const input = e.currentTarget.form!.elements.namedItem("email") as HTMLInputElement;
            input.value = better;
            input.dispatchEvent(new Event("input", { bubbles: true })); // so that the form remembers it
          }}>Yes, use it</button>
        </p>
      )} />
  );
}
