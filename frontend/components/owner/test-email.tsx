"use client";

import { useState } from "react";
import { sendTestEmail } from "@/backend/actions/admin";
import { cleanEmail } from "@/backend/details";
import { ActionButton, Field } from "../form";

export function TestEmail() {
  const [email, setEmail] = useState("");
  return (
    <div className="stack">
      <Field name="testEmail" label="Email address" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="row"><ActionButton action={() => sendTestEmail({ email: cleanEmail(email) })} done="Test email sent.">Send test</ActionButton></div>
      <p className="muted">Sends the thank-you email (no password button) with made-up details (JPEG-001, three sample events), to see the design and check that email works. It registers nobody.</p>
    </div>
  );
}
