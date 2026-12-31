import type { Metadata } from "next";
import { EmailLinkForm } from "@/frontend/components/account";
import { need } from "@/frontend/components/load";
import { ContactLine } from "@/frontend/components/ui";
import { getLanding } from "@/backend/actions/public";

export const metadata: Metadata = { title: "Didn't get my email?" };

export default async function ResendEmailPage() {
  const { contact } = need(await getLanding());
  return (
    <main className="page">
      <h1>Didn&apos;t get my email?</h1>
      <p>Look in the spam folder first. If it is not there, write the email you registered with and we send it again.</p>
      <EmailLinkForm kind="resend" />
      <p>Wrong email at registration, or still nothing? Contact: <ContactLine contact={contact} /></p>
    </main>
  );
}
