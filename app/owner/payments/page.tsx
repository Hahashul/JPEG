import { Bad, Box } from "@/frontend/components/admin/box";
import { PricesForm, UpiForm } from "@/frontend/components/owner/setup";
import { getOwnerSettings } from "@/backend/actions/super-admin";

export default async function PaymentsPage() {
  const result = await getOwnerSettings();
  return (
    <main>
      <h1>Payments</h1>
      {result.ok ? (
        <div className="duo">
          <Box name="Prices"><PricesForm settings={result.data} /></Box>
          <Box name="UPI"><UpiForm settings={result.data} /></Box>
        </div>
      ) : <Bad message={result.message} />}
    </main>
  );
}
