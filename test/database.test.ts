// Runs the migrations on a throwaway local Postgres and checks every rule of build plan section 3.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, test } from "node:test";
import EmbeddedPostgres from "embedded-postgres";
import type { Client } from "pg";

let server: EmbeddedPostgres;
let db: Client;

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });

before(async () => {
  server = new EmbeddedPostgres({
    databaseDir: join(mkdtempSync(join(tmpdir(), "jpeg-db-")), "data"),
    port: await freePort(),
    user: "postgres",
    password: "local-test",
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  await server.initialise();
  await server.start();
  db = server.getPgClient();
  await db.connect();
  await db.query(readFileSync("test/supabase-stub.sql", "utf8"));
  for (const file of readdirSync("database/migrations").sort())
    await db.query(readFileSync(`database/migrations/${file}`, "utf8"));
});
after(async () => {
  await db?.end();
  await server?.stop();
});

// Every test runs in a transaction that is thrown away.
beforeEach(() => db.query("begin"));
afterEach(() => db.query("rollback"));

let counter = 0;
async function person(c = db, fields: Record<string, unknown> = {}) {
  const id = randomUUID();
  const n = ++counter;
  await c.query("insert into auth.users (id) values ($1)", [id]);
  const row = { id, name: "Sample", enrollment: `SAMPLE${n}`, email: `p${n}@example.com`, phone: "0000000000", branch: "CSE", year: 1, ...fields };
  await insert("profiles", row, c);
  return id;
}
async function insert(table: string, row: Record<string, unknown>, c = db) {
  const keys = Object.keys(row);
  const { rows } = await c.query(
    `insert into public.${table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`,
    Object.values(row),
  );
  return rows[0];
}
const payment = (person_id: string, fields: Record<string, unknown> = {}, c = db) => {
  const u = randomUUID();
  return insert("payments", { person_id, amount: 49, type: "single", image_path: u, original_fingerprint: `o${u}`, stored_fingerprint: `s${u}`, ...fields }, c);
};
async function register(person_id: string, event_id: string, c = db) {
  const { id } = await payment(person_id, {}, c);
  return insert("registrations", { person_id, event_id, payment_id: id, price: 49 }, c);
}
async function hunter(c = db) {
  const id = await person(c);
  await register(id, "treasure_hunt", c);
  return id;
}
async function team(leader_id: string, join_code: string, c = db) {
  const { id } = await insert("teams", { leader_id, join_code }, c);
  await insert("team_members", { team_id: id, person_id: leader_id }, c);
  return id as string;
}
/** Expects a refusal, and leaves the transaction usable. */
async function refused(action: () => Promise<unknown>, pattern: RegExp) {
  await db.query("savepoint s");
  await assert.rejects(action, pattern);
  await db.query("rollback to s");
}
async function as(role: string, id?: string) {
  await db.query(`set local role ${role}`);
  await db.query("select set_config('request.jwt.claims', $1, true)", [id ? JSON.stringify({ sub: id }) : ""]);
}
const count = async (table: string) => (await db.query(`select 1 from public.${table}`)).rowCount;

const UNIQUE = /duplicate key/;
const CHECK = /violates check constraint/;
const FK = /violates foreign key constraint/;
const DENIED = /permission denied/;
const FINAL = /is not allowed/;

test("profiles: same ID as the login", async () => {
  await refused(() => insert("profiles", { id: randomUUID(), name: "A", enrollment: "SAMPLEX", email: "x@example.com", phone: "0000000000", branch: "CSE", year: 1 }), FK);
});

test("profiles: enrollment unique, 6 to 20 capitals and digits, no spaces", async () => {
  await person(db, { enrollment: "BTXX25O0000" });
  await refused(() => person(db, { enrollment: "BTXX25O0000" }), UNIQUE);
  await refused(() => person(db, { enrollment: "BTXX2500000" }), UNIQUE); // zero for the letter O in 7th place
  await person(db, { enrollment: "BTXX25OO000" }); // only the 7th place is forgiving
  await person(db, { enrollment: "ABCDEFO1" });
  await person(db, { enrollment: "ABCDEF01" }); // and only with 11 characters
  for (const enrollment of ["btxx25o0001", "BTXX 25O0001", "AB123", "A".repeat(21)])
    await refused(() => person(db, { enrollment }), CHECK);
});

test("profiles: phone is 10 digits", async () => {
  await refused(() => person(db, { phone: "+910000000000" }), CHECK);
});

test("profiles: email unique and lower case", async () => {
  await person(db, { email: "a@example.com" });
  await refused(() => person(db, { email: "a@example.com" }), UNIQUE);
  await refused(() => person(db, { email: "B@example.com" }), CHECK);
});

test("profiles: only the three roles, user at first", async () => {
  const id = await person();
  assert.equal((await db.query("select role from profiles where id = $1", [id])).rows[0].role, "user");
  await refused(() => person(db, { role: "owner" }), CHECK);
});

test("profiles: one super_admin, and the server cannot give roles", async () => {
  const id = await person(db, { role: "super_admin" });
  await refused(() => person(db, { role: "super_admin" }), UNIQUE);
  await db.query("grant insert on auth.users to service_role");
  await as("service_role");
  for (const role of ["admin", "super_admin"]) {
    await refused(() => person(db, { role }), DENIED);
    await refused(() => db.query("update profiles set role = $1 where id = $2", [role, id]), DENIED);
  }
});

test("events: starting prices", async () => {
  const { rows } = await db.query("select id, price from events order by id");
  assert.deepEqual(rows, [{ id: "jpeg", price: 49 }, { id: "rps", price: 49 }, { id: "treasure_hunt", price: 69 }]);
  const s = (await db.query("select all_three_price, club_fee, site_open from settings")).rows[0];
  assert.deepEqual(s, { all_three_price: 149, club_fee: 39, site_open: false });
});

test("events: exactly one team event", async () => {
  await refused(() => insert("events", { id: "quiz", name: "Quiz", type: "team", price: 1, min_team: 3, max_team: 4 }), CHECK);
  await refused(() => db.query("delete from events where id = 'treasure_hunt'"), FINAL);
  await refused(() => db.query("update events set type = 'solo', min_team = 1, max_team = 1 where id = 'treasure_hunt'"), CHECK);
  await refused(() => db.query("update events set id = 'x', type = 'solo', min_team = 1, max_team = 1 where id = 'treasure_hunt'"), FINAL);
  await insert("events", { id: "quiz", name: "Quiz", type: "solo", price: 1 });
});

test("payments: image compulsory except club_member", async () => {
  const id = await person();
  const none = { image_path: null, original_fingerprint: null, stored_fingerprint: null };
  for (const type of ["all", "single", "two_events", "upgrade"])
    await refused(() => payment(id, { type, ...none }), CHECK);
  await refused(() => payment(id, { image_path: null }), CHECK);
  await payment(id, { type: "club_member", ...none });
});

test("payments: each fingerprint is unique", async () => {
  const id = await person();
  await payment(id, { original_fingerprint: "o", stored_fingerprint: "s" });
  await refused(() => payment(id, { original_fingerprint: "o" }), UNIQUE);
  await refused(() => payment(id, { stored_fingerprint: "s" }), UNIQUE);
});

test("payments: nobody can delete or change one", async () => {
  await payment(await person());
  await refused(() => db.query("delete from payments"), FINAL);
  await refused(() => db.query("truncate payments cascade"), FINAL);
  await refused(() => db.query("update payments set amount = 1"), FINAL);
  await as("service_role");
  await refused(() => db.query("delete from payments"), DENIED);
});

test("registrations: unique per person and event, on the person's own payment", async () => {
  const id = await person();
  await register(id, "rps");
  await refused(() => register(id, "rps"), UNIQUE);
  const other = await payment(await person());
  await refused(() => insert("registrations", { person_id: id, event_id: "jpeg", payment_id: other.id, price: 49 }), FK);
});

test("teams: join code unique, Treasure Hunt only, one team per person", async () => {
  const [a, b] = [await hunter(), await hunter()];
  await team(a, "AAAAAA");
  await refused(() => team(b, "AAAAAA"), UNIQUE);
  await refused(() => team(a, "BBBBBB"), UNIQUE);
  const solo = await person();
  await register(solo, "rps");
  await refused(() => team(solo, "CCCCCC"), FK);
  await refused(() => insert("teams", { leader_id: b, join_code: "DDDDDD", event_id: "rps" }), CHECK);
  // Someone in a team keeps the Treasure Hunt registration until they are moved out.
  await refused(() => db.query("delete from registrations where person_id = $1", [a]), FK);
});

test("teams: the leader is a member", async () => {
  await refused(async () => {
    await insert("teams", { leader_id: await hunter(), join_code: "AAAAAA" });
    await db.query("set constraints all immediate");
  }, FK);
});

test("teams: never a fifth member", async () => {
  const id = await team(await hunter(), "AAAAAA");
  for (let i = 0; i < 3; i++) await insert("team_members", { team_id: id, person_id: await hunter() });
  const fifth = await hunter();
  await refused(() => insert("team_members", { team_id: id, person_id: fifth }), /team is full/);
  await team(fifth, "BBBBBB");
  await refused(() => db.query("update team_members set team_id = $1 where person_id = $2", [id, fifth]), /team is full/);
  await refused(() => db.query("update events set max_team = 5 where id = 'treasure_hunt'"), CHECK);
});

test("quotes: expire after 30 minutes", async () => {
  const q = await insert("quotes", { event_ids: ["rps"], amount: 49 });
  assert.equal(q.expires_at - q.created_at, 30 * 60_000);
  await refused(() => insert("quotes", { event_ids: ["rps"], amount: 49, expires_at: "2099-01-01" }), CHECK);
});

test("qr_images: one per amount", async () => {
  const row = { amount: 49, image_path: "a", upi_id: "sample@upi", uploaded_by: await person() };
  await insert("qr_images", row);
  await refused(() => insert("qr_images", row), UNIQUE);
});

test("photos: one per person, JPEG registration needed", async () => {
  const id = await person();
  await register(id, "rps");
  await refused(() => insert("photos", { person_id: id, image_path: "a" }), FK);
  await refused(() => insert("photos", { person_id: id, image_path: "a", event_id: "rps" }), CHECK);
  await register(id, "jpeg");
  await insert("photos", { person_id: id, image_path: "a" });
  await refused(() => insert("photos", { person_id: id, image_path: "b" }), UNIQUE);
});

test("emails: one unsent login email per person", async () => {
  const person_id = await person();
  await refused(() => insert("emails", { person_id, kind: "login", status: "lost" }), CHECK);
  await insert("emails", { person_id, kind: "login" });
  for (const status of ["waiting", "sending", "failed"]) {
    await db.query("update emails set status = $1", [status]);
    await refused(() => insert("emails", { person_id, kind: "login" }), UNIQUE);
  }
  await db.query("update emails set status = 'sent', sent_at = now()");
  await insert("emails", { person_id, kind: "login" });
});

test("settings: one row; cannot open without a UPI ID", async () => {
  await refused(() => insert("settings", { all_three_price: 1, club_fee: 1 }), UNIQUE);
  await refused(() => db.query("update settings set site_open = true"), CHECK);
  await db.query("update settings set site_open = true, upi_id = 'sample@upi'");
});

test("change_log: who, when, old and new value of settings, prices and people", async () => {
  const admin = await person();
  const id = await person();
  await register(id, "rps"); // registering yourself is not a logged change
  assert.equal(await count("change_log"), 0);
  await as("service_role");
  await db.query("select set_config('request.headers', $1, true)", [JSON.stringify({ "x-actor": admin })]);
  await db.query("update settings set all_three_price = 150");
  await db.query("update events set price = 70 where id = 'treasure_hunt'");
  await db.query("update profiles set name = 'New' where id = $1", [id]);
  await db.query("update profiles set name = 'New' where id = $1", [id]); // nothing changed, nothing logged
  await db.query("delete from registrations where person_id = $1", [id]);
  const { rows } = await db.query("select * from change_log order by id");
  assert.deepEqual(rows.map((r) => [r.what, r.target]), [["settings", "true"], ["events", "treasure_hunt"], ["profiles", id], ["registrations", id]]);
  assert.deepEqual([rows[1].old_value, rows[1].new_value], [{ price: 69 }, { price: 70 }]);
  assert.ok(rows.every((r) => r.changed_by === admin && r.changed_at));
  await refused(() => db.query("delete from change_log"), DENIED);
});

test("access: row level security on every table, and browsers can never write", async () => {
  const { rows } = await db.query(`
    select c.relname, c.relrowsecurity rls,
      has_any_column_privilege(r, c.oid, 'insert, update') or has_table_privilege(r, c.oid, 'insert, update, delete, truncate') writes
    from pg_class c, unnest(array['anon', 'authenticated']) r
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')`);
  assert.equal(rows.length, 18 * 2);
  assert.deepEqual(rows.filter((r) => !r.rls || r.writes), []);
});

test("access: visitors read events, published announcements, FAQ and public settings only", async () => {
  await insert("announcements", { title: "Shown", body: "", published: true });
  await insert("announcements", { title: "Draft", body: "" });
  await insert("faq", { question: "Q", answer: "A" });
  await as("anon");
  assert.equal(await count("events"), 3);
  assert.equal(await count("faq"), 1);
  assert.deepEqual((await db.query("select title from announcements")).rows, [{ title: "Shown" }]);
  await db.query("select site_open, all_three_price, venue from settings");
  await refused(() => db.query("select whatsapp_link from events"), DENIED);
  for (const column of ["club_fee", "upi_id", "payee_name", "daily_email_cap"])
    await refused(() => db.query(`select ${column} from settings`), DENIED);
  for (const table of ["profiles", "payments", "registrations", "teams", "team_members", "quotes", "qr_images", "photos", "emails", "change_log"])
    await refused(() => count(table), DENIED);
});

test("access: a person, even an admin, reads only their own rows", async () => {
  const people = [await hunter(), await hunter()];
  for (const [i, id] of people.entries()) {
    await team(id, `AAAAA${i}`);
    await register(id, "jpeg");
    await insert("photos", { person_id: id, image_path: id });
  }
  await db.query("update profiles set role = 'super_admin' where id = $1", [people[0]]);
  await as("authenticated", people[0]);
  assert.deepEqual((await db.query("select id from profiles")).rows, [{ id: people[0] }]);
  for (const table of ["registrations", "payments", "photos", "team_members"]) {
    const { rows } = await db.query(`select distinct person_id from public.${table}`);
    assert.deepEqual(rows, [{ person_id: people[0] }], table);
  }
  assert.deepEqual((await db.query("select join_code from teams")).rows, [{ join_code: "AAAAA0" }]);
  for (const table of ["quotes", "qr_images", "emails", "change_log"])
    await refused(() => count(table), DENIED);
  await as("authenticated"); // a session without a person
  for (const table of ["profiles", "registrations", "payments", "photos", "teams", "team_members"])
    assert.equal(await count(table), 0, table);
});

test("access: teammates see their shared team", async () => {
  const [a, b] = [await hunter(), await hunter()];
  await insert("team_members", { team_id: await team(a, "AAAAAA"), person_id: b });
  await as("authenticated", b);
  assert.equal(await count("team_members"), 2);
  assert.equal(await count("teams"), 1);
});

test("access: the server can read and write", async () => {
  await db.query("grant insert on auth.users to service_role");
  await as("service_role");
  await team(await hunter(), "AAAAAA");
  assert.equal(await count("payments"), 1);
});

test("storage: private buckets with the hard size limits", async () => {
  const { rows } = await db.query("select id, public, file_size_limit::int size from storage.buckets order by id");
  assert.deepEqual(rows, [
    { id: "photos", public: false, size: 1024 * 1024 },
    { id: "qr", public: false, size: 400 * 1024 },
    { id: "screenshots", public: false, size: 400 * 1024 },
  ]);
});

test("teams: no fifth member when two join at once", async () => {
  // Needs committed data and two connections, so it stays the last test.
  const [one, two] = [server.getPgClient(), server.getPgClient()];
  await Promise.all([one.connect(), two.connect()]);
  try {
    await one.query("begin");
    const id = await team(await hunter(one), "RACE01", one);
    for (let i = 0; i < 2; i++) await insert("team_members", { team_id: id, person_id: await hunter(one) }, one);
    const [d, e] = [await hunter(one), await hunter(one)];
    await one.query("commit");

    await one.query("begin");
    await insert("team_members", { team_id: id, person_id: d }, one);
    const { rows: [{ pid }] } = await two.query("select pg_backend_pid() pid");
    const second = assert.rejects(insert("team_members", { team_id: id, person_id: e }, two), /team is full/);
    // The second join must be waiting for the first before the first is saved.
    const deadline = Date.now() + 10_000;
    while (!(await one.query("select cardinality(pg_blocking_pids($1)) > 0 blocked", [pid])).rows[0].blocked)
      assert.ok(Date.now() < deadline, "second join never waited");
    await one.query("commit");
    await second;
    assert.equal((await one.query("select 1 from team_members where team_id = $1", [id])).rowCount, 4);
  } finally {
    await Promise.all([one.end(), two.end()]);
  }
});

test("ids: given on the first registration, once, never again", async () => {
  const a = await person();
  const b = await person();
  const code = async (id: string) => (await db.query("select code from public.profiles where id = $1", [id])).rows[0].code as string | null;
  assert.equal(await code(a), null); // an account alone has no ID
  await register(a, "rps");
  const first = await code(a);
  assert.match(first!, /^JPEG-\d{3,}$/);
  await register(a, "jpeg");
  assert.equal(await code(a), first); // a second event keeps it
  await register(b, "rps");
  assert.equal(Number((await code(b))!.slice(5)), Number(first!.slice(5)) + 1); // no gap and no repeat
  await refused(() => db.query("update public.profiles set code = 'JPEG-999' where id = $1", [a]), /final/);
  await refused(() => db.query("update public.profiles set code = null where id = $1", [a]), /final/);
});

test("ids: the migration takes the number from people without a registration and restarts after the highest kept", async () => {
  const kept = await person();
  await register(kept, "rps");
  await db.query("alter table public.profiles disable trigger keep_code"); // to set the numbers an old account had
  await db.query("update public.profiles set code = 'JPEG-041' where id = $1", [kept]);
  const gone = await person();
  await db.query("update public.profiles set code = 'JPEG-042' where id = $1", [gone]);
  const sqlText = readFileSync("database/migrations/20270101000000_id_on_registration.sql", "utf8").replace(/^(begin|commit);$/gm, "");
  await db.query(sqlText);
  const code = async (id: string) => (await db.query("select code from public.profiles where id = $1", [id])).rows[0].code;
  assert.equal(await code(kept), "JPEG-041");
  assert.equal(await code(gone), null);
  const next = await person();
  await register(next, "rps");
  assert.equal(await code(next), "JPEG-042");
});
