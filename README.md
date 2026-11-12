# CampusSync — Campus Coordination Portal

CampusSync is a full-stack web portal that fixes the coordination gap inside a
college. Every *unit* of the institution — academic branches, administrative
offices, support services and statutory committees — is a first-class entity
connected by a **coordination graph**. Notices are **broadcast to targeted
units** (and to exact **student cohorts** — branch / semester / section /
batch), each unit must **acknowledge and declare its readiness**, unanswered
notices **escalate up the org tree to Leadership**, and students can **check
which units are ready** before making the trip.

Built with **Next.js 14 (App Router) · TypeScript · Tailwind + shadcn/ui ·
PostgreSQL + Prisma · NextAuth v5 · Pusher · Nodemailer**.

---

## Features

- **Unit model (foundation layer)** — every coordinating entity is a `Unit`
  with a type (Academic / Admin Office / Support Service / Statutory Committee)
  and an org tree (`parentId`): branches roll up to schools, squads to
  committees. Units, memberships and dependency edges are **configuration, not
  code** — swap the seed arrays or use the admin UI to fit any institution.
- **Role model** — global roles `SUPER_ADMIN`, `LEADERSHIP` (Registrar / VC /
  Principal tier), `STAFF` and `STUDENT`; fine-grained authority (Head, Deputy,
  Staff, Member) comes from per-unit `Membership` rows, so one person can be
  Staff in their branch *and* a Grievance Cell member. Students carry a
  `StudentProfile` (roll no, branch, batch, semester, section, hosteller).
