// Runs the real actions against the local stand-in for Supabase. The tests share one database and run in order.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { renderSVG } from "uqr";
import * as admin from "../backend/actions/admin.ts";
import * as participant from "../backend/actions/participant.ts";
import * as visitor from "../backend/actions/public.ts";
import * as owner from "../backend/actions/super-admin.ts";
import { sendEmails } from "../backend/server/emails.ts";
import { io } from "../backend/server/io.ts";
import { hourlyJob } from "../backend/server/job.ts";
import type { Quote, Result, UploadLink } from "../backend/types.ts";
import { startSupabase } from "../local/supabase.ts";

let local: Awaited<ReturnType<typeof startSupabase>>;
let cookie: string | undefined;
let address = "10.0.0.1";
let work: Promise<unknown>[] = [];

before(async () => {
  local = await startSupabase();
  Object.assign(process.env, local.env);
  io.dynamic = async () => {};
  io.getCookie = async () => cookie;
  io.setCookie = async (v) => { cookie = v ?? undefined; };
  io.ip = async () => address;
  io.later = (w) => { work.push(w()); };
  await local.db.query("update settings set upi_id = 'sample@upi', payee_name = 'Sample Payee', site_open = true");
});
after(() => local?.stop());

const good_rows = (rows: { c: unknown[] }[]) => rows[0].c;
const settle = async () => { const w = work; work = []; await Promise.all(w); };
const sql = async (text: string, values: unknown[] = []) => (await local.db.query(text, values)).rows;
function good<T>(r: Result<T>): T {
  assert.ok(r.ok, JSON.stringify(r));
  return r.data;
}
function bad(r: Result<unknown>, code: string, field?: string) {
  assert.ok(!r.ok, `expected ${code}`);
  assert.equal(r.code, code, r.message);
  if (field) assert.equal(r.field, field);
}

const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(200)]);
const print = (b: Buffer) => createHash("sha256").update(b).digest("hex");
async function upload(link: UploadLink, bytes = jpeg(), type = "image/jpeg") {
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", new Blob([new Uint8Array(bytes)], { type }));
  return fetch(link.url, { method: "PUT", body });
}
let n = 0;
function form(eventIds: string[], fields = {}) {
  n++;
  return {
    name: `Person ${n}`, enrollment: `BTXX25O${String(n).padStart(4, "0")}`, email: `person${n}@example.com`, phone: "0000000000",
    branch: "Computer Science & Engineering", year: 1, eventIds, trap: "", ...fields,
  };
}
const pay = async (q: Quote, bytes = jpeg(), original = randomBytes(32).toString("hex")) => {
  assert.ok((await upload(q.upload, bytes)).ok);
  return { quoteId: q.quoteId, fingerprint: original };
};
/** Registers someone and sets their password. Leaves nobody logged in. */
async function join(eventIds: string[], fields = {}) {
  const f = form(eventIds, fields);
  good(await visitor.submitRegistration(await pay(good(await visitor.startRegistration(f)))));
  await settle();
  return { ...f, ...(await firstLogin(f.email)) };
}
async function firstLogin(email: string) {
  const mail = local.emails.findLast((e) => e.to === email);
  assert.ok(mail, `no email to ${email}`);
  const { next } = good(await visitor.setPassword({ token: mail.token, password: "correct horse" }));
  const session = cookie!;
  cookie = undefined;
  const [{ id }] = await sql("select id from profiles where email = $1", [email]);
  return { id: id as string, session, next, token: mail.token };
}
async function as<T>(who: { session: string }, action: () => Promise<T>) {
  cookie = who.session;
  try { return await action(); } finally { cookie = undefined; }
}
type Someone = Awaited<ReturnType<typeof join>>;
let boss: Someone, helper: Someone;

const CHOICES: [string[], number, number][] = [
  // events, price at first, price after the change
  [["treasure_hunt"], 69, 80],
  [["rps"], 49, 50],
  [["jpeg"], 49, 60],
  [["treasure_hunt", "rps"], 118, 130],
  [["treasure_hunt", "jpeg"], 118, 140],
  [["rps", "jpeg"], 98, 110],
  [["treasure_hunt", "rps", "jpeg"], 149, 170],
];
const madeQr = (amount: number) =>
  `data:image/svg+xml,${encodeURIComponent(renderSVG(`upi://pay?pa=sample@upi&pn=Sample%20Payee&am=${amount}.00&cu=INR`))}`;

test("prices and QR: right for all 7 choices, and a browser cannot send a price", async () => {
  for (const [events, price] of CHOICES) {
    const q = good(await visitor.startRegistration({ ...form(events), amount: 1, price: 1 } as never));
    assert.equal(q.amount, price, events.join());
    assert.equal(q.qrSrc, madeQr(price));
    assert.equal(Math.round((Date.parse(q.expiresAt) - Date.now()) / 60_000), 30);
  }
});

test("registration: everything saved together, one email, set password, log in, dashboard", async () => {
  const f = form(["treasure_hunt", "rps", "jpeg"], { email: " New.Person@Example.com ", enrollment: "btxx 25-o/99.99", phone: "+91 00000 00001" });
  const q = good(await visitor.startRegistration(f));
  const entry = await pay(q);
  assert.deepEqual(good(await visitor.submitRegistration(entry)), { email: "new.person@example.com" });
  await settle();
  const [p] = await sql("select * from profiles where email = 'new.person@example.com'");
  assert.deepEqual([p.enrollment, p.phone, p.role], ["BTXX25O9999", "0000000001", "user"]);
  const [payment] = await sql("select * from payments where person_id = $1", [p.id]);
  assert.deepEqual([payment.amount, payment.type, payment.discount, payment.late, payment.original_fingerprint], [149, "all", 18, false, entry.fingerprint]);
  assert.deepEqual((await sql("select event_id, price from registrations where person_id = $1 order by 1", [p.id])).map((r) => r.price), [49, 49, 69]);

  // The same submission again is not a second registration, and sends no second email.
  good(await visitor.submitRegistration(entry));
  await settle();
  assert.equal(local.emails.filter((e) => e.to === p.email).length, 1);
  assert.deepEqual((await sql("select status from emails where person_id = $1", [p.id])).map((e) => e.status), ["sent"]);

  bad(await visitor.setPassword({ token: local.emails.at(-1)!.token, password: "short" }), "invalid", "password"); // does not use up the link
  const me = await firstLogin(p.email);
  assert.equal(me.next, "/dashboard");
  bad(await visitor.setPassword({ token: me.token, password: "correct horse" }), "link_used");
  bad(await visitor.setPassword({ token: "made-up", password: "correct horse" }), "link_used");
  bad(await visitor.logIn({ email: p.email, password: "wrong" }), "wrong_login");
  bad(await visitor.logIn({ email: "nobody@example.com", password: "wrong" }), "wrong_login");
  assert.equal(good(await visitor.logIn({ email: "New.Person@example.com", password: "correct horse" })).next, "/dashboard");
  const d = good(await participant.getDashboard());
  assert.equal(d.events.length, 3);
  assert.deepEqual([d.person.enrollment, d.canJoinTeam, d.team, d.photoForm?.open], ["BTXX25O9999", true, null, false]);
  assert.ok((await fetch(good(await admin.viewScreenshot({ paymentId: d.payments[0].id })).url)).ok);
  good(await visitor.logOut());
  bad(await participant.getDashboard(), "not_logged_in");
});

test("registration: two clicks at the same moment make one registration", async () => {
  const entry = await pay(good(await visitor.startRegistration(form(["rps"], { email: "double@example.com" }))));
  const answers = await Promise.all([visitor.submitRegistration(entry), visitor.submitRegistration(entry)]);
  answers.forEach(good);
  await settle();
  assert.equal(local.emails.filter((e) => e.to === "double@example.com").length, 1);
  assert.equal((await sql("select 1 from payments p join profiles x on x.id = person_id where email = 'double@example.com'")).length, 1);
});

