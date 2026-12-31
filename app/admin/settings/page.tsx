import type { Metadata } from "next";
import { FaqForm, SettingsForm } from "@/frontend/components/admin/settings";
import { need } from "@/frontend/components/load";
import { getAdminSettings } from "@/backend/actions/admin";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = need(await getAdminSettings());
  return (
    <main>
      <h1>Settings</h1>
      <SettingsForm settings={settings} />
      <section className="stack narrow"><h2>Questions on the landing page</h2><FaqForm faq={settings.faq} /></section>
    </main>
  );
}