- **Coordination graph** — standing `UnitDependency` edges ("Exam can't allot
  halls until Admissions sends the enrollment list"). The create-notice screen
  deterministically warns when a targeted unit's prerequisites aren't also
  targeted — one click adds them. Blockers raised in a notice's discussion can
  be pinned to a standing edge. No AI involved.
- **Escalation** — an unanswered notice walks the unit's parent chain up to a
  `LEADERSHIP` user (fallback: the whole leadership tier) and emails them, with
  an `ESCALATED` entry in the audit log. Buttons on the admin overview and the
  per-notice readiness tracker.
- **Cohort targeting** — notices target student cohorts structurally
  (`NoticeCohortTarget`: branch / semester / section / batch year, `null` =
  all); the public board filters by "my cohort" so a CSE 5th-sem Section A
  student sees exactly what concerns them. Free-text audience tags remain as
  optional extra labels.
- **Request & grievance ticketing (Part 2)** — every student ask (bonafide,
  refund, transcript, hostel fix, revaluation, grievance) becomes a tracked
  ticket: a human-quotable number (`REQ-2026-000042`), an owning unit from a
  **configurable catalog** (`RequestType`: code, category, owner, SLA hours),
  a deterministic lifecycle (Submitted → In progress → On hold → Resolved →
  Closed / Rejected-with-reason), and an append-only timeline the student
  follows like a courier shipment (`PUBLIC` events; staff also see `INTERNAL`
  notes). Holds *waiting on the student* pause the SLA clock; delays blocked
  on another unit don't — they stay visible, and staff can pin a block to a
  standing edge from the coordination graph.
- **SLA breaches escalate themselves** — `POST /api/requests/sla-sweep` (cron
  or lazy on dashboard load) marks overdue tickets breached, writes an
  `SLA_BREACH` event, and reuses the Part-1 parent-chain escalation to email
  LEADERSHIP; RESOLVED tickets auto-close after `REQUEST_AUTO_CLOSE_DAYS`.
  Leadership's queue shows open + breached counts per unit — the first real
  accountability metric, zero AI.
- **Confidentiality as a data-layer rule** — ICC / anti-ragging tickets are
  visible **only** to the owning committee and the requester; the filter is in
  every query (leadership, admin and even direct URLs get a 404), and breach
  notifications reveal only the ticket number.
- **Capability-based permissions (Part 3)** — what each *position* may do is
  named once in `lib/permissions.ts` and every route asks
  `can(user, "request.reject", ctx)`. Deny by default: staff **draft and
  process**, deputies **publish and resolve**, heads additionally **reject,
  reroute, release official records, manage members and adjust SLAs** (all
  scoped to their unit), Leadership acts **across units** (publish
  institution-wide, edit any notice, handle escalations) and the platform
  admin **configures** (units, catalog, users) but deliberately holds **no
  content authority**. Special rules: official records (bonafide /
  transcript / migration) need `record.release` sign-off to resolve; a
  confidential ticket can never be rerouted outside the statutory
  committees; optional finance separation-of-duties via
  `FINANCE_SOD_TYPES` blocks the processor from also resolving flagged
  types. Confidentiality holds at the read layer *and* the write layer.
- **The Guardian (Phase 4)** — turn `ENABLE_AI=true` and every publish runs a
  **cited pre-publish impact pass**: deterministic checks (academic-calendar
  conflicts, cohort overload, dependency gaps, feasibility) + hybrid retrieval
  (pgvector similarity **and** SQL filters over the rulebook, verified-hardship
  ledger and past-notice outcomes) + Groq synthesis that must **cite or stay
  silent** (uncited findings are dropped in code). Hard rules carry
  machine-checkable `CHECK:` directives evaluated by a **deterministic
  backstop** that can force a HIGH finding regardless of the LLM. Verdicts:
  CLEAR / ADVISORY / WARNING / BLOCK_RECOMMENDED. In `GUARDIAN_MODE=enforce`,
  publishing over a HIGH finding requires `notice.publish_despite_warning`
  (Leadership, or the unit Head) and writes an **OVERRIDE** entry to the
  permanent record — which findings, by whom, and why. Everything degrades
  gracefully: no Groq/embedder → deterministic-only; `ENABLE_AI=false` → the
  Parts 1–3 foundation, untouched.
- **Institutional memory** — four stores: `KnowledgeChunk` (rulebook/precedent,
  loaded via the Knowledge Base page, chunked + embedded), `HardshipFact`
  (distilled **only** from verifier-passed reports — never raw complaints, never
  confidential committee data), `NoticeOutcome` (computed after each deadline:
  the feedback loop), and `AcademicCalendarEntry` (exam/fee/holiday windows).
  Curation + outcomes run via `POST /api/guardian/curate` and
  `/api/guardian/outcomes` (cron secret or `knowledge.manage`).
- **IQAC dashboard** (`/dashboard/iqac`, `guardian.view_reports`: Leadership +
  IQAC members) — recurring hardships by cohort, SLA-breach heatmap, the
  guardian/override log and notice outcomes: the NAAC/NBA quality data,
  generated by the system as it runs.
- **Notice broadcasting** — create a notice, target units, and on submit it
  is saved, a Pusher `new-notice` event fires to each unit channel, and an
  email alert is sent to each unit address.
- **File attachments** — admins can attach files (PDFs, forms, images, …) to a
  notice. Files are stored in the database (no external storage needed) and are
  downloadable on the admin view, the unit view, and the public student
  portal. Admins can add or remove attachments from the notice detail page.
- **Official Notice PDF maker** — admins can type a notice and generate a
  print-ready PDF in the university's official format (branded header, underlined
  **NOTICE** title, justified body, signature) from the **Notice PDF Maker** page
  or the **Generate PDF** button on any notice. Rendered client-side with
  `@react-pdf/renderer`; header/signature assets live in `public/notice/`.
- **AI date-conflict guard** — when publishing, the agent reads the notice (and its
  attachments, including scanned PDFs/images via OCR) to extract every
  deadline/date/period, and warns the admin if they overlap an existing active
  notice — with a short summary — so students aren't double-booked. The admin can
  review and still **Publish anyway**. Extracted dates are remembered per notice
  (`NoticeDateEntry`) so future notices are checked against them.