test("registration: refused before payment", async () => {
  const start = (events: string[], fields = {}) => visitor.startRegistration(form(events, fields));
  bad(await start(["rps"], { email: "new.person@example.com" }), "known_email", "email");
  bad(await start(["rps"], { enrollment: "BTXX2509999" }), "known_enrollment", "enrollment"); // zero for the letter O
  bad(await start([]), "invalid", "eventIds");
  bad(await start(["nothing"]), "invalid", "eventIds");
  bad(await start(["rps"], { trap: "x" }), "failed");
  bad(await start(["rps"], { phone: "123" }), "invalid", "phone");
  bad(await start(["rps"], { enrollment: "AB1" }), "invalid", "enrollment");
  bad(await start(["rps"], { email: "nobody" }), "invalid", "email");
  bad(await start(["rps"], { branch: "CSE" }), "invalid", "branch");
  bad(await start(["rps"], { year: 5 }), "invalid", "year");
  bad(await start(["rps"], { name: { x: 1 } }), "invalid", "name");
  for (const field of ["name", "enrollment", "email", "phone", "branch"]) bad(await start(["rps"], { [field]: "  " }), "invalid", field); // every field is compulsory
  bad(await start(["rps"], { year: 0 }), "invalid", "year");
  await sql("update events set open = false where id = 'rps'");
  bad(await start(["rps", "jpeg"]), "closed");
  await sql("update events set open = true where id = 'rps'");
  await sql("update quotes set submitted_at = now() where submitted_at is null");
  // there are no seat limits: any number of people may start, and the column is gone
  good(await start(["rps"], { email: "many.one@example.com" }));
  good(await start(["rps"]));
  good(await start(["rps"], { email: "many.one@example.com", enrollment: "OTHER0001" }));
  assert.deepEqual(await sql("select 1 from information_schema.columns where table_name = 'events' and column_name = 'seat_limit'"), []);
});

test("registration: one email is limited to 5 starts an hour, and a flood stops at 1000 open quotes", async () => {
  for (let i = 0; i < 5; i++) good(await visitor.startRegistration(form(["rps"], { email: "burst@example.com" })));
  bad(await visitor.startRegistration(form(["rps"], { email: "burst@example.com" })), "limited");
  await sql("insert into quotes (form, event_ids, amount, image_path, prices, type) select form, event_ids, amount, gen_random_uuid()::text, prices, type from quotes, generate_series(1, 1000) where submitted_at is null limit 1000");
  bad(await visitor.startRegistration(form(["rps"])), "limited");
  await sql("delete from quotes where submitted_at is null");
  good(await visitor.startRegistration(form(["rps"])));
});

test("registration: a login without a profile is reused only when it is new", async () => {
  await sql("insert into auth.users (email, password, created_at) values ('old.login@example.com', 'x', now() - interval '2 hours'), ('left.over@example.com', 'x', now())");
  for (const [email, ok] of [["old.login@example.com", false], ["left.over@example.com", true]] as const) {
    const q = good(await visitor.startRegistration(form(["rps"], { email })));
    const answer = await visitor.submitRegistration(await pay(q));
    if (ok) good(answer);
    else bad(answer, "known_email", "email");
  }
  assert.equal((await sql("select password from auth.users where email = 'old.login@example.com'"))[0].password, "x");
});

test("screenshots: a reused, wrong or missing image is refused and leaves nothing behind", async () => {
  const image = jpeg(), original = print(jpeg());
  good(await visitor.submitRegistration(await pay(good(await visitor.startRegistration(form(["rps"]))), image, original)));

  const f = form(["rps"]);
  const q = good(await visitor.startRegistration(f));
  const submit = (fingerprint = randomBytes(32).toString("hex")) => visitor.submitRegistration({ quoteId: q.quoteId, fingerprint });
  bad(await submit(), "bad_image"); // nothing uploaded
  await upload(q.upload, Buffer.from("<html>not an image</html>"));
  bad(await submit(), "bad_image"); // says it is a JPEG, but is not
  assert.ok((await upload(q.upload, image)).ok); // the refused file is gone, so the same place works again
  bad(await submit(), "same_screenshot"); // the same stored file
  await upload(q.upload);
  bad(await submit(original), "same_screenshot"); // the same original
  bad(await submit("sample"), "invalid");
  assert.equal((await sql("select 1 from auth.users where email = $1", [f.email])).length, 0);
  assert.equal((await sql("select 1 from profiles where email = $1", [f.email])).length, 0);
  await upload(q.upload);
  assert.equal((await upload(q.upload)).ok, false); // no overwriting
  assert.equal((await upload({ ...q.upload, url: q.upload.url.replace(/token=.*/, "token=x") })).ok, false);
  good(await submit());

  const big = good(await visitor.startRegistration(form(["rps"])));
  assert.equal((await upload(big.upload, Buffer.concat([jpeg(), Buffer.alloc(400 * 1024)]))).ok, false);
});

test("prices: held for 30 minutes and marked late; after that only at the same price", async () => {
  const [held, old, same, closed] = [form(["rps"]), form(["rps"]), form(["jpeg"]), form(["jpeg"])];
  const entries: { quoteId: string; fingerprint: string }[] = [];
  for (const f of [held, old, same, closed]) entries.push(await pay(good(await visitor.startRegistration(f))));
  const age = (i: number) => sql("update quotes set created_at = now() - interval '31 min', expires_at = now() - interval '1 min' where id = $1", [entries[i].quoteId]);
  await Promise.all([age(1), age(2), age(3)]);
  await sql("update events set price = 55 where id = 'rps'");
  good(await visitor.submitRegistration(entries[0]));
  bad(await visitor.submitRegistration(entries[1]), "quote_expired");
  good(await visitor.submitRegistration(entries[2]));
  await sql("update settings set site_open = false");
  bad(await visitor.submitRegistration(entries[3]), "quote_expired");
  await sql("update settings set site_open = true");
  await sql("update events set price = 49 where id = 'rps'");
  const late = async (f: { email: string }) => (await sql("select late, amount from payments p join profiles x on x.id = person_id where email = $1", [f.email]))[0];
  assert.deepEqual(await late(held), { late: true, amount: 49 });
  assert.deepEqual(await late(same), { late: false, amount: 49 });
});

test("emails: a failed one is retried by the hourly job; resend and forgot answer the same for every address", async () => {
  local.state.emailFails = true;
  const f = form(["rps"]);
  good(await visitor.submitRegistration(await pay(good(await visitor.startRegistration(f)))));
  await settle();
  const status = async () => (await sql("select status, attempts from emails e join profiles x on x.id = person_id where email = $1 order by e.created_at", [f.email]));
  assert.deepEqual(await status(), [{ status: "failed", attempts: 1 }]);
  local.state.emailFails = false;
  await hourlyJob();
  assert.deepEqual(await status(), [{ status: "sent", attempts: 2 }]);

  const old = local.emails.at(-1)!;
  // Again within 15 minutes: the same answer, and nothing is sent.
  good(await visitor.resendMyEmail({ email: f.email, trap: "" }));
  good(await visitor.forgotPassword({ email: f.email, trap: "" }));
  await settle();
  assert.equal(local.emails.filter((e) => e.to === f.email).length, 2); // only the forgot link: no login email came in the last 15 minutes
  await sql("update emails set created_at = now() - interval '20 minutes'");
  for (const send of [visitor.resendMyEmail, visitor.forgotPassword])
    assert.deepEqual(await send({ email: "nobody@example.com", trap: "" }), await send({ email: f.email, trap: "" }));
  await settle();
  assert.equal(local.emails.filter((e) => e.to === f.email).length, 4);
  bad(await visitor.setPassword({ token: old.token, password: "correct horse" }), "link_used"); // a new link cancels the old one
  for (let i = 0; i < 26; i++) good(await visitor.resendMyEmail({ email: f.email, trap: "" }));
  bad(await visitor.resendMyEmail({ email: f.email, trap: "" }), "limited");
  bad(await visitor.logIn({ email: f.email, password: "x" }), "wrong_login");
  for (let i = 0; i < 9; i++) await visitor.logIn({ email: f.email, password: "x" });
  bad(await visitor.logIn({ email: f.email, password: "x" }), "limited");
  await settle();
});

