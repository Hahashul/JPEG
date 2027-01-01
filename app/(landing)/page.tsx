import type { Metadata } from "next";
import { loadLanding } from "@/frontend/components/load";
import { fillLanding } from "./fill";
import { LandingInit } from "./landing-init";
import { LandingLive } from "./live";
import "./colours.css";
import "./landing.css";
import "./landing-motion.css";

export async function generateMetadata(): Promise<Metadata> {
  const result = await loadLanding();
  const site = result.ok ? result.data : null;
  const title = site?.previewTitle || "JPEG";
  const description = site?.previewDescription || site?.tagline || "JPEG event registration";
  const images = [site?.previewImage || "/preview.png"];
  return { title: { absolute: title }, description, openGraph: { title, description, images }, twitter: { card: "summary_large_image", title, description, images } };
}

export default async function Home() {
  const result = await loadLanding();
  const html = fillLanding(result.ok ? result.data : null);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Yusei+Magic&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap" />
      <div className="lp" dangerouslySetInnerHTML={{ __html: html }} />
      <LandingInit />
      <LandingLive />
    </>
  );
}
