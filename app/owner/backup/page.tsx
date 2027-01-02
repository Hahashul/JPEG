import { Box } from "@/frontend/components/admin/box";
import { TestEmail } from "@/frontend/components/owner/test-email";
import { BackupButtons } from "@/frontend/components/owner/backup";

export default function BackupPage() {
  return (
    <main>
      <h1>Backup</h1>
      <div className="duo">
        <Box name="Backup"><BackupButtons /></Box>
        <Box name="Test email"><TestEmail /></Box>
      </div>
    </main>
  );
}