test("emails: the login email shows the person's ID and events; a failed save sends nothing", async () => {
  await sql("update events set day = '2027-01-30', start_time = '10:30' where id = 'rps'");
  const p = await join(["treasure_hunt", "rps"]);
  const [{ code }] = await sql("select code from profiles where id = $1", [p.id]);
  const data = local.emails.findLast((e) => e.to === p.email)!.data as { name: string; code: string; venue: string; events: { name: string; who: string; when: string }[] };
  assert.equal(data.code, code);
  assert.equal(data.name, p.name);
  assert.equal(data.venue, "To be announced");
  const by = Object.fromEntries(data.events.map((e) => [e.name, e]));
  assert.equal(by["Treasure Hunt"].who, "Team of 3 to 4");
  assert.equal(by["Treasure Hunt"].when, "To be announced");
  assert.equal(by["Rock Paper Scissor"].who, "Solo");
  assert.match(by["Rock Paper Scissor"].when, /30 January, 10:30/);
  good(await visitor.forgotPassword({ email: p.email, trap: "" }));
  await sql("update emails set created_at = now() - interval '20 minutes'");
  good(await visitor.forgotPassword({ email: p.email, trap: "" }));
  await settle();
  assert.equal(local.emails.findLast((e) => e.to === p.email)!.data!.events, null);
  // the data cannot be saved: nothing is sent, the email waits for the next try
  local.state.metadataFails = true;
  const f = form(["rps"]);
  const sent = local.emails.length;
  good(await visitor.submitRegistration(await pay(good(await visitor.startRegistration(f)))));
  await settle();
  assert.equal(local.emails.length, sent);
  assert.deepEqual((await sql("select status, attempts from emails e join profiles x on x.id = person_id where email = $1", [f.email])), [{ status: "failed", attempts: 1 }]);
  local.state.metadataFails = false;
  await hourlyJob();
  assert.equal(local.emails.length, sent + 1);
});

test("emails: the 451st in 24 hours waits, and goes out when there is room", async () => {
  const [{ id }] = await sql("select id from profiles limit 1");
  const [{ sent }] = await sql("select count(*)::int sent from emails where status = 'sent'");
  await sql("insert into emails (person_id, kind, status, sent_at) select $1, 'forgot_password', 'sent', now() - interval '23 hours' from generate_series(1, $2)", [id, 450 - 2 - sent]);
  const before = local.emails.length;
  const people = [form(["rps"]), form(["rps"]), form(["rps"])]; // the 449th, 450th and 451st
  for (const f of people) good(await visitor.submitRegistration(await pay(good(await visitor.startRegistration(f)))));
  await settle();
  assert.equal(local.emails.length - before, 2);
  await Promise.all([hourlyJob(), hourlyJob()]);
  assert.equal(local.emails.length - before, 2);
  assert.equal((await sql("select 1 from emails where status = 'waiting'")).length, 1);
  await sql("update emails set sent_at = now() - interval '25 hours' where status = 'sent'");
  await Promise.all([sendEmails(), sendEmails()]); // two jobs at once send it once
  assert.equal(local.emails.length - before, 3);
});

test("emails: login emails of new people come first, and 100 of the day are kept for them", async () => {
  const ids = (await sql("select id from profiles where role = 'user' order by id limit 40")).map((r) => r.id as string);
  await sql("update settings set daily_email_cap = 120 + (select count(*) from emails where (status = 'sent' and sent_at > now() - interval '24 hours') or (status = 'sending' and claimed_at > now() - interval '10 minutes'))");
  await sql("insert into emails (person_id, kind, created_at) select x, 'forgot_password', now() - interval '1 hour' from unnest($1::uuid[]) x, generate_series(1, 4)", [ids]);
  await sql("insert into emails (person_id, kind) select x, 'login' from unnest($1::uuid[]) x", [ids.slice(0, 5)]);
  const claimed = good_rows(await sql("select public.emails_claim('{\"limit\": 100}'::jsonb) c"));
  assert.equal(claimed.length, 20); // room 120 minus the 100 kept
  assert.equal((await sql("select count(*)::int n from emails where status = 'sending' and kind = 'login'"))[0].n, 5);
  await sql("delete from emails where status = 'sending' or status = 'waiting'");
  await sql("update settings set daily_email_cap = 450");
});

test("roles: the owner's page and actions do not exist for anyone else", async () => {
  boss = await join(["rps"], { name: "Owner Sample", email: "owner@example.com" });
  await sql("update profiles set role = 'super_admin' where id = $1", [boss.id]);
  assert.equal(good(await visitor.logIn({ email: boss.email, password: "correct horse" })).next, "/owner");
  cookie = undefined;
  good(await as(boss, () => owner.addAdmin({ name: "Admin Sample", email: "admin@example.com" })));
  await settle();
  helper = { ...form([]), ...(await firstLogin("admin@example.com")) };
  assert.equal(helper.next, "/admin");
  const person = await join(["rps"]);

  const calls = [...Object.values(owner)] as ((v: object) => Promise<Result<unknown>>)[];
  for (const who of [undefined, person.session, helper.session]) {
    cookie = who;
    for (const action of calls) bad(await action({}), "forbidden");
  }
  for (const [name, action] of Object.entries(admin) as [string, (v: object) => Promise<Result<unknown>>][]) {
    cookie = undefined;
    bad(await action({}), name === "sendTestEmail" ? "forbidden" : "not_logged_in"); // the test email is the owner's: to anyone else it does not exist
    cookie = person.session;
    bad(await action({}), name === "viewScreenshot" ? "not_found" : "forbidden");
  }
  cookie = undefined;
  // A participant sees only their own screenshot; admins see everyone's but the owner's.
  const paymentOf = async (id: string) => (await sql("select id from payments where person_id = $1", [id]))[0].id;
  const other = await join(["rps"]);
  bad(await as(person, async () => admin.viewScreenshot({ paymentId: await paymentOf(other.id) })), "not_found");
  good(await as(helper, async () => admin.viewScreenshot({ paymentId: await paymentOf(other.id) })));
  bad(await as(helper, async () => admin.viewScreenshot({ paymentId: await paymentOf(boss.id) })), "not_found");
});

test("admin: People lists only registered people; every admin reads the money total, nobody else does", async () => {
  const stranger = "only.test.mail@example.com";
  good(await as(boss, () => admin.sendTestEmail({ email: stranger })));
  await settle();
  const person = await join(["rps"]);
  const listed = async (search: string) => good(await as(helper, () => admin.listPeople({ search }))).total;
  assert.deepEqual([await listed(stranger), await listed(person.email), await listed("admin@example.com")], [0, 1, 0]);
  const all = good(await as(helper, () => admin.listPeople({}))).rows;
  assert.ok(all.length > 0 && all.every((r) => r.eventIds.length > 0));
  assert.ok(all.every((r) => typeof r.passwordSet === "boolean") && all.find((r) => r.email === person.email)?.passwordSet === true);
  const total = good(await as(helper, () => admin.getMoneyTotal()));
  assert.deepEqual(Object.keys(total), ["total"]);
  assert.equal(total.total, good(await as(boss, () => owner.getMoney())).total);
  bad(await as(person, () => admin.getMoneyTotal()), "forbidden");
  bad(await admin.getMoneyTotal(), "not_logged_in");
});

test("admin: no amounts, and no trace of the owner", async () => {
  await as(helper, async () => {
    const reads = [
      await admin.listPeople({}), await admin.exportPeople(), await admin.listTeams(), await admin.listWithoutTeam(),
      await admin.getAdminSettings(), await admin.listPhotos({}), await admin.listPeople({ search: "owner" }),
    ];
    reads.forEach(good as (r: Result<unknown>) => unknown);
    assert.doesNotMatch(JSON.stringify(reads), /"\w*(amount|price|fee|upi)\w*":|super|owner/i);
    assert.equal(good(await admin.listPeople({ search: "NEW.person" })).rows[0].enrollment, "BTXX25O9999");
    assert.equal(good(await admin.sendLoginEmail({ personIds: [boss.id] })).queued, 0);
    bad(await admin.updatePerson({ ...form([]), personId: boss.id }), "not_found");
    bad(await admin.changeRegistration({ personId: boss.id, eventIds: ["jpeg"] }), "not_found");
  });
});

