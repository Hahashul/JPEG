// A stand-in for Supabase on this computer: the same web addresses, on a real Postgres, for tests and `npm run dev`.
// It knows only what this site uses. Emails are kept in a list, never sent.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createSocket, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";

const SECRET = "local-secret-key";
const PUBLISHABLE = "local-publishable-key";
const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

export const freePort = () => new Promise<number>((resolve) => {
  const s = createSocket().listen(0, "127.0.0.1", () => {
    const { port } = s.address() as AddressInfo;
    s.close(() => resolve(port));
  });
});

class Answer extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(JSON.stringify(body));
    this.status = status;
    this.body = body;
  }
}
const authError = (status: number, error_code: string) => new Answer(status, { code: status, error_code, msg: error_code });
// Supabase storage sends the real status inside the body.
const storageError = (statusCode: string, error: string) => new Answer(400, { statusCode, error, message: error });

export type Email = { to: string; link: string; token: string; data?: Record<string, unknown> }; // data: what the email template can show

/** Keeps its data in `dir`, or throws it away at stop(). */
export async function startSupabase({ dir, port = 0, siteUrl = "http://localhost:3000", onEmail }: {
  dir?: string; port?: number; siteUrl?: string; onEmail?: (email: Email) => void;
} = {}) {
  const databaseDir = dir ?? join(mkdtempSync(join(tmpdir(), "jpeg-db-")), "data");
  const pgPort = await freePort();
  const fresh = !existsSync(join(databaseDir, "PG_VERSION"));
  const postgres = new EmbeddedPostgres({
    databaseDir, port: pgPort, user: "postgres", password: "local-only", persistent: !!dir,
    initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {},
  });
  if (fresh) await postgres.initialise();
  await postgres.start();
  const db = new Pool({ host: "127.0.0.1", port: pgPort, user: "postgres", password: "local-only", database: "postgres", max: 20 });
  if (fresh) {
    await db.query(read("test/supabase-stub.sql"));
    for (const file of readdirSync(join(root, "database/migrations")).sort()) await db.query(read(`database/migrations/${file}`));
  }

  const emails: Email[] = [];
  const state = { emailFails: false, metadataFails: false };
  const links = new Map<string, { path: string; expires: number }>(); // signed links, by token

  // Database functions, as PostgREST runs them.
  async function rpc(name: string, body: { p: unknown }, req: IncomingMessage) {
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query(`set local role ${req.headers.apikey === SECRET ? "service_role" : "anon"}`);
      await client.query("select set_config('request.headers', $1, true)", [JSON.stringify(req.headers)]);
      const { rows } = await client.query(`select public.${name.replace(/\W/g, "")}(p => $1::jsonb) as data`, [JSON.stringify(body.p)]);
      await client.query("commit");
      return rows[0].data;
    } catch (e) {
      await client.query("rollback");
      const { code, message, detail, hint } = e as { code: string; message: string; detail?: string; hint?: string };
      throw new Answer(400, { code, message, details: detail ?? null, hint: hint ?? null });
    } finally {
      client.release();
    }
  }

  const hash = (v: string) => createHash("sha256").update(v).digest("hex");
  const user = (row: { id: string; email: string; user_metadata?: object }) => ({ id: row.id, email: row.email, aud: "authenticated", app_metadata: {}, user_metadata: row.user_metadata ?? {}, created_at: "" });
  const session = (row: { id: string; email: string }) => ({ access_token: randomUUID(), refresh_token: randomUUID(), token_type: "bearer", expires_in: 3600, user: user(row) });

  async function auth(method: string, path: string, query: URLSearchParams, body: Record<string, string> & { user_metadata?: object }, admin: boolean) {
    const [, id] = path.match(/^admin\/users\/(.+)$/) ?? [];
    if (path.startsWith("admin/") && !admin) throw authError(403, "not_admin");
    if (path === "admin/users" && method === "POST") {
      const { rows } = await db.query("insert into auth.users (email, password) values ($1, $2) on conflict do nothing returning *", [body.email, hash(body.password)]);
      if (!rows[0]) throw authError(422, "email_exists");
      return user(rows[0]);
    }
    if (id && method === "GET") { // deleteUser looks the user up first
      const { rows } = await db.query("select * from auth.users where id = $1", [id]);
      if (!rows[0]) throw authError(404, "user_not_found");
      return user(rows[0]);
    }
    if (id && method === "PUT") {
      if (state.metadataFails) throw authError(500, "unexpected_failure");
      const { rows } = await db.query("update auth.users set email = coalesce($2, email), password = coalesce($3, password), user_metadata = coalesce($4::jsonb, user_metadata) where id = $1 returning *",
        [id, body.email, body.password && hash(body.password), body.user_metadata && JSON.stringify(body.user_metadata)]).catch(() => { throw authError(422, "email_exists"); });
      return user(rows[0]);
    }
    if (id && method === "DELETE") {
      await db.query("delete from auth.users where id = $1", [id]).catch(() => { throw authError(500, "unexpected_failure"); });
      return {};
    }
    if (path === "token" && query.get("grant_type") === "password") {
      const { rows } = await db.query("select * from auth.users where email = $1 and password = $2", [body.email, hash(body.password)]);
      if (!rows[0]) throw authError(400, "invalid_credentials");
      return session(rows[0]);
    }
    if (path === "recover") {
      if (state.emailFails) throw authError(500, "unexpected_failure");
      const token = randomBytes(28).toString("hex");
      const { rows } = await db.query("update auth.users set recovery_hash = $2, recovery_sent_at = now() where email = $1 returning user_metadata", [body.email, token]);
      if (rows[0]) {
        const email = { to: body.email, token, link: `${siteUrl}/set-password?token=${token}`, data: rows[0].user_metadata };
        emails.push(email);
        onEmail?.(email);
      }
      return {};
    }
    if (path === "otp") { // the "magic link" email: only for people who have a login
      if (state.emailFails) throw authError(500, "unexpected_failure");
      const { rowCount } = await db.query("select 1 from auth.users where email = $1", [body.email]);
      if (!rowCount) throw authError(422, "otp_disabled");
      const { rows } = await db.query("select user_metadata from auth.users where email = $1", [body.email]);
      emails.push({ to: body.email, token: "", link: "(no link)", data: rows[0].user_metadata });
      return {};
    }
    if (path === "verify" && body.type === "recovery") {
      const { rows } = await db.query(`update auth.users set recovery_hash = null
        where recovery_hash = $1 and recovery_sent_at > now() - interval '24 hours' returning *`, [body.token_hash]);
      if (!rows[0]) throw authError(403, "otp_expired");
      return session(rows[0]);
    }
    throw authError(404, "not_found");
  }

  function sign(path: string, seconds: number) {
    const token = randomUUID();
    links.set(token, { path, expires: Date.now() + seconds * 1000 });
    return token;
  }
  function checkLink(query: URLSearchParams, path: string) {
    const link = links.get(query.get("token") ?? "");
    if (link?.path !== path || link.expires < Date.now()) throw storageError("400", "InvalidJWT");
  }
  async function put(path: string, body: Buffer, type: string) {
    const [bucket, ...rest] = path.split("/");
    if (type.startsWith("multipart/form-data")) {
      const form = await new Response(new Uint8Array(body), { headers: { "content-type": type } }).formData();
      const file = form.get("") as File;
      [body, type] = [Buffer.from(await file.arrayBuffer()), file.type];
    }
    const { rows: [limits] } = await db.query("select * from storage.buckets where id = $1", [bucket]);
    if (body.length > Number(limits.file_size_limit)) throw storageError("413", "Payload too large");
    if (!limits.allowed_mime_types.includes(type)) throw storageError("415", "invalid_mime_type");
    const { rowCount } = await db.query("insert into storage.objects values ($1, $2, $3, $4) on conflict do nothing", [bucket, rest.join("/"), type, body]);
    if (!rowCount) throw storageError("409", "Duplicate");
    return { Id: randomUUID(), Key: path };
  }
  async function get(path: string) {
    const [bucket, ...rest] = path.split("/");
    const { rows } = await db.query("select type, body from storage.objects where bucket = $1 and path = $2", [bucket, rest.join("/")]);
    if (!rows[0]) throw storageError("404", "not_found");
    return new File([rows[0].body], "", { type: rows[0].type });
  }

  async function storage(method: string, path: string, query: URLSearchParams, req: IncomingMessage, body: Buffer, admin: boolean) {
    const [, action, target] = path.match(/^object\/(upload\/sign\/|sign\/)?(.+)$/) ?? [];
    if (action === "upload/sign/" && method === "PUT") {
      checkLink(query, `upload/${target}`);
      return put(target, body, req.headers["content-type"] ?? "");
    }
    if (action === "sign/" && method === "GET") {
      checkLink(query, target);
      return get(target);
    }
    if (!admin) throw storageError("403", "Unauthorized");
    const json = () => JSON.parse(body.toString());
    if (action === "upload/sign/") return { url: `/object/upload/sign/${target}?token=${sign(`upload/${target}`, 7200)}` };
    if (action === "sign/") {
      const { paths, expiresIn } = json() as { paths: string[]; expiresIn: number };
      const { rows } = await db.query("select path from storage.objects where bucket = $1 and path = any ($2)", [target, paths]);
      return paths.map((p) => rows.some((r) => r.path === p)
        ? { path: p, error: null, signedURL: `/object/sign/${target}/${p}?token=${sign(`${target}/${p}`, expiresIn)}` }
        : { path: p, error: "Either the object does not exist or you do not have access to it", signedURL: null });
    }
    if (method === "GET") return get(target);
    if (method === "POST") return put(target, body, req.headers["content-type"] ?? "");
    if (method === "DELETE") {
      const { rows } = await db.query("delete from storage.objects where bucket = $1 and path = any ($2) returning path as name", [target, json().prefixes]);
      return rows;
    }
    throw storageError("404", "not_found");
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    res.setHeader("access-control-allow-methods", "*");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const { pathname, searchParams } = new URL(req.url!, "http://local");
    const [, api, path] = pathname.match(/^\/(rest\/v1\/rpc|auth\/v1|storage\/v1)\/(.+)$/) ?? [];
    const admin = req.headers.apikey === SECRET;
    try {
      const json = () => (body.length ? JSON.parse(body.toString()) : {});
      const data =
        api === "rest/v1/rpc" ? await rpc(path, json(), req)
        : api === "auth/v1" ? await auth(req.method!, path, searchParams, json(), admin)
        : api === "storage/v1" ? await storage(req.method!, path, searchParams, req, body, admin)
        : null;
      if (data instanceof File) return res.writeHead(200, { "content-type": data.type }).end(Buffer.from(await data.arrayBuffer()));
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data));
    } catch (e) {
      const { status, body } = e instanceof Answer ? e : { status: 500, body: { message: String(e) } };
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    }
  }

  const web = createServer(handle);
  await new Promise<void>((done) => web.listen(port, "127.0.0.1", done));
  return {
    db, emails, state, fresh,
    env: {
      SITE_URL: siteUrl, CRON_SECRET: "local-cron-secret",
      SUPABASE_URL: `http://127.0.0.1:${(web.address() as AddressInfo).port}`, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE, SUPABASE_SECRET_KEY: SECRET,
    },
    async stop() {
      web.closeAllConnections();
      await new Promise((done) => web.close(done));
      await db.end();
      await postgres.stop();
    },
  };
}
