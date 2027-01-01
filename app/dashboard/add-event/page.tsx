import type { Metadata } from "next";
import { AddEventPoster } from "@/frontend/components/add-event-poster";
import { need } from "@/frontend/components/load";
import { getDashboard } from "@/backend/actions/participant";
import { getLanding } from "@/backend/actions/public";
import "../../(landing)/colours.css";
import "../../(landing)/landing.css";
import "../../(register)/register/register.css";
import "./add-event.css";
import "../../site-motion.css";

export const metadata: Metadata = { title: "Add an event" };

export default async function AddEventPage() {
  const { canAdd, contact, events } = need(await getDashboard());
  const site = need(await getLanding());
  // Nothing to add can mean "already in all" or "registration is closed". Closed is when an event is still missing.
  const mine = events.map((e) => e.id);
  const closed = !canAdd.length && site.events.some((e) => !mine.includes(e.id));
  return <AddEventPoster events={canAdd} contact={contact} closed={closed} />;
}