test("admin: only the owner adds and removes admins, and nobody touches the owner", async () => {
  await as(boss, async () => {
    bad(await owner.addAdmin({ name: "X", email: boss.email }), "invalid", "email");
    bad(await owner.removeAdmin({ personId: boss.id }), "not_found");
    good(await owner.addAdmin({ name: "Second Admin", email: "second@example.com" }));
  });
  await settle();
  const passwordSet = async (email: string) => good(await as(boss, () => owner.getOwnerSettings())).admins.find((a) => a.email === email)?.passwordSet;
  assert.equal(await passwordSet("second@example.com"), false); // the invite email was sent, that alone does not count
  const second = await firstLogin("second@example.com");
  assert.equal(await passwordSet("second@example.com"), true);
  const change = (who: Someone) => as(who, () => admin.updatePerson({ name: "Second Admin", email: "stolen@example.com", enrollment: "", phone: "", branch: "", year: 0, personId: second.id }));
  bad(await change(helper), "forbidden");
  const person = await join(["rps"]);
  await as(boss, async () => {
    assert.equal(good(await owner.addAdmin({ name: "ignored", email: person.email })).emailed, false); // someone already registered: no email
    assert.deepEqual(good(await owner.getOwnerSettings()).admins.map((a) => a.email).sort(), ["admin@example.com", person.email, "second@example.com"].sort());
    const nameOf = async (email: string) => good(await owner.getOwnerSettings()).admins.find((a) => a.email === email)?.name;
    assert.notEqual(await nameOf(person.email), "ignored"); // a registered student's name stays
    const before = local.emails.filter((e) => e.to === "second@example.com").length;
    assert.equal(good(await owner.addAdmin({ name: "Second Renamed", email: "second@example.com" })).emailed, true); // same email again fixes the name and invites again
    await settle();
    assert.equal(local.emails.filter((e) => e.to === "second@example.com").length, before + 1);
    assert.equal(await nameOf("second@example.com"), "Second Renamed");
  });
  good(await as(person, () => admin.listTeams()));
  await as(boss, async () => {
    good(await owner.removeAdmin({ personId: person.id }));
    good(await owner.removeAdmin({ personId: second.id }));
  });
  bad(await as(person, () => admin.listTeams()), "forbidden"); // at once, and still a participant
  good(await as(person, () => participant.getDashboard()));
  bad(await as(second, () => participant.getDashboard()), "not_logged_in");
  bad(await visitor.logIn({ email: "second@example.com", password: "correct horse" }), "wrong_login");
});

test("owner test email: any address, same answer; admins and students cannot use it", async () => {
  const sent = () => local.emails.length;
  const stranger = "stranger@example.com";
  await as(boss, async () => {
    const before = sent();
    assert.equal(good(await admin.sendTestEmail({ email: " Stranger@Example.com " })), null);
    await settle();
    assert.deepEqual(local.emails.slice(before).map((e) => [e.to, e.link]), [[stranger, "(no link)"]]); // a login is made for them
  });
  assert.equal((await sql("select count(*)::int c from profiles where email = $1", [stranger]))[0].c, 1);
  await as(boss, async () => {
    const before = sent();
    assert.equal(good(await admin.sendTestEmail({ email: stranger })), null); // again within 15 minutes: nothing
    await settle();
    assert.equal(sent(), before);
    bad(await admin.sendTestEmail({ email: "not an address" }), "invalid", "email");
  });
  const [guest] = await sql("select id from profiles where email = $1", [stranger]);
  assert.equal((await sql("select count(*)::int c from registrations where person_id = $1", [guest.id]))[0].c, 0);
  assert.equal((await sql("select count(*)::int c from payments where person_id = $1", [guest.id]))[0].c, 0);

  // Days later the same person registers with the same email, and keeps the same login.
  await sql("update auth.users set created_at = now() - interval '5 days' where id = $1", [guest.id]);
  const q = good(await visitor.startRegistration(form(["rps"], { email: stranger })));
  good(await visitor.submitRegistration(await pay(q)));
  await settle();
  const [p] = await sql("select * from profiles where email = $1", [stranger]);
  assert.deepEqual([p.id, p.role, p.branch], [guest.id, "user", "Computer Science & Engineering"]);

  // A registered person gets the test mail, and so does the owner's own address.
  const person = await join(["rps"]);
  const before = sent();
  await as(boss, async () => {
    assert.equal(good(await admin.sendTestEmail({ email: person.email })), null);
    assert.equal(good(await admin.sendTestEmail({ email: boss.email })), null);
  });
  await settle();
  assert.deepEqual(local.emails.slice(before).map((e) => [e.to, e.link]), [[person.email, "(no link)"], [boss.email, "(no link)"]]); // the owner can test their own address too
  await as(person, async () => bad(await admin.sendTestEmail({ email: stranger }), "forbidden"));
  await as(helper, async () => bad(await admin.sendTestEmail({ email: stranger }), "forbidden"));
  assert.equal("sendLoginTo" in admin, false);

  // An old login without a profile (the owner's, waiting) is never taken over.
  await sql("insert into auth.users (email, password, created_at) values ('pending.owner@example.com', 'x', now() - interval '2 days')");
  await as(boss, async () => good(await admin.sendTestEmail({ email: "pending.owner@example.com" })));
  await settle();
  assert.equal((await sql("select count(*)::int c from profiles where email = 'pending.owner@example.com'"))[0].c, 0);
  assert.equal((await sql("select password from auth.users where email = 'pending.owner@example.com'"))[0].password, "x");

  // The limit is 30 an hour for each sender.
  await as(boss, async () => {
    for (let i = 0; i < 40; i++) {
      const r = await admin.sendTestEmail({ email: `bulk${i}@example.com` });
      if (!r.ok) { bad(r, "limited"); return; }
    }
    assert.fail("no limit");
  });
});

test("admin: correcting an email closes the old address and sends a new link", async () => {
  const person = await join(["rps"]);
  const unused = form(["rps"]);
  good(await visitor.submitRegistration(await pay(good(await visitor.startRegistration(unused)))));
  await settle();
  const oldLink = local.emails.at(-1)!;
  const [{ id }] = await sql("select id from profiles where email = $1", [unused.email]);
  await as(helper, async () => {
    good(await admin.updatePerson({ ...unused, personId: id, email: "right@example.com" }));
    bad(await admin.updatePerson({ ...unused, personId: id, email: person.email }), "known_email", "email");
    good(await admin.updatePerson({ ...person, personId: person.id, email: "corrected@example.com" }));
    bad(await admin.updatePerson({ ...person, personId: person.id, enrollment: "" }), "invalid", "enrollment");
    bad(await admin.updatePerson({ name: person.name, email: person.email, enrollment: "", phone: "", branch: "", year: 0, personId: person.id }), "invalid", "enrollment"); // details cannot be emptied
  });
  await settle();
  bad(await visitor.setPassword({ token: oldLink.token, password: "correct horse" }), "link_used");
  bad(await as(person, () => participant.getDashboard()), "not_logged_in");
  bad(await visitor.logIn({ email: person.email, password: "correct horse" }), "wrong_login");
  assert.equal((await firstLogin("corrected@example.com")).id, person.id);
  const [log] = await sql("select changed_by, old_value from change_log where target = $1 and what = 'profiles' order by id desc limit 1", [person.id]);
  assert.deepEqual(log, { changed_by: helper.id, old_value: { email: person.email } });
});

test("admin: changing events keeps payments, teams and photos right", async () => {
  const p = await join(["treasure_hunt", "rps"]);
  const change = (eventIds: string[]) => as(helper, () => admin.changeRegistration({ personId: p.id, eventIds }));
  const now = () => sql("select event_id, price from registrations where person_id = $1 order by event_id", [p.id]);
  good(await change(["treasure_hunt", "jpeg"])); // a swap keeps the price that was paid
  assert.deepEqual(await now(), [{ event_id: "jpeg", price: 49 }, { event_id: "treasure_hunt", price: 69 }]);
  good(await change(["treasure_hunt", "jpeg", "rps"])); // an extra event was not paid for
  assert.deepEqual((await now()).map((r) => r.price), [49, 0, 69]);
  bad(await change([]), "invalid", "eventIds");
  // the owner's total follows the events held now: a swap or a free extra changes nothing, taking one off drops it by its price
  const money = async () => good(await as(boss, () => owner.getMoney()));
  const before = await money();
  good(await change(["treasure_hunt", "rps"])); // jpeg (49) taken off; rps was a free extra
  const after = await money();
  assert.equal(after.total, before.total - 49);
  assert.equal(after.removedEvents, before.removedEvents + 49);
  assert.equal(after.perEvent.reduce((s, e) => s + e.amount, 0) - after.allThreeDiscount, after.total);
  good(await change(["treasure_hunt", "jpeg"])); // a swap of the free extra: nothing changes
  assert.equal((await money()).total, after.total);
  good(await as(p, () => participant.createTeam()));
  bad(await change(["jpeg"]), "in_team");
});

