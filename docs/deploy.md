# Deploying RoleCall

RoleCall needs two services:

- **Supabase** — hosted Postgres. The app only uses the database; no Supabase
  client keys are shipped to the browser.
- **Vercel** — hosts the Next.js app and runs the daily cleanup cron.

Budget about 15 minutes for the first deploy. The repo is already push-ready on
`main`.

---

## 0. Before you start

- [ ] You are signed in to [Supabase](https://supabase.com) and
      [Vercel](https://vercel.com) with the account that can see
      `jonathancfelix/rolecall`.
- [ ] Node 22+ is available locally (only needed for the smoke test).
- [ ] The latest `main` is pushed to GitHub.

---

## 1. Supabase

### 1.1 Create the project

1. **New project**.
2. Name: `rolecall`.
3. Region: the one closest to your users (e.g. **Frankfurt / `eu-central-1`**).
   Choose the same region for the Vercel function later.
4. Generate a strong database password and store it in a password manager.
5. Create the project and wait until the dashboard reports it is healthy.

### 1.2 Create the schema

1. Open **SQL Editor → New query**.
2. Paste the entire contents of [`docs/schema.sql`](schema.sql).
3. **Run**. You should see `Success. No rows returned`.

> The schema is written for a fresh project and is **not idempotent**. Do not
> re-run it on a database that already has the tables. If you need to start
> over, create a new Supabase project.

Verify in **Table Editor** that these five tables exist and show the RLS lock:

- `rooms`
- `roles`
- `members`
- `preferences`
- `assignments`

There must be **no policies** on any of them. All browser traffic goes through
the Next.js server, which uses the privileged Postgres role.

### 1.3 Copy the connection string

1. Open the project dashboard and click **Connect** at the top of the page
   (next to the project name). It is not under Project Settings anymore.
   - Direct link: `https://supabase.com/dashboard/project/<project-ref>?showConnect=true&method=transaction`
     — the project ref is the last path segment of the project URL.
2. In the dialog, choose **Transaction pooler** (port `6543`), not the direct
   connection.
3. Copy the **URI**. Replace `[YOUR-PASSWORD]` with the database password.
   URL-encode special characters (`@`, `#`, `/`, `:`, `?` …), or reset the
   password to an alphanumeric one if that is easier.
4. If you no longer have the password, use **Reset database password** in the
   Connect dialog (or **Database settings → Password access**). Resetting
   breaks existing connections that use the old password.
5. The result looks like:

   ```text
   postgresql://postgres.abcdefghijklm:[password]@aws-0-eu-central-1.pooler.supabase.com:6543/postgres
   ```

Keep this value private. It is the only credential the app needs.

> **Why the pooler?** Serverless functions open many short-lived connections.
> The transaction pooler (port `6543`) handles that; the app also sets
> `prepare: false` and `max: 1`, which are the recommended settings.

---

## 2. Vercel

### 2.1 Import the repo

1. **Add New → Project → Import Git Repository** → `jonathancfelix/rolecall`.
2. Framework preset: **Next.js** (detected automatically).
3. Root directory: repository root. Build command: `npm run build`.
4. Do **not** deploy yet — add the environment variables first.

### 2.2 Environment variables

Add these to **Production** (and **Preview** if you want preview deployments to
work):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase **transaction pooler** URI from step 1.3 |
| `NEXT_PUBLIC_APP_URL` | `https://<your-project>.vercel.app` (update after the first deploy if needed) |
| `CRON_SECRET` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ROOM_RETENTION_DAYS` | `30` |

Notes:

- `NEXT_PUBLIC_APP_URL` is **inlined at build time** into share links and social
  metadata. If you change the domain later, update it and **redeploy**.
- If you do not know the final domain yet, set `NEXT_PUBLIC_APP_URL` to
  `https://rolecall.vercel.app` as a placeholder, then correct it in step 2.4.
- Never put the Supabase service-role key in the app; it is not used.

### 2.3 Region and deploy

1. **Settings → Functions → Region**: pick the region closest to Supabase
   (e.g. **Frankfurt `fra1`**).
2. **Deploy**.
3. Wait for the build to finish and open the production URL.

### 2.4 Fix the public URL (if needed)

1. Copy the production domain from the Vercel dashboard.
2. If it differs from `NEXT_PUBLIC_APP_URL`, edit the variable.
3. **Deployments → latest → ⋯ → Redeploy** so the new value is compiled in.

Optional: **Settings → Domains** to attach a custom domain, then repeat this
step with the custom URL.

---

## 3. Verify the deployment

### 3.1 Automated smoke test

PowerShell:

```powershell
$env:BASE_URL = "https://your-project.vercel.app"
node scripts/smoke.mjs
```

macOS/Linux:

```bash
BASE_URL=https://your-project.vercel.app node scripts/smoke.mjs
```

Expected: `Smoke test passed: create → join → hide → auto-reveal → delete.`

### 3.2 Manual checklist

- [ ] Create a room on the production URL.
- [ ] Open the share link in a private window and join with a second name.
- [ ] Submit picks from each member; confirm picks stay hidden until the last one.
- [ ] Confirm the result appears for every member without a refresh.
- [ ] `GET /api/rooms/CODE` without a token does not include anyone's picks.
- [ ] A room link pasted into a chat shows the preview image and description.
- [ ] The host key restores host controls on another browser.
- [ ] `GET /api/cron/cleanup` without a secret returns `401`.
- [ ] `GET /api/cron/cleanup` with `Authorization: Bearer <CRON_SECRET>` returns
      `200` and `{ "deleted": 0, ... }` on a fresh database.

PowerShell check for the cron route:

```powershell
$secret = "<your CRON_SECRET>"
try {
  Invoke-WebRequest "https://your-project.vercel.app/api/cron/cleanup" -UseBasicParsing -TimeoutSec 30
} catch { "no secret -> $($_.Exception.Response.StatusCode.value__)" }

(Invoke-WebRequest "https://your-project.vercel.app/api/cron/cleanup" `
  -Headers @{ Authorization = "Bearer $secret" } -UseBasicParsing -TimeoutSec 60).Content
```

### 3.3 Cron

`vercel.json` schedules the cleanup daily at **06:00 UTC**. Vercel sends
`Authorization: Bearer $CRON_SECRET` automatically when the `CRON_SECRET`
environment variable exists. Confirm the schedule under **Settings → Cron Jobs**
after the first deploy.

---

## 4. Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| `DATABASE_URL is required in production` | Variable missing for that environment. Add it to Production/Preview and redeploy. |
| `The database schema is missing` | `docs/schema.sql` was not run, or `DATABASE_URL` points at a different project. |
| `password authentication failed` | Wrong password, or special characters not URL-encoded. Reset the database password and update the URI. |
| `Tenant or user not found` | Project paused/deleted, or the pooler host/region is wrong. Restore the project and recopy the URI. |
| Prepared-statement / pooler errors | Use port `6543` (transaction pooler) and keep `?pgbouncer=true` if present. The app already sets `prepare: false`. |
| Cron returns `401` | `CRON_SECRET` differs between Vercel and the request, or was added after the deployment. Redeploy after changing it. |
| Share links or OG tags point to `localhost` | `NEXT_PUBLIC_APP_URL` is wrong or was set after the build. Update it and redeploy. |
| Social preview does not refresh | Platforms cache previews. Validate the URL with the Facebook Sharing Debugger or X Card Validator after redeploying. |
| Supabase project paused | Free projects pause after inactivity. Restore it in the dashboard, or upgrade for the demo period. |
| `500` on every route after a Supabase password reset | Update `DATABASE_URL` in Vercel and redeploy. |

---

## 5. Operating notes

- **Free tiers are enough** for a class-sized app, but Supabase free projects
  pause after inactivity. Warm the project before a demo.
- **Cleanup** deletes rooms older than `ROOM_RETENTION_DAYS` (default 30) and
  cascades to roles, members, preferences, and assignments.
- **Rotating the cron secret**: generate a new value, update Vercel, redeploy.
- **Rotating the database password**: reset it in Supabase, update
  `DATABASE_URL`, redeploy.
- **Rollback**: promote a previous Vercel deployment. Database changes are not
  rolled back automatically.
- **Teardown**: deleting the Supabase project removes all rooms permanently.

---

## 6. Optional: Vercel CLI

If you prefer the terminal:

```bash
npx vercel login
npx vercel link
npx vercel env add DATABASE_URL production
npx vercel env add NEXT_PUBLIC_APP_URL production
npx vercel env add CRON_SECRET production
npx vercel env add ROOM_RETENTION_DAYS production
npx vercel --prod
```

The dashboard is easier for the first deploy because it shows the environment
and region settings in one place.
