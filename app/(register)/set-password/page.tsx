import type { Metadata } from "next";
import { PosterSetPassword } from "@/frontend/components/login-poster";
import "../../(landing)/colours.css";
import "../../(landing)/landing.css";
import "../register/register.css";
import "../login/login.css";
import "./set-password.css";
import "../../site-motion.css";

export const metadata: Metadata = { title: "Set your password" };

export default async function SetPasswordPage({ searchParams }: PageProps<"/set-password">) {
  const { token } = await searchParams;
  return <PosterSetPassword token={typeof token === "string" && token ? token : undefined} />;
}
