import type { Metadata } from "next";
import { need } from "@/components/load";
import { PosterDashboard, PosterNotRegistered } from "@/components/dashboard-poster";
import { getDashboard } from "@/lib/actions/participant";
import "../(landing)/colours.css";
import "../(landing)/landing.css";
import "../(register)/register/register.css";
import "../(register)/login/login.css";
import "./dashboard.css";

export const metadata: Metadata = { title: "My events" };

export default async function DashboardPage() {
  const d = need(await getDashboard());
  return d.registered ? <PosterDashboard d={d} /> : <PosterNotRegistered />;
}
