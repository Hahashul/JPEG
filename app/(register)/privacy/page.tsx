import type { Metadata } from "next";
import { TBA } from "@/frontend/components/format";
import { need } from "@/frontend/components/load";
import { Footer, Header, Paper, Top } from "@/frontend/components/register-poster";
import { ContactLine } from "@/frontend/components/ui";
import { getLanding } from "@/backend/actions/public";
import { LandingInit } from "../../(landing)/landing-init";
import "../../(landing)/colours.css";
import "../../(landing)/landing.css";
import "../register/register.css";
import "./privacy.css";
import "../../site-motion.css";

export const metadata: Metadata = { title: "Privacy note" };

export default async function PrivacyPage() {
  const { privacyNote, contact } = need(await getLanding());
  return (
    <div className="lp rg pv mv">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Yusei+Magic&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap" />
      <Header />
      <Top kind="pay priv" sheet="blu" title="Privacy note">
        <div className="kana d" lang="ja">秘密</div>
        <div className="st guy" data-st="key" />
      </Top>
      <main>
        <div className="p sh read" style={{ "--r": "0deg" } as React.CSSProperties}>
          <span className="fib" data-tear="9" />
          <div className="t nw" data-tear="9"><p className="pnote">{privacyNote || TBA}</p></div>
        </div>
        <Paper tone="or" className="ask"><h2 className="s">Questions about your data?</h2><p>Contact: <ContactLine contact={contact} /></p></Paper>
      </main>
      <Footer />
      <LandingInit />
    </div>
  );
}