- **Accountability guard** — flags and alerts the admin when a unit ignores
  (never acknowledges) more than 3 active notices, plus a hidden **Notice Health**
  dashboard (`/admin/notice-health`, link only — not in the menu) summarising every
  notice's period, deadline and per-unit readiness.
- **Raise Voice** — students can submit a complaint/experience about any unit
  from the public portal; admins review them on the Notice Health dashboard.
- **@-mention tagging** — typing `@` while writing a notice body or a Raise Voice
  message opens a dropdown of past notices to tag; tagged notices render as in-app links.
- **Feasibility Advisor** — at publish time the AI agent judges whether a notice gives
  students enough real-world lead time to comply (India-aware: a long-distance campus
  return needs ~30 days for confirmed train tickets). If it's too short, the admin gets
  a warning, a recommended feasible date, and ready-made guidance to paste into the notice.
- **"I can't comply" feedback** — students can flag on any public notice that they can't
  meet it in time (reason + an optional date they *can* make it). Management sees an
  aggregated count, reason breakdown and the latest requested date per notice on the
  Notice Health dashboard — so deadlines can be extended based on real student conditions.
- **Deep-research verifier agent** — when a student reports they can't comply, a Groq-powered
  agent reads the reason and, for externally checkable claims (strikes/bandh, floods, train/flight
  availability, holidays, exam dates…), runs **live web research** (DuckDuckGo by default; optional
  Tavily key for reliability) and returns a verdict — Verified / Plausible / Unverifiable / Likely
  false / Ignore — with a confidence score, reasoning and source links, shown beside each report on
  the Notice Health dashboard. Built entirely on Groq (plan → search → synthesise); no Gemini.
- **Publish-time hardship awareness** — before publishing, the admin is warned (in the same
  "Before you publish" review) if the new notice's deadline falls *before* what students with
  verifier-confirmed hardships said they can comply by — so management acts on real, verified
  student requests instead of repeating an impossible date.
- **AI-recommended notices** — the admin overview shows a section where the agent analyses all
  complaints, verified hardships, unresponsive units and notice readiness, then drafts 2-4
  ready-to-publish notices (title + content + suggested target units + priority + rationale)
  to solve the most important issues. One click opens Create Notice with everything pre-filled.
- **Edit with corrigendum trail** — admins can edit a published notice with an optional corrigendum
  note; edits are saved as dated corrigenda (acknowledgements preserved) and shown to units
  and on the student portal as an "Update" banner.
- **Per-notice audit log** — an append-only activity timeline on each notice (created, edited,
  corrigendum, archived/cancelled, acknowledged, readiness changes, reminders sent) with who &amp; when.
- **Send reminder** — from the overview’s unresponsive-unit alert, email a unit the list
  of notices it hasn't acknowledged (logged on each notice). The **Notice Health** dashboard is now
  in the sidebar, and the target-unit picker is grouped by unit type with search + per-group select for large campuses.