test("login: strangers from other addresses cannot lock someone out", async () => {
  const p = await join(["rps"]);
  for (let i = 0; i < 60; i++) {
    address = `10.9.0.${i}`;
    bad(await visitor.logIn({ email: p.email, password: "wrong" }), "wrong_login");
  }
  address = "10.0.0.1";
  good(await visitor.logIn({ email: p.email, password: "correct horse" }));
  cookie = undefined;
});

test("settings: saving shows on the landing page at once, empty stays empty", async () => {
  const s = good(await as(helper, () => admin.getAdminSettings()));
  const events = s.events.map((e) => ({ ...e, name: `${e.name}!`, day: "2027-01-30", startTime: "10:30", contact: e.id === "rps" ? { name: "Asha", phone: "98765 43210" } : { name: null, phone: null } }));
  await as(helper, async () => {
    good(await admin.saveSettings({ ...s, venue: "Hall", tagline: null, events, dailyEmailCap: 450 }));
    bad(await admin.saveSettings({ ...s, dailyEmailCap: 451 }), "invalid", "dailyEmailCap");
    bad(await admin.saveSettings({ ...s, dailyEmailCap: 0 }), "invalid", "dailyEmailCap");
    bad(await admin.saveSettings({ ...s, dailyEmailCap: -1 }), "invalid", "dailyEmailCap");
    good(await admin.saveFaq([{ question: "Q1", answer: "A1" }, { question: "Q2", answer: "A2" }]));
    const a = good(await admin.saveAnnouncement({ title: "Draft", body: "Text", published: false }));
    good(await admin.saveAnnouncement({ title: "Shown", body: "Text", published: true }));
    assert.equal(good(await visitor.getLanding()).announcements.length, 1);
    good(await admin.saveAnnouncement({ ...a, published: true }));
    good(await admin.deleteAnnouncement({ id: a.id }));
  });
  const l = good(await visitor.getLanding());
  assert.deepEqual([l.venue, l.tagline, l.faq.map((f) => f.question), l.announcements.map((a) => a.title)], ["Hall", null, ["Q1", "Q2"], ["Shown"]]);
  const rps = l.events.find((e) => e.id === "rps")!;
  assert.deepEqual([rps.name, rps.day, rps.startTime, rps.price], ["Rock Paper Scissor!", "2027-01-30", "10:30", 49]);
  assert.deepEqual(rps.contact, { name: "Asha", phone: "98765 43210" }); // public by design, shown under the event
  assert.deepEqual(l.events.filter((e) => e.id !== "rps").map((e) => e.contact), [{ name: null, phone: null }, { name: null, phone: null }]); // empty = nothing
  assert.deepEqual(good(await as(helper, () => admin.getAdminSettings())).events.find((e) => e.id === "rps")!.contact, { name: "Asha", phone: "98765 43210" });
  // an older site version sends no contact: what is saved stays
  await sql("select public.settings_save((select jsonb_build_object('events', jsonb_agg(jsonb_build_object('id', id, 'name', name))) from events) || '{\"dailyEmailCap\": 450}')");
  assert.equal(good(await visitor.getLanding()).events.find((e) => e.id === "rps")!.contact.name, "Asha");
  assert.doesNotMatch(JSON.stringify(l), /sample@upi|clubFee|dailyEmailCap/);
});

test("teams: wrong code, second team and fifth member are refused", async () => {
  const people = [];
  for (let i = 0; i < 6; i++) people.push(await join(["treasure_hunt"]));
  const [a, b, c, d, e, f] = people;
  const t = good(await as(a, () => participant.createTeam()));
  assert.equal(t.incomplete, true);
  const enter = (p: Someone, code = t.joinCode) => as(p, () => participant.joinTeam({ code }));
  bad(await enter(b, "NOSUCH"), "wrong_code", "code");
  good(await enter(b, t.joinCode.toLowerCase()));
  bad(await enter(b), "already_in_team");
  assert.equal(good(await enter(c)).incomplete, false);
  // Two people race for the last place. Sessions are separate, so read each one before the other starts.
  cookie = d.session;
  const one = participant.joinTeam({ code: t.joinCode });
  await new Promise((r) => setImmediate(r));
  cookie = e.session;
  const two = participant.joinTeam({ code: t.joinCode });
  const race = await Promise.all([one, two]);
  cookie = undefined;
  assert.deepEqual(race.map((r) => (r.ok ? "in" : r.code)).sort(), ["in", "team_full"]);
  bad(await enter(f), "team_full");
  assert.equal((await sql("select 1 from team_members where team_id = $1", [t.id])).length, 4);
  const solo = await join(["rps"]);
  bad(await enter(solo), "forbidden");
});

test("team maker: preview changes nothing, confirm does what it showed, old previews are refused", async () => {
  await as(boss, async () => {
    const before = good(await admin.listTeams());
    const plan = good(await owner.previewTeams());
    assert.deepEqual(good(await admin.listTeams()), before);
    bad(await owner.confirmTeams({ previewId: "old" }), "preview_outdated");

    const late = await join(["treasure_hunt"]);
    cookie = boss.session;
    bad(await owner.confirmTeams({ previewId: plan.previewId }), "preview_outdated");

    const fresh = good(await owner.previewTeams());
    good(await owner.confirmTeams({ previewId: fresh.previewId }));
    const teams = good(await admin.listTeams());
    assert.equal(teams.length, before.length + fresh.made.length);
    assert.deepEqual(good(await admin.listWithoutTeam()).map((p) => p.name).sort(), [...fresh.left].sort());
    for (const f of fresh.filled)
      assert.deepEqual(teams.find((t) => t.id === f.teamId)!.members.map((m) => m.name).sort(), [...f.members, ...f.added].sort());

    // Moving: the lead passes on, and an empty team disappears.
    const big = teams.find((t) => t.members.length >= 3)!;
    const leader = big.members.find((m) => m.leader)!;
    good(await owner.movePerson({ personId: leader.id, teamId: null }));
    const after = good(await admin.listTeams()).find((t) => t.id === big.id)!;
    assert.equal(after.members.length, big.members.length - 1);
    assert.equal(after.members.filter((m) => m.leader).length, 1);
    good(await owner.movePerson({ personId: leader.id, teamId: big.id }));
    const full = good(await admin.listTeams()).find((t) => t.members.length === 4);
    const outside = good(await admin.listTeams()).find((t) => t.id !== full?.id)!;
    if (full) bad(await owner.movePerson({ personId: outside.members[0].id, teamId: full.id }), "team_full");
    assert.ok(late.id);
  });
});

test("owner: a new price gives the right price and QR for all 7 choices; an old uploaded image never replaces the made QR", async () => {
  // An image saved before uploads were removed: the code made from the UPI ID and the amount still wins.
  await sql("insert into qr_images (amount, image_path, upi_id, uploaded_by) select 118, $1, upi_id, $2 from settings", [crypto.randomUUID(), boss.id]);
  assert.equal(good(await visitor.startRegistration(form(["treasure_hunt", "jpeg"]))).qrSrc, madeQr(118));

  good(await as(boss, () => owner.savePrices({ events: [{ id: "treasure_hunt", price: 80 }, { id: "rps", price: 50 }, { id: "jpeg", price: 60 }], allThreePrice: 170, clubFee: 40 })));
  for (const [events, , price] of CHOICES) {
    const q = good(await visitor.startRegistration(form(events)));
    assert.deepEqual([q.amount, q.qrSrc], [price, madeQr(price)], events.join());
  }
  await as(boss, async () => {
    good(await owner.saveUpi({ upiId: "other@upi", payeeName: "" }));
    bad(await owner.saveUpi({ upiId: "nothing", payeeName: "" }), "invalid", "upiId");
    bad(await owner.savePrices({ events: [], allThreePrice: 1.5, clubFee: 40 }), "invalid", "allThreePrice");
  });
  assert.match(good(await visitor.startRegistration(form(["treasure_hunt", "rps", "jpeg"]))).qrSrc, /^data:/);
  await sql("delete from qr_images");
});

