import type { Metadata } from "next";
import { need } from "@/frontend/components/load";
import { Registration } from "@/frontend/components/registration";
import { getLanding } from "@/backend/actions/public";
import "../../(landing)/colours.css";
import "../../(landing)/landing.css";
import "./register.css";
import "../../site-motion.css";

export const metadata: Metadata = { title: "Register" };

export default async function RegisterPage() {
  const site = need(await getLanding());
  // The form stays usable when registration is closed, for people who already hold a price. The server decides.
  return <Registration events={site.events} allThreePrice={site.allThreePrice} contact={site.contact} closed={!site.siteOpen} />;
}
