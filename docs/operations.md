# Princeton Schools — first implementation slice

## Reference direction

The supplied Princeton Schools screenshot was used as the visual reference: the blue-and-gold crest, "The Spirit of Achievement" motto, Surulere address, and 1983 founding are reflected in the public site. The legacy admin screenshots informed the functional structure (campus-specific records, student/guardian context, report history, communications, and a focused admissions inbox), but not the cramped table layout. Generic Pexels images are illustrative and should be replaced with approved Princeton campus photographs in a future content-management phase.

## Current architecture

- Next.js App Router and TypeScript provide the public site, server routes, portal selection and protected workspace pages.
- PostgreSQL access uses the existing Drizzle connection. A Supabase-hosted PostgreSQL connection can be used for `DATABASE_URL`; the schema remains ordinary PostgreSQL.
- Authentication uses Supabase Auth REST endpoints. User identity is joined to `profiles` and active `campus_memberships` on the server. The Supabase service-role key is used only by the one-time bootstrap route.
- Admission submissions are written transactionally to `admission_enquiries`; email requests enter `email_outbox` and are delivered through Resend with a stable idempotency key and retry state.
- Published announcements and events are loaded from PostgreSQL; no fabricated notices are shown when there are no published records.
- `supabase/migrations/202607060001_tenant_rls.sql` enables RLS for direct Supabase Data API access after the Drizzle tables exist. Next.js route handlers also apply campus membership checks; do not expose a service-role key in browser code.

## Environment variables

Copy `.env.example` into the deployment environment and configure values there (do not commit secrets):

- Required: `DATABASE_URL`.
- Portal authentication: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and canonical HTTPS `APP_URL` for secure recovery links (local development can use `http://localhost:3000`).
- One-time central administrator: `SUPABASE_SERVICE_ROLE_KEY`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_INITIAL_PASSWORD` (12+ characters), and a high-entropy `SUPER_ADMIN_BOOTSTRAP_SECRET`.
- Admissions email delivery: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, campus-specific `NURSERY_ADMISSIONS_EMAIL`, `PRIMARY_ADMISSIONS_EMAIL`, `COLLEGE_ADMISSIONS_EMAIL`, and optional `SUPER_ADMIN_EMAIL`.
- Scheduled maintenance: `CRON_SECRET`.
- LAN CBT synchronization: `LAN_SYNC_SECRET` (same high-entropy secret in Vercel and the LAN host’s `.env.lan`); local host credentials are in `tools/lan-cbt/.env.lan.example` and must never be committed.

Create the Supabase Auth project and configure the allowed redirect URLs before enabling login/reset links. Provision campus staff in Supabase Auth, then create the corresponding `profiles` and `campus_memberships` records using a restricted administrative process. The one-time bootstrap creates only the Super Admin; it will not assign ordinary campus users.

### Super Admin bootstrap

Deploy with the bootstrap variables present. Make one authenticated `POST` to `/api/bootstrap/super-admin` with `Authorization: Bearer $SUPER_ADMIN_BOOTSTRAP_SECRET`. The route creates a Supabase Auth user, inserts one `system_role = super_admin` profile, and sets `force_password_change`. Sign in via `/portal/super-admin/login`, change the password, then remove `SUPER_ADMIN_INITIAL_PASSWORD` and `SUPER_ADMIN_BOOTSTRAP_SECRET` from deployment configuration. The route refuses to create a second Super Admin.

## Database rollout (additive)

1. Review the current database before changing it. The starter's Drizzle schema was empty at the start of this implementation; take a provider backup before applying the schema to any existing/production database.
2. Apply the additive Drizzle schema with `npx drizzle-kit push` against a fresh/staging database first. Existing records are not deleted by this application slice.
3. Apply `supabase/migrations/202607060001_tenant_rls.sql` using the Supabase SQL editor or your normal migration runner after the tables and enums exist.
4. Seed the three canonical campus divisions automatically on the first public/portal request. The Super Admin can then configure each campus’s admissions email and active status in `/portal/super-admin/campuses`. Environment-provided campus email values are used only when canonical rows are first created.

## Maintenance and Supabase availability

`/api/cron/maintenance` requires the `Authorization: Bearer $CRON_SECRET` header. It performs a lightweight database connectivity query, processes due email outbox messages, and records the run in `scheduled_job_runs`. Vercel Cron is configured once per day in `vercel.json`, which fits the current Hobby Cron limit (at most once per day, with up to ±59 minutes of timing variation); Pro/Enterprise support more frequent schedules. Vercel does not automatically retry failed cron invocations. The job uses provider idempotency for email delivery; on a critical failure it attempts a Resend alert to `SUPER_ADMIN_EMAIL`, and it records the run in `scheduled_job_runs` when the database is reachable.

A Supabase keep-alive query is **not a guarantee** against inactivity pausing. Supabase's Free plan can pause a project after a week of low database activity, and a scheduled ping alone may not meet the activity threshold. Paid Supabase projects are not automatically paused for inactivity. A Pro upgrade is the supported way to prevent inactivity pausing; check the current plan limits and pricing with Supabase before production. The daily check is for health and queued work, not a backup strategy.

## LAN CBT: daily question and result synchronization

The LAN host is `tools/lan-cbt/lan-cbt-server.mjs`; Windows users start it with `tools/lan-cbt/start-lan-cbt.bat`. It uses Node.js built-ins only and stores attempts locally in `tools/lan-cbt/data/lan-cbt-store.json` with a previous `.bak` file.

1. Set `LAN_SYNC_SECRET` in Vercel and the same value in the LAN host’s `.env.lan`. Set a separate strong `LAN_CBT_ADMIN_PASSWORD` and a 64-hex-character `LAN_CBT_DATA_KEY` on the host; back up the data key separately because it is required to decrypt the LAN exam/results database. Never put either secret in a student file or GitHub.
2. On an online admin computer, sign in as Super Admin or an authorized campus head/admin, open **LAN CBT sync** (or the campus Classes page), and download that campus’s signed JSON package. The online package contains published exam questions, answer keys, class assignments, and active student IDs. The package is signed so the local host can reject altered files.
3. Transfer the signed package to the always-on Windows host, start the LAN server, sign in as its local administrator, and import it. Set each student’s six-digit local PIN in the administrator console. Start `LAN CBT Server` in Windows Firewall only for the school Private network; students connect to the LAN URL printed by the server, for example `http://192.168.1.20:8787`.
4. Students sign in with admission number and local PIN, choose an open exam for their class, and answer on the school Wi-Fi LAN. The LAN server saves each answer, owns the exam timer, auto-submits on expiry, and scores objective questions on the server. Correct answers are never sent to student browsers. Theory questions are marked for teacher review.
5. At the end of the day, the local admin downloads the signed result bundle. Once internet is available, open **Super Admin → LAN CBT sync** in the online platform and upload that JSON file. Sync is idempotent: duplicate attempts are ignored, and a different attempt cannot overwrite an existing result.