test("adding events later costs the full price each, and never twice", async () => {
  const p = await join(["treasure_hunt", "rps"]);
  const q = good(await as(p, () => participant.startUpgrade({ eventIds: ["jpeg"] })));
  assert.equal(q.amount, 60); // not 170 - 130
  const entry = await pay(q);
  const other = await join(["rps"]);
  bad(await as(other, () => participant.submitUpgrade(entry)), "quote_expired"); // someone else's
  bad(await visitor.submitRegistration(entry), "quote_expired");
  good(await as(p, () => participant.submitUpgrade(entry)));
  bad(await as(p, () => participant.startUpgrade({ eventIds: ["jpeg"] })), "invalid", "eventIds");
  assert.equal(good(await as(p, () => participant.getDashboard())).payments.length, 2);
});

test("owner: opening needs a UPI ID; one event can close alone", async () => {
  await as(boss, async () => {
    good(await owner.setOpen({ open: false }));
    await sql("update settings set upi_id = null");
    bad(await owner.setOpen({ open: true }), "invalid");
    good(await owner.saveUpi({ upiId: "sample@upi", payeeName: "Sample Payee" }));
    good(await owner.setOpen({ open: true }));
    good(await owner.setOpen({ eventId: "rps", open: false }));
  });
  bad(await visitor.startRegistration(form(["rps"])), "closed");
  good(await visitor.startRegistration(form(["jpeg"])));
  good(await as(boss, () => owner.setOpen({ eventId: "rps", open: true })));
});

test("owner: club members pay the fee without a screenshot, and the money adds up", async () => {
  const f = form(["jpeg"]);
  good(await as(boss, () => owner.addClubMember(f)));
  bad(await as(boss, () => owner.addClubMember({ ...form([]), email: f.email })), "known_email", "email");
  await settle();
  assert.ok(local.emails.some((e) => e.to === f.email));
  await join(["treasure_hunt", "rps", "jpeg"]);
  const m = good(await as(boss, () => owner.getMoney()));
  const [{ paid }] = await sql("select sum(amount)::int paid from payments");
  assert.equal(m.total, paid - m.removedEvents); // earlier tests may have taken events off; those are apart from the total
  assert.equal(m.perEvent.reduce((s, e) => s + e.amount, 0) - m.allThreeDiscount, m.total);
  assert.equal(m.allThreeDiscount, 18 + 20);
  assert.equal(m.allThreePeople, 2);
  assert.equal(m.signUpsPerDay.reduce((s, d) => s + d.people, 0), m.allThreePeople + m.otherPeople);
});

test("photo form: JPEG people only, replaceable, and late is late even when the upload began before", async () => {
  const p = await join(["jpeg"]);
  const other = await join(["rps"]);
  bad(await as(p, () => participant.startPhotoUpload()), "closed");
  const india = (minutes: number) => new Date(Date.now() + (330 + minutes) * 60_000).toISOString().slice(0, 16);
  bad(await as(helper, () => admin.setPhotoForm({ open: true, deadline: null })), "invalid", "deadline");
  good(await as(helper, () => admin.setPhotoForm({ open: true, deadline: india(10) })));
  bad(await as(other, () => participant.startPhotoUpload()), "forbidden");
  const send = async (bytes: Buffer<ArrayBuffer>) => {
    await upload(good(await as(p, () => participant.startPhotoUpload())), bytes);
    return as(p, () => participant.submitPhoto());
  };
  bad(await send(Buffer.from("text")), "bad_image");
  good(await send(jpeg()));
  const second = jpeg();
  good(await send(second));
  const [link] = good(await as(helper, () => admin.getPhotoLinks({ personIds: [p.id] })));
  assert.deepEqual(Buffer.from(await (await fetch(link.url)).arrayBuffer()), second);
  assert.equal(good(await as(helper, () => admin.listPhotos({}))).total, 1);
  bad(await as(helper, () => admin.changeRegistration({ personId: p.id, eventIds: ["rps"] })), "has_photo");

  const started = good(await as(p, () => participant.startPhotoUpload()));
  good(await as(helper, () => admin.setPhotoForm({ open: true, deadline: india(-2) })));
  await upload(started);
  bad(await as(p, () => participant.submitPhoto()), "closed");
});

test("hourly job: removes only uploads that nobody submitted within 24 hours", async () => {
  const q = good(await visitor.startRegistration(form(["rps"])));
  await upload(q.upload);
  const files = async () => (await sql("select path from storage.objects")).map((r) => r.path as string);
  const kept = (await sql("select image_path p from payments where image_path is not null union select image_path from photos union select image_path from qr_images")).map((r) => r.p);
  await hourlyJob();
  const [{ image_path }] = await sql("select image_path from quotes where id = $1", [q.quoteId]);
  assert.ok((await files()).includes(image_path));
  await sql("update uploads set created_at = now() - interval '25 hours'");
  await hourlyJob();
  assert.deepEqual((await files()).sort(), kept.sort());
  assert.equal((await sql("select 1 from uploads")).length, 0);
});

test("backup: all tables, then only new images, no passwords; exports are logged", async () => {
  await as(boss, async () => {
    const first = good(await owner.exportBackup({}));
    const tables = JSON.parse(first.content);
    assert.equal(tables.payments.length, (await sql("select 1 from payments")).length);
    assert.ok(Object.keys(tables).length === 15 && !("sessions" in tables));
    assert.equal(first.images.length, (await sql("select 1 from storage.objects")).length);
    assert.ok((await fetch(first.images[0].url)).ok);
    assert.equal(good(await owner.exportBackup()).images.length, 0);
    assert.equal(good(await owner.exportBackup({ allImages: true })).images.length, first.images.length);
  });
  const log = await sql("select target, count(*)::int n from change_log where what = 'export' group by 1 order by 1");
  assert.deepEqual(log, [{ target: "backup", n: 3 }, { target: "people", n: 1 }]);
});

test("short IDs: JPEG-001 for people and TEAM-01 for teams, given once and never changed", async () => {
  const a = await join(["treasure_hunt"]);
  const b = await join(["treasure_hunt"]);
  const code = async (id: string) => (await sql("select code from profiles where id = $1", [id]))[0].code as string;
  const [ca, cb] = [await code(a.id), await code(b.id)];
  assert.match(ca, /^JPEG-\d{3,}$/);
  assert.equal(Number(cb.slice(5)), Number(ca.slice(5)) + 1);
  const dash = good(await as(a, () => participant.getDashboard()));
  assert.equal(dash.person.code, ca);
  good(await as(a, () => participant.createTeam()));
  const team = good(await as(a, () => participant.getDashboard())).team!;
  assert.match(team.code, /^TEAM-\d{2,}$/);
  assert.equal(team.members[0].code, ca);
  assert.notEqual(team.code, team.joinCode);
  const listed = good(await as(helper, () => admin.listTeams())).find((t) => t.id === team.id)!;
  assert.equal(listed.code, team.code);
  const found = good(await as(helper, () => admin.listPeople({ search: ca.toLowerCase() })));
  assert.deepEqual(found.rows.map((p) => p.code), [ca]);
  assert.ok(good(await as(helper, () => admin.exportPeople())).content.startsWith(`\uFEFF"ID","Name",`));
  await assert.rejects(sql("update profiles set code = 'JPEG-999' where id = $1", [a.id]), /final/);
  await assert.rejects(sql("update teams set code = 'TEAM-99' where id = $1", [team.id]), /final/);
  await assert.rejects(sql("update profiles set code = $1 where id = $2", [ca, b.id]), /final|unique/);
  // a number is not given again after the person is gone
  const next = await join(["rps"]);
  assert.ok(Number((await code(next.id)).slice(5)) > Number(cb.slice(5)));
});

test("export: a formula in a name is only text in Excel", async () => {
  await join(["rps"], { name: '=HYPERLINK("http://x")' });
  const { content } = good(await as(helper, () => admin.exportPeople()));
  assert.ok(content.includes(`"'=HYPERLINK(""http://x"")"`));
});

