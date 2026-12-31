# JPEG event registration site

Next.js, TypeScript, Tailwind, Supabase.

| Command | Does |
|---|---|
| `npm install` | Installs packages |
| `npm run dev` | Starts the site on http://localhost:3000 with a local stand-in for Supabase (needs no accounts or keys) |
| `npm run dev:real` | Plain `next dev`; set the variables from `.env.example` first |
| `npm run typecheck` | Type check |
| `npm test` | Tests, with a throwaway local Postgres |

## Running on this computer

`npm run dev` starts `local/supabase.ts`, a small server that speaks the Supabase web addresses the site uses (database functions, logins, private files) on an embedded Postgres, keeping its data in `.local/` (delete the folder to start again). The site code is the same as in production. Emails are never sent: each login link is printed in the terminal.

Sample logins, password `sample-password`: `admin@example.com`, `student@example.com`. The site starts open with a made-up UPI ID.

## Layout

- `lib/types.ts`: every type that screens and server share
- `lib/actions/`: the action list, by role. Each action returns `{ ok: true, data }` or `{ ok: false, code, message }`
- `lib/server/`: server code behind the actions (database calls, sessions, limits, images, emails, hourly job)
- `lib/upload.ts`: `uploadImage`, the browser step between a start and a submit action
- `app/api/cron/route.ts`: the hourly job, POST with `Authorization: Bearer <CRON_SECRET>`
- `supabase/migrations/`: tables, access rules and database functions
- `supabase/reset.sql`, `cron.sql`, `email-template.html`: one-time setup steps for the real project. Paste `email-template.html` into Authentication > Emails > Reset password, and the one line of `email-subject.txt` as its subject. The server saves what the template shows (name, ID, events, venue) on the login just before each send.
- `local/`: the stand-in and `npm run dev`
