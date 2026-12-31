<p align="center"><img src="public/preview.png" alt="JPEG" width="480"></p>

# JPEG

The website for JPEG, a two-day college event by the PHOVIC photography club. Visitors see the three events and their prices, register, pay by UPI and follow their registration. Organisers manage people, teams, photos and announcements from an admin area.

Built with Next.js, TypeScript, Tailwind and Supabase.

## Folders

| Folder | What is in it |
|---|---|
| `app/` | The pages (landing, register, log in, dashboard, admin) and their styles |
| `components/` | Screens and form pieces the pages share |
| `lib/` | Types, the actions pages call, and the server code behind them |
| `supabase/` | Database tables, access rules and setup steps |
| `local/` | A small stand-in for Supabase, so the site runs on one computer |
| `test/` | Automated tests |
| `public/` | Images and fonts |

## Run it

```
npm install
npm run dev
```

Open http://localhost:3000. This needs no accounts or keys: it uses the stand-in in `local/` and keeps its data in `.local/` (delete that folder to start again). Emails are not sent; login links are printed in the terminal. Sample logins use the password `sample-password`: `admin@example.com` and `student@example.com`.

| Command | Does |
|---|---|
| `npm run typecheck` | Type check |
| `npm run lint` | Style check |
| `npm test` | Tests, with a throwaway local Postgres |
| `npm run dev:real` | Runs against a real Supabase project; set the variables from `.env.example` first |