test("extras: preview, countdown, schedule, WhatsApp links, results, certificates, gallery", async () => {
  const s = good(await as(helper, () => admin.getAdminSettings()));
  const link = "https://chat.whatsapp.com/SampleGroup";
  const events = (whatsappLink: string) => s.events.map((e) => ({ ...e, whatsappLink: e.id === "rps" ? whatsappLink : null, schedule: e.id === "rps" ? "10:00 start" : "", prizes: e.id === "rps" ? "A trophy" : "" }));
  const save = (more: object, whatsappLink = link) => as(helper, () => admin.saveSettings({ ...s, events: events(whatsappLink), ...more }));
  bad(await save({}, "https://example.com/x"), "invalid", "rps.whatsappLink");
  bad(await save({ previewImage: "http://example.com/a.png" }), "invalid", "previewImage");
  bad(await save({ eventDate: "soon" }), "invalid", "eventDate");
  good(await save({ eventDate: "2027-01-30", schedule: "Day plan", prizes: "Overall prizes", previewTitle: "JPEG", previewDescription: "Come", previewImage: "https://example.com/a.png" }));
  const landing = good(await visitor.getLanding());
  assert.deepEqual([landing.eventDate, landing.schedule, landing.prizes, landing.previewTitle, landing.previewImage], ["2027-01-30", "Day plan", "Overall prizes", "JPEG", "https://example.com/a.png"]);
  assert.deepEqual(landing.events.map((e) => [e.id, e.schedule, e.prizes]).filter((e) => e[0] === "rps"), [["rps", "10:00 start", "A trophy"]]);
  assert.ok(!JSON.stringify(landing).includes(link));
  good(await save({ eventDate: "", schedule: "", previewImage: "" }));
  assert.deepEqual([good(await visitor.getLanding()).eventDate, good(await visitor.getLanding()).previewImage], [null, null]);

  // The WhatsApp link: only for people registered for that event.
  const [a, b] = [await join(["rps", "treasure_hunt"]), await join(["jpeg"])];
  const d = (who: Someone) => as(who, async () => good(await participant.getDashboard()));
  assert.deepEqual((await d(a)).events.map((e) => [e.id, e.whatsappLink]).sort(), [["rps", link], ["treasure_hunt", null]]);
  assert.ok(!JSON.stringify(await d(b)).includes(link));
  assert.ok(!JSON.stringify(good(await as(a, () => participant.getDashboard())).canAdd).includes(link));
  assert.equal(good(await as(helper, () => admin.getAdminSettings())).events.find((e) => e.id === "rps")!.whatsappLink, link);

  // Results: a person or a team, public once published.
  const team = good(await as(a, () => participant.createTeam()));
  const res = (winners: object[], published: boolean, eventId = "rps") => as(helper, () => admin.saveResults({ eventId, winners: winners as never, published }));
  bad(await res([{ place: 1, personId: b.id }], true), "not_found"); // not registered for rps
  bad(await res([{ place: 1, personId: boss.id }], true), "not_found");
  bad(await res([{ place: 1, personId: a.id, teamId: team.id }], true), "invalid", "winners");
  bad(await res([{ place: 1, teamId: team.id }], true), "not_found"); // a team of another event
  bad(await res([{ place: 1, personId: a.id }, { place: 2, personId: a.id }], true), "invalid", "winners");
  good(await res([{ place: 1, personId: a.id }], false));
  assert.deepEqual(good(await visitor.getLanding()).results, []);
  assert.equal((await d(a)).events.find((e) => e.id === "rps")!.place, null);
  good(await res([{ place: 1, teamId: team.id }], true, "treasure_hunt"));
  good(await res([{ place: 1, personId: a.id }], true));
  assert.deepEqual(good(await visitor.getLanding()).results.map((r) => [r.eventId, r.winners]).sort(), [["rps", [{ place: 1, names: [a.name] }]], ["treasure_hunt", [{ place: 1, names: [a.name] }]]]);
  assert.equal(good(await as(helper, () => admin.getResults())).find((r) => r.eventId === "rps")!.winners[0].personId, a.id);
  good(await res([], false));
  assert.deepEqual(good(await visitor.getLanding()).results.map((r) => r.eventId), ["treasure_hunt"]);
  good(await res([{ place: 3, personId: a.id }], true));

  // Certificates: off until an admin switches them on; the place comes from the published results.
  assert.equal((await d(a)).certificates, false);
  bad(await as(a, () => admin.setCertificates({ on: true })), "forbidden");
  good(await as(helper, () => admin.setCertificates({ on: true })));
  const after = await d(a);
  assert.deepEqual([after.certificates, after.events.find((e) => e.id === "rps")!.place, after.events.find((e) => e.id === "treasure_hunt")!.place], [true, 3, 1]);
  assert.equal((await d(b)).events[0].place, null);

  // Gallery: only photos an admin chose, public once published, at most 30.
  await sql("update settings set photo_form_open = true, photo_deadline = now() + interval '1 day'");
  const bytes = jpeg();
  await upload(good(await as(b, () => participant.startPhotoUpload())), bytes);
  good(await as(b, () => participant.submitPhoto()));
  assert.deepEqual(good(await visitor.getGallery()), []);
  bad(await as(helper, () => admin.setGallery({ personIds: [a.id], published: true })), "not_found"); // no photo
  bad(await as(helper, () => admin.setGallery({ personIds: [b.id], published: true })), "not_found"); // no small copy yet
  const copy = async (bytes: Buffer<ArrayBuffer>) => {
    const start = good(await as(helper, () => admin.startGalleryCopy({ personId: b.id })));
    await upload(start.upload, bytes);
    return [start.path, await as(helper, () => admin.submitGalleryCopy({ personId: b.id, path: start.path }))] as const;
  };
  bad((await copy(Buffer.concat([jpeg(), Buffer.alloc(101 * 1024)])))[1], "bad_image"); // over 100 KB
  bad(await as(a, () => admin.startGalleryCopy({ personId: b.id })), "forbidden");
  const small = jpeg();
  good((await copy(small))[1]);
  assert.equal(good(await as(helper, () => admin.listPhotos({}))).rows.find((r) => r.personId === b.id)!.hasCopy, true);
  bad(await as(helper, () => admin.setGallery({ personIds: Array.from({ length: 31 }, () => crypto.randomUUID()), published: true })), "invalid", "personIds");
  good(await as(helper, () => admin.setGallery({ personIds: [b.id], published: false })));
  assert.deepEqual([good(await visitor.getLanding()).galleryOn, good(await visitor.getGallery())], [false, []]);
  good(await as(helper, () => admin.setGallery({ personIds: [b.id], published: true })));
  assert.equal(good(await visitor.getLanding()).galleryOn, true);
  const [shown] = good(await visitor.getGallery());
  assert.equal(shown.name, b.name);
  assert.deepEqual(Buffer.from(await (await fetch(shown.url)).arrayBuffer()), small); // never the full photo
  assert.equal(good(await as(helper, () => admin.listPhotos({}))).rows.find((r) => r.personId === b.id)!.show, true);
  // A replaced photo leaves the gallery, and its small copy goes with it.
  await upload(good(await as(b, () => participant.startPhotoUpload())), jpeg());
  good(await as(b, () => participant.submitPhoto()));
  assert.deepEqual([good(await visitor.getLanding()).galleryOn, good(await visitor.getGallery())], [false, []]);
  assert.deepEqual((await sql("select show, small_path from photos where person_id = $1", [b.id]))[0], { show: false, small_path: null });
  good((await copy(small))[1]);
  good(await as(helper, () => admin.setGallery({ personIds: [b.id], published: true })));
  good(await as(helper, () => admin.setGallery({ personIds: [], published: true })));
  assert.deepEqual([good(await visitor.getLanding()).galleryOn, good(await visitor.getGallery())], [false, []]);
  await sql("update settings set photo_form_open = false, photo_deadline = null");
});

