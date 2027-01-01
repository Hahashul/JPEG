import type { Metadata } from "next";
import { PosterForgot } from "@/frontend/components/login-poster";
import "../../(landing)/colours.css";
import "../../(landing)/landing.css";
import "../register/register.css";
import "../login/login.css";
import "./forgot-password.css";
import "../../site-motion.css";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return <PosterForgot />;
}
