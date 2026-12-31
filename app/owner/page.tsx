import { notFound } from "next/navigation";
import { BackupButtons } from "@/frontend/components/owner/backup";
import { MoneySummary } from "@/frontend/components/owner/money";
import { ClubMemberForm, MovePerson, TeamMaker } from "@/frontend/components/owner/people";
import { Admins, OpenSwitches, PricesForm, QrSlots, UpiForm } from "@/frontend/components/owner/setup";
import { OwnerBar } from "@/frontend/components/owner/bar";
import { listTeams } from "@/backend/actions/admin";
import { getMoney, getOwnerSettings } from "@/backend/actions/super-admin";
import "../(landing)/colours.css";
import "../admin/admin.css";
import "./owner.css";

const FONTS = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap";

const Box = ({ id, name, children }: { id: string; name: string; children: React.ReactNode }) => (
  <section id={id} className="box pan stack"><h2>{name}</h2>{children}</section>
);

// No title, loading or error screen of its own: for everyone else this address must look like any wrong address.
export default async function OwnerPage() {
  const result = await getOwnerSettings().catch(() => null);
  if (!result?.ok) notFound();
  const settings = result.data;
  const [money, teams] = await Promise.all([getMoney(), listTeams()]);

  const bad = (message: string) => <p className="field-error" role="alert">{message}</p>;
  const jump = [["open", "Open and close"], ["money", "Money"], ["prices", "Prices"], ["upi", "UPI"], ["qr", "QR images"], ["teams", "Team maker"], ["move", "Move a person"], ["club", "Club member"], ["admins", "Admins"], ["backup", "Backup"]];

  return (
    <div className="ad">
      <link rel="stylesheet" href={FONTS} />
      <OwnerBar />
      <main>
        <h1>Manage the event</h1>
        <nav className="jump" aria-label="On this page">{jump.map(([id, name]) => <a key={id} className="plain" href={`#${id}`}>{name}</a>)}</nav>
        <Box id="open" name="Open and close"><OpenSwitches settings={settings} /></Box>
        <Box id="money" name="Money">{money.ok ? <MoneySummary money={money.data} /> : bad(money.message)}</Box>
        <div className="duo">
          <Box id="prices" name="Prices"><PricesForm settings={settings} /></Box>
          <Box id="upi" name="UPI"><UpiForm settings={settings} /></Box>
        </div>
        <Box id="qr" name="QR images"><QrSlots slots={settings.qrSlots} /></Box>
        <div className="duo">
          <Box id="teams" name="Team maker"><TeamMaker /></Box>
          <Box id="move" name="Move a person">{teams.ok ? <MovePerson teams={teams.data} /> : bad(teams.message)}</Box>
        </div>
        <div className="duo">
          <Box id="club" name="Club member"><ClubMemberForm /></Box>
          <Box id="admins" name="Admins"><Admins admins={settings.admins} /></Box>
        </div>
        <Box id="backup" name="Backup"><BackupButtons /></Box>
      </main>
    </div>
  );
}