The campus needs already-published CBT exam/question rows in PostgreSQL for the online bundle exporter; the full teacher question-authoring/Excel-import screen is still outstanding. Question images stored only at remote URLs are not bundled yet. Test with a staging campus first: this LAN host has passed syntax checks but has not yet been exercised with a real Windows computer, multiple student devices, production auth, or a real signed bundle. Back up the LAN `data` folder after each exam day. Do not expose port 8787 to the public internet.

### Single-device offline runner

`/cbt-offline.html` and `public/templates/offline-exam-package.template.json` are a separate fallback for a single device. It imports a teacher-filled JSON file, autosaves locally, supports timer/navigation/flags/resume/auto-submit, and exports answers. It does not use the central LAN host and does not sync or grade. Use the signed LAN workflow above for a multi-device school LAN exam.

An installed PWA requires HTTPS (except localhost). The standalone LAN server itself is self-contained and can run over the private school Wi-Fi without internet; install a trusted certificate if the school needs PWA installation on LAN devices.

## Backup and recovery

Use Supabase's native backups/PITR according to the chosen plan and configure an independent scheduled `pg_dump` export to encrypted, access-controlled object storage before storing production student, payment or health records. Retain restore credentials separately, test restore into a staging project, and monitor backup age. The starter runtime does not have an object-storage backup destination configured, so no backup is claimed to be active yet.

## Current scope and remaining phases

Implemented in this slice: responsive public website and five-slide auto-advancing hero; Nursery/Primary/College selection; Supabase Auth integration, password recovery and first-login password change; environment-only Super Admin bootstrap; PostgreSQL campus/role and academic/finance/CBT schema; Super Admin campus configuration and admissions routing; persisted campus-specific enquiry inbox; student/guardian registration and printable ID card; class/arm and subject allocation; Resend outbox; daily secret-protected maintenance; and two offline CBT paths. The multi-device LAN path includes the Windows Node host, signed online question/roster package export, LAN student PIN login, server-side autosave/timer/objective scoring, signed results export and online idempotent import. The single-device PWA runner remains available for local answer capture.

Not yet production-ready/implemented: campus user provisioning and parent-child account linking UI; role-specific student/parent/teacher workspaces; CMS and Supabase Storage uploads; photo upload/bulk CSV or Excel question authoring; promotion/transfer/history UI; result approval/report cards; invoices and payment-provider verification; attendance and communications; full teacher CBT authoring and theory marking; question-image transfer from Storage; local-server backup monitoring/restore drill; MFA configuration; applying RLS to a real Supabase project; and real Windows/router/multiple-device offline tests with signed packages. Test the LAN server with a staging campus before official exams; it has only been syntax-checked in this environment.
