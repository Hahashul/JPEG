import type { Metadata } from "next";
import { need } from "@/frontend/components/load";
import { PosterDashboard, PosterNotRegistered } from "@/frontend/components/dashboard-poster";
import { getDashboard } from "@/backend/actions/participant";
import "../(landing)/colours.css";
import "../(landing)/landing.css";
import "../(register)/register/register.css";
import "../(register)/login/login.css";
import "./dashboard.css";
import "../site-motion.css";

export const metadata: Metadata = { title: "My events" };

export default async function DashboardPage() {
  const d = need(await getDashboard());
  return d.registered ? <PosterDashboard d={d} /> : <PosterNotRegistered />;
}