- **Per-notice discussion thread** — admins and any targeted unit can post messages on a notice
  to coordinate, and flag a message as a **blocker/dependency** (e.g. "can't allot halls until Admission
  sends the enrollment list"); blockers are highlighted and recorded in the activity trail.
- **Hardship resolution status** — admins can mark each verified "I can't comply" report
  Open / Acknowledged / Resolved on the Notice Health dashboard, closing the feedback loop.
- **Draft & scheduled notices** — when creating a notice, choose **Publish now**, **Save as draft**,
  or **Schedule** for a date/time. Scheduled notices auto-publish — run `ai_agent/scheduler.py`
  locally (or point Vercel Cron at `GET /api/cron/run` in production) — and any draft/scheduled
  notice can be published instantly with **Publish now** on its page.
- **Weekly principal digest** — an email summary (active/overdue notices, pending acknowledgements,
  unresponsive units, open hardships) sent to `PRINCIPAL_EMAIL` via
  `GET /api/cron/run?task=digest` (schedule weekly with Vercel Cron, or run the local scheduler).
- **Read receipts** — when a targeted unit opens a notice it's recorded as **Seen**, shown
  distinctly from acknowledgement on the admin readiness tracker (seen ≠ acted on).
- **Reusable templates** — on the create-notice form, **Save as template** stores the title,
  content, priority, target units and audience tags. The **Templates** page lists every
  saved template (e.g. the semester fee notice); **Use this** opens Create Notice pre-filled so you
  tweak and publish in seconds instead of retyping a recurring notice.
- **Audience tags + student filter** — tag a notice with cohort labels like `CSE`, `3rd Year` or
  `Hostellers`. On the public board students can filter by **Audience** (and click any tag chip) to
  see only what concerns them — so a CSE 3rd-year isn't buried under notices meant for other batches.
- **Readiness tracking** — units acknowledge and set 🔴 Not Ready /
  🟡 Preparing / 🟢 Ready with an optional note.
- **Real-time everywhere** — the admin readiness tracker, the notification bell,
  and the public student board all update live via Pusher.
- **Live deadline countdowns** — "3 days remaining" / per-second `HH:MM:SS` on the
  deadline day / red **OVERDUE**.
- Polished UX: skeleton-free fast server rendering, toasts on every action,
  confirmation dialogs on destructive actions, empty states, full responsive
  layout with a mobile hamburger sheet, and system dark mode.

---

## Prerequisites

- **Node.js 18.18+** (Node 20 LTS recommended)
- A **PostgreSQL** database (local, or a free [Neon](https://neon.tech) project)
- *(Optional)* a free [Pusher](https://pusher.com) Channels app for real-time
- *(Optional)* SMTP credentials (e.g. a Gmail App Password) for email alerts

> Pusher and SMTP are optional in development — the app degrades gracefully
> (real-time and email simply no-op with a log line) so you can run everything
> with just a database.

> **Upgrading an existing install?** This version replaces `Department` with
> the generalised `Unit` model (`UnitType`, org tree, `isActive`), adds
> `Membership`, `StudentProfile`, `UnitDependency` and `NoticeCohortTarget`,
> re-points `NoticeTarget` / `NoticeAcknowledgment` / `NoticeSeen` /
> `NoticeComment` onto `unitId`, renames `DepartmentVoice` → `UnitVoice` and
> `NoticeTemplate.departmentIds` → `unitIds`, and swaps the flat roles for
> `GlobalRole` + per-unit `UnitRole`. On a **fresh dev DB** just run
> `npx prisma generate && npx prisma db push && npx prisma db seed`. On a DB
> **with live data**, use the one-off migration script first:
> `npx tsx prisma/migrate-departments-to-units.ts` (snapshot) → `npx prisma db
> push` → `npx tsx prisma/migrate-departments-to-units.ts --post` (creates a
> Unit per old Department, remaps FK ids, converts DEPT_HEAD/DEPT_STAFF to
> STAFF + Membership). Then restart `npm run dev`. (This build also adds verifier
> columns to `ComplianceReport`; the same `db push` applies them. For the verifier's
> web search you can optionally set `TAVILY_API_KEY` in `ai_agent/.env` — otherwise it
> uses DuckDuckGo with no key.) (Attachments are stored as bytes in Postgres. Hosted
> platforms like Vercel cap a single request body at ~4.5 MB, so very large files
> may need external storage there; the per-file limit in code is 8 MB for local use.)

> **Date-conflict guard notes.** Conflict detection works off the notice **content**
> and explicit deadline even with no extra setup. To also scan **attachments**
> (and scanned/image PDFs), install the optional Python libs in `ai_agent`
> (`pip install -r requirements.txt` now includes `pymupdf`, `pillow`,
> `python-docx`); scanned-image OCR additionally uses a Groq vision model
> (`GROQ_VISION_MODEL`, default `meta-llama/llama-4-scout-17b-16e-instruct`). If the
> AI agent is offline, publishing still works and falls back to comparing explicit
> deadlines only.

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
#    → edit .env and set at least DATABASE_URL and NEXTAUTH_SECRET
#    (generate one with: openssl rand -base64 32)

# 3. Create the database schema
npx prisma db push

# 4. Seed units, the coordination graph, people, students and notices
npx prisma db seed

# 5. Run the dev server
npm run dev
```

Open **http://localhost:3000**.

---

## Seeded Login Credentials

| Role                      | Email                   | Password       |
| ------------------------- | ----------------------- | -------------- |
| Super Admin               | `admin@campus.edu`      | `Admin@1234`   |
| Leadership (Registrar)    | `registrar@campus.edu`  | `Lead@1234`    |
| Staff — Head of EXAM (CoE)| `coe@campus.edu`        | `Head@1234`    |
| Staff — Head of ACCT      | `accounts@campus.edu`   | `Head@1234`    |
| Staff — HoD, CSE          | `cse.hod@campus.edu`    | `Head@1234`    |
| Student (CSE, Sem 5, A)   | `s1@campus.edu`         | `Student@1234` |
| Student (ECE, Sem 5, B)   | `s2@campus.edu`         | `Student@1234` |
| Staff — EXAM clerk (drafts/processes) | `exam.staff@campus.edu` | `Staff@1234` |
| Deputy — ACCT (publishes/resolves)    | `acct.deputy@campus.edu`| `Staff@1234` |
| Staff — REG records clerk (no release)| `reg.clerk@campus.edu`  | `Staff@1234` |
| Member — Anti-Ragging Committee       | `arag.member@campus.edu`| `Staff@1234` |
| Member — IQAC (knowledge + quality)   | `iqac.member@campus.edu`| `Staff@1234` |

Students don't need to log in — just open **`/student`**.

### Try the core workflow

1. Sign in as **admin@campus.edu**, go to **Create Notice**, target the
   *Examination* office — the coordination graph immediately warns that EXAM
   depends on *Admissions*, *Accounts* and *Library*, with one click to add
   them. Add a student cohort (e.g. CSE · Sem 5 · Sec A), mark it public,
   and publish.
2. In another browser (or incognito), sign in as **coe@campus.edu** — the
   notification bell shows a badge and the notice appears under **Action
   Required**. Acknowledge it, set **Preparing**, add a note, Update.
3. Back on the admin notice page, the EXAM card flips to 🟡 **Preparing**
   live; unacknowledged units have an **Escalate to leadership** button that
   walks the org tree to the Registrar. Open **`/student`**, pick the CSE
   cohort, and watch the readiness board update too.

---

## Routes

| Path                      | Who            | Purpose                                   |
| ------------------------- | -------------- | ----------------------------------------- |
| `/login`                  | everyone       | Credentials sign-in (redirects by role)   |
| `/admin`                  | Super Admin    | Overview metrics + recent notices         |
| `/admin/notices`          | Super Admin    | Searchable / filterable notice list       |
| `/admin/notices/new`      | Super Admin    | Create notice (live preview)              |
| `/admin/notices/[id]`     | Super Admin    | Detail + live readiness tracker           |
| `/notices/new`            | Staff / Deputy / Head / Leadership | Author notices (staff draft; deputies/heads publish; leadership goes public) |
| `/dashboard/knowledge`    | Super Admin / IQAC | Institutional memory: rulebook chunks (+hard rules) & academic calendar |
| `/dashboard/iqac`         | Leadership / IQAC  | Quality dashboard: hardships, breaches, guardian & override log |
| `/admin/templates`        | Super Admin    | Saved reusable notice templates           |
| `/admin/units`            | Super Admin    | Units + the coordination graph            |
| `/admin/users`            | Super Admin    | Users, memberships, student profiles      |
| `/dashboard`              | Staff / Leadership | Action Required per unit; Leadership sees a cross-unit overview |
| `/dashboard/requests`     | Staff / Leadership | Unit ticket queue (SLA-sorted) / oversight + per-unit breach metrics |
| `/dashboard/requests/[id]`| Staff          | Ticket detail, internal notes, lifecycle actions |
| `/admin/request-types`    | Super Admin    | The request catalog (types, owners, SLAs) |
| `/notices/[id]`           | Staff          | Notice detail + per-unit acknowledgment   |
| `/student`                | public         | Active notices + live readiness board     |
| `/student/requests`       | Student (login)| My Requests + New Request form            |
| `/student/requests/[id]`  | Student (login)| The ticket tracker (PUBLIC timeline)      |

---

## Architecture Notes

- **NextAuth v5 (Credentials + JWT).** Config is split into
  `lib/auth.config.ts` (Edge-safe: no bcrypt/Prisma, used by `middleware.ts`) and
  `lib/auth.ts` (Node: adds the Credentials provider that verifies bcrypt hashes).
  Only the user id and global role are carried in the JWT; unit memberships are
  data (`Membership` rows) and are re-read from the database per request, so
  they never go stale in the token.
- **Middleware** protects all `/(app)/*` routes, redirects unauthenticated users
  to `/login`, sends non-admins away from `/admin/*`, and keeps students on
  `/student`.
- **Reads vs. writes.** Pages are server components that query Prisma directly;
  mutations go through the REST routes under `app/api/*`, each of which
  re-checks the session role. The routes are also fully usable as a standalone API.
- **Real-time channels & events** (`lib/realtime.ts`):
  - `unit-{unitId}` → `new-notice`
  - `admin-notices` → `readiness-updated`
  - `public-readiness` → `readiness-updated`
  - `notice-archived` is emitted to admin, dept and public channels on archive/cancel.
  All channels are public, so no Pusher auth endpoint is required.
- **Notifications.** The provided schema has no `Notification` model, so the bell
  derives its initial list server-side (recent notices for the user's units for
  staff; recent readiness updates for admins/leadership) and appends live Pusher
  events — one channel per membership unit. Unread state is
  tracked per-browser via `localStorage` ("Mark all as read" stores a timestamp).
- **shadcn/ui** components are committed under `components/ui/` (default style,
  slate base) so the project builds without running the interactive CLI. Add more
  with `npx shadcn@latest add <component>`.
- **Graceful degradation.** `lib/pusher-server.ts` and `lib/mailer.ts` no-op with
  a log line when their env vars are absent, so the app runs with only a database.

---

## Deploying to Vercel + Neon

1. Create a Neon Postgres database and copy its pooled connection string.
2. Import the repo into Vercel. Add all variables from `.env.example` in
   **Project → Settings → Environment Variables** (set `NEXTAUTH_URL` /
   `AUTH_SECRET` to your production values).
3. The `build` script runs `prisma generate` automatically. After the first
   deploy, push the schema and seed once from your machine against the production
   `DATABASE_URL`:
   ```bash
   npx prisma db push
   npx prisma db seed
   ```
4. *(Optional)* Create a Pusher app (matching `PUSHER_CLUSTER`) and add its keys
   to enable real-time in production.

---

## Project Scripts

| Script            | Action                                   |
| ----------------- | ---------------------------------------- |
| `npm run dev`     | Start the dev server                     |
| `npm run build`   | `prisma generate` + production build     |
| `npm run start`   | Start the production server              |
| `npm run lint`    | Run ESLint                               |
| `npm run db:push` | Push the Prisma schema to the database   |
| `npm run db:seed` | Seed the database                        |

---

## Tech Stack

Next.js 14 · React 18 · TypeScript (strict) · Tailwind CSS · shadcn/ui (Radix) ·
Prisma ORM · PostgreSQL · NextAuth.js v5 · Pusher Channels · Nodemailer ·
date-fns · lucide-react · next-themes.
