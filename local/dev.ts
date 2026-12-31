// `npm run dev`: the stand-in for Supabase (data kept in .local/) plus `next dev`. Login links are printed here, never sent.
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { startSupabase } from "./supabase.ts";

const root = join(import.meta.dirname, "..");
const PASSWORD = "sample-password";
const local = await startSupabase({
  dir: join(root, ".local/db"), port: 54321, siteUrl: "http://localhost:3000",
  onEmail: ({ to, link }) => console.log(`\n[email to ${to}]\n  ${link}\n`),
});

if (local.fresh) {
  const hash = createHash("sha256").update(PASSWORD).digest("hex");
  const people = [
    ["owner@example.com", "Sample Owner", "super_admin", "BTXX25O0001"],
    ["admin@example.com", "Sample Admin", "admin", "BTXX25O0002"],
    ["student@example.com", "Sample Student", "user", "BTXX25O0003"],
  ];
  for (const [email, name, role, enrollment] of people) {
    const { rows: [{ id }] } = await local.db.query("insert into auth.users (email, password) values ($1, $2) returning id", [email, hash]);
    await local.db.query("insert into profiles (id, name, enrollment, email, phone, branch, year, role) values ($1, $2, $3, $4, '0000000000', 'CSE', 1, $5)", [id, name, enrollment, email, role]);
  }
  await local.db.query(`with p as (insert into payments (person_id, amount, type) select id, 49, 'club_member' from profiles where email = 'student@example.com' returning id, person_id)
    insert into registrations (person_id, event_id, payment_id, price) select person_id, e, id, 0 from p, unnest(array['treasure_hunt', 'jpeg']) e`);
  await local.db.query("update settings set upi_id = 'sample@upi', payee_name = 'Sample Payee', site_open = true");
  console.log(`Sample logins (password ${PASSWORD}): owner@example.com, admin@example.com, student@example.com`);
}

const next = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "dev"], {
  cwd: root, stdio: "inherit", env: { ...process.env, ...local.env },
});
const stop = async () => { next.kill(); await local.stop(); process.exit(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", stop);
