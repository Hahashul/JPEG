import type { Metadata } from "next";
import { PosterLogin } from "@/frontend/components/login-poster";
import "../../(landing)/colours.css";
import "../../(landing)/landing.css";
import "../register/register.css";
import "./login.css";
import "../../site-motion.css";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return <PosterLogin />;
}
