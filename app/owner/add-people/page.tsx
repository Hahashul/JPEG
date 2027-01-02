import { Bad, Box } from "@/frontend/components/admin/box";
import { ClubMemberForm } from "@/frontend/components/owner/people";
import { Admins } from "@/frontend/components/owner/setup";
import { getOwnerSettings } from "@/backend/actions/super-admin";

export default async function AddPeoplePage() {
  const result = await getOwnerSettings();
  return (
    <main>
      <h1>Add people</h1>
      <div className="duo">
        <Box name="Club member"><ClubMemberForm /></Box>
        <Box name="Admins">{result.ok ? <Admins admins={result.data.admins} /> : <Bad message={result.message} />}</Box>
      </div>
    </main>
  );
}
