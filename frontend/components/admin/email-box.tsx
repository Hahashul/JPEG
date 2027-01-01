"use client";

import { useState } from "react";
import { sendLoginTo, sendTestEmail } from "@/backend/actions/admin";
import { cleanEmail } from "@/backend/details";
import { ActionButton, Field } from "../form";

export function EmailBox() {
  const [email, setEmail] = useState("");
  const address = cleanEmail(email);
  return (
    <details className="box">
      <summary><h2>Email box</h2><i className="arr" /></summary>
      <div className="in stack">
        <div className="mail">
          <Field name="testEmail" label="Email address" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="row">
            <ActionButton action={() => sendTestEmail({ email: address })} done="Test email sent.">Test</ActionButton>
            <ActionButton action={() => sendLoginTo({ email: address })} done="Login email sent.">Send</ActionButton>
          </div>
        </div>
        <p className="muted">Test sends the thank-you email (no password button) with made-up details (JPEG-001, three sample events), to see the design and check that email works. It registers nobody. Send sends the right email for this address: the invite if nobody is registered, the welcome (set password) if they are.</p>
        <p className="muted">Wrong email for a student? Correct it on their entry below, then use Send. Their events stay.</p>
      </div>
    </details>
  );
}
