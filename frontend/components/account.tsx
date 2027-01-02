"use client";

import { useState } from "react";
import { forgotPassword, logOut, resendMyEmail } from "@/backend/actions/public";
import { cleanEmail } from "@/backend/details";
import { EmailField } from "./details";
import { ActionForm, attempt, text, Trap } from "./form";
import { clearStored } from "./stored";

const SENDERS = { forgot: forgotPassword, resend: resendMyEmail };

export function EmailLinkForm({ kind }: { kind: keyof typeof SENDERS }) {
  const [sent, setSent] = useState(false);
  if (sent) return <p className="note note-good" role="status">If this email is registered, a link is on its way. Check the spam folder too. Use the newest email: older links stop working.</p>;
  return (
    <ActionForm plain submit="Send me the link" busy="Sending…" onDone={() => setSent(true)}
      action={(data) => SENDERS[kind]({ email: cleanEmail(text(data, "email")), trap: text(data, "trap") })}>
      <EmailField required />
      <Trap />
    </ActionForm>
  );
}

export function LogOutButton({ className, children }: { className?: string; children?: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => {
      const result = await attempt(logOut);
      if (!result.ok) return setFailed(true);
      clearStored();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load also drops everything kept in memory
      window.location.assign("/");
    }}>{children ?? "Log out"}{failed && " (try again)"}</button>
  );
}
