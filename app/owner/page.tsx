import { Bad, Box } from "@/frontend/components/admin/box";
import { MoneySummary } from "@/frontend/components/owner/money";
import { OpenSwitches } from "@/frontend/components/owner/setup";
import { getMoney, getOwnerSettings } from "@/backend/actions/super-admin";

export default async function OverviewPage() {
  const [settings, money] = await Promise.all([getOwnerSettings(), getMoney()]);
  return (
    <main>
      <h1>Overview</h1>
      {money.ok ? <MoneySummary money={money.data} /> : <Bad message={money.message} />}
      <Box name="Open and close">{settings.ok ? <OpenSwitches settings={settings.data} /> : <Bad message={settings.message} />}</Box>
    </main>
  );
}