test("owner files: make-owner makes the one owner; reset clears test people and queues their images", async () => {
  const file = (name: string) => readFileSync(new URL(`../database/${name}`, import.meta.url), "utf8");
  const client = await local.db.connect();
  try {
    await client.query("insert into auth.users (email, password) values ('real.owner@example.com', 'x')");
    await client.query("begin");
    await client.query("update profiles set role = 'user' where role = 'super_admin'");
    await client.query(file("make-owner.sql").replace("CHANGE-ME@example.com", "real.owner@example.com"));
    assert.equal((await client.query("select role from profiles where email = 'real.owner@example.com'")).rows[0].role, "super_admin");
    await client.query("rollback");
    await client.query("insert into auth.users (email, password) values ('second@example.com', 'x')");
    await assert.rejects(client.query(file("make-owner.sql").replace("CHANGE-ME@example.com", "second@example.com")), /only_one_super_admin|duplicate/);

    const kept = (await sql("select count(*)::int n from profiles where role <> 'user'"))[0].n;
    const files = (await sql("select image_path from payments where image_path is not null union select image_path from photos")).map((r) => r.image_path);
    assert.ok(files.length > 0);
    await client.query(file("reset.sql"));
    assert.deepEqual((await sql("select count(*)::int n from profiles"))[0].n, kept);
    assert.deepEqual((await sql("select (select count(*) from payments p join profiles x on x.id = p.person_id where x.role = 'user') + (select count(*) from teams) + (select count(*) from change_log) n"))[0].n, "0");
    const queued = (await sql("select path from uploads")).map((r) => r.path);
    for (const f of files) assert.ok(queued.includes(f));
    await hourlyJob();
    assert.equal((await sql("select 1 from storage.objects where path = any ($1)", [files])).length, 0);
  } finally {
    client.release();
  }
});

test("IDs: only a person with an event gets one, whoever registers them", async () => {
  const code = async (id: string) => (await sql("select code from profiles where id = $1", [id]))[0].code as string | null;
  // the owner was registered, the admin was only added: no ID yet, and nothing shows null
  const [{ id: adminId }] = await sql("select id from profiles where email = 'admin@example.com'");
  assert.equal(await code(adminId), null);
  const me = good(await as(helper, () => participant.getDashboard()));
  assert.equal(me.person.code, null);
  // an admin who never registered for an event is not in the People list
  assert.deepEqual(good(await as(boss, () => admin.listPeople({ search: "admin@example.com" }))).rows, []);
  assert.ok(!good(await as(helper, () => admin.exportPeople())).content.includes("null"));
  const mail = local.emails.findLast((e) => e.to === "admin@example.com");
  assert.ok(!mail || (mail.data as { code?: string | null }).code == null);
  // public form; an admin adding an event later does not change it
  const viaForm = await join(["rps"]);
  const first = await code(viaForm.id);
  assert.match(first!, /^JPEG-\d{3,}$/);
  good(await as(boss, () => admin.changeRegistration({ personId: viaForm.id, eventIds: ["rps", "jpeg"] })));
  assert.equal(await code(viaForm.id), first);
  // owner club entry
  const f = form(["jpeg"]);
  good(await as(boss, () => owner.addClubMember(f)));
  assert.match((await sql("select code from profiles where email = $1", [f.email]))[0].code, /^JPEG-\d{3,}$/);
  await settle();
});

test("thank-you email: adding events later sends it once, with no password link; the Test button sends a sample of it", async () => {
  const p = await join(["rps"]);
  const mails = () => local.emails.filter((e) => e.to === p.email);
  const before = mails().length;
  const entry = await pay(good(await as(p, () => participant.startUpgrade({ eventIds: ["jpeg"] }))));
  good(await as(p, () => participant.submitUpgrade(entry)));
  good(await as(p, () => participant.submitUpgrade(entry))); // a double click
  await settle();
  assert.equal(mails().length, before + 1);
  const thanks = mails().at(-1)!;
  assert.equal(thanks.token, ""); // no link to a password page
  const data = thanks.data as { mail: string; code: string; events: { name: string }[] };
  const [{ code }] = await sql("select code from profiles where id = $1", [p.id]);
  assert.deepEqual([data.mail, data.code, data.events.length], ["thanks", code, 2]);
  const [{ paid }] = await sql("select sum(amount)::int paid from payments where person_id = $1", [p.id]);
  assert.deepEqual([(thanks.data as Record<string, string>).branch, (thanks.data as Record<string, string>).year, (thanks.data as Record<string, string>).enrollment, (thanks.data as Record<string, string>).paid],
    ["Computer Science & Engineering", "1st year", p.enrollment, `₹${paid}`]);
  assert.deepEqual(await sql("select kind, status from emails where person_id = $1 and kind = 'thanks'", [p.id]), [{ kind: "thanks", status: "sent" }]);
  // a failed one waits for the hourly job, and lists all the events by then
  const hold = mails().length;
  local.state.emailFails = true;
  const second = await pay(good(await as(p, () => participant.startUpgrade({ eventIds: ["treasure_hunt"] }))));
  good(await as(p, () => participant.submitUpgrade(second)));
  await settle();
  local.state.emailFails = false;
  assert.equal(mails().length, hold);
  assert.deepEqual(await sql("select status from emails where person_id = $1 and kind = 'thanks' and status <> 'sent'", [p.id]), [{ status: "failed" }]);
  await hourlyJob();
  assert.equal(mails().length, hold + 1);
  assert.equal((mails().at(-1)!.data as { events: unknown[] }).events.length, 3);
  // a site version that does not know the email never hands it out
  await sql("update emails set status = 'waiting', sent_at = null where person_id = $1 and kind = 'thanks' and id = (select id from emails where person_id = $1 and kind = 'thanks' order by created_at desc limit 1)", [p.id]);
  const claimWith = async (thanks: boolean) => (await sql("select public.emails_claim($1::jsonb) c", [JSON.stringify({ limit: 10, thanks })]))[0].c as unknown[];
  assert.equal((await claimWith(false)).length, 0);
  assert.equal((await claimWith(true)).length, 1);
  // forgot password is its own email
  good(await visitor.forgotPassword({ email: p.email, trap: "" }));
  await sql("update emails set created_at = now() - interval '20 minutes'");
  await settle();
  // Test button: the thank-you design with sample details, for any address, registering nobody
  good(await as(boss, () => admin.sendTestEmail({ email: "stranger@example.com" })));
  await settle();
  const sample = local.emails.findLast((e) => e.to === "stranger@example.com")!;
  assert.equal(sample.token, "");
  assert.deepEqual([(sample.data as { mail: string; code: string }).mail, (sample.data as { code: string }).code], ["thanks", "JPEG-001"]);
  assert.deepEqual(["branch", "year", "enrollment", "paid"].map((k) => typeof (sample.data as Record<string, unknown>)[k]), ["string", "string", "string", "string"]);
  assert.deepEqual(await sql("select code, (select count(*)::int from registrations r where r.person_id = x.id) n from profiles x where email = 'stranger@example.com'"), [{ code: null, n: 0 }]);
});

test("every way of sending mail picks its own email: invite, welcome, thank-you, reset", async () => {
  const kindOf = (to: string) => (local.emails.findLast((e) => e.to === to)!.data as { mail: string }).mail;
  // first registration: welcome, with the password link
  const p = await join(["rps"]);
  await settle();
  assert.equal(kindOf(p.email), "welcome");
  // the admin's Send login email on a person: the fitting welcome
  good(await as(helper, () => admin.sendLoginEmail({ personIds: [p.id] })));
  await settle();
  assert.equal(kindOf(p.email), "welcome");
  // the person's own resend and Forgot password
  await sql("update emails set created_at = now() - interval '20 minutes'");
  good(await visitor.resendMyEmail({ email: p.email, trap: "" }));
  await settle();
  assert.equal(kindOf(p.email), "welcome");
  await sql("update emails set created_at = now() - interval '20 minutes'");
  good(await visitor.forgotPassword({ email: p.email, trap: "" }));
  await settle();
  assert.equal(kindOf(p.email), "reset");
  // events added later: thank-you only
  const entry = await pay(good(await as(p, () => participant.startUpgrade({ eventIds: ["jpeg"] }))));
  good(await as(p, () => participant.submitUpgrade(entry)));
  await settle();
  assert.equal(kindOf(p.email), "thanks");
  // nothing on the way sends the old plain test email: the Test button is the thank-you sample
  good(await as(boss, () => admin.sendTestEmail({ email: "nobody.yet@example.com" })));
  await settle();
  assert.equal(kindOf("nobody.yet@example.com"), "thanks");
});

test("the admin top bar's owner link is decided on the server: only the owner gets ok", async () => {
  good(await as(boss, () => owner.isOwner()));
  bad(await as(helper, () => owner.isOwner()), "forbidden");
  bad(await owner.isOwner(), "forbidden");
});
