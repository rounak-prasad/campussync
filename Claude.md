# CampusSync — Phase 7: The Interoperable Accountability Layer

**What this phase does:** it executes a strategic decision, not just a feature list.
CampusSync will **not** try to become a full ERP (CampX already is one, and a solo/lean
project can't win on breadth). Instead it becomes the **accountability, governance, and
student-representation layer that sits *alongside* any campus ERP** — ingesting the
operational data it needs, reaching students on the channels they actually use, and
turning its unique accountability machinery into exportable accreditation evidence.

Four workstreams, in priority order: **(7a) integration**, **(7b) mobile/PWA**,
**(7c) multi-channel reach**, **(7d) accountability/IQAC evidence.** Integration leads
because it is the linchpin — it makes CampusSync complementary instead of competitive,
*and* it finally feeds the guardian/representative live data instead of hand-entered data.

Ship AI-affecting parts behind the existing `ENABLE_AI` switch; everything here is
otherwise deterministic.

---

## 0. What exists (recap)

CampusSync (Next.js/TS/Prisma/Postgres/NextAuth) now has: units + coordination graph +
`StudentProfile` (P1); ticketing + SLA + escalation + capability permissions with a
confidentiality wall (P2–P3); the guardian + institutional memory (`KnowledgeChunk`,
`HardshipFact`, `NoticeOutcome`, `AcademicCalendarEntry`, hybrid pre-publish impact pass)
(P4); the state-awareness clock + promulgation + the Representative (P5); rule deliberation
→ accountable adoption + two-tier student rule-awareness (P6). A pluggable email notifier
(`lib/mailer.ts`) and cron sweep pattern (`app/api/cron/run`) already exist.

The recurring weakness across all of it: **data freshness** — the guardian and
Representative are only as good as the roster/calendar/fee data entered into the system.
7a fixes that at the root.

---

## 1. Strategic principles for this phase

1. **Own governance; ingest operations.** CampusSync is the system of record for
   *accountability* data (units, rules, proposals, requests, hardships, guardian findings,
   audit). It is **not** the system of record for *operational* data (roster, fees,
   attendance, calendar) — it ingests those from the institution's existing ERP/SIS.
2. **One master per datum.** Ingested data is read-only inside CampusSync and
   provenance-tagged; editing happens in the source system. No two-master conflicts.
3. **Complement, don't compete.** Every integration point is built so CampusSync can run
   next to an incumbent ERP (including CampX) and add the accountability it lacks.
4. **Reach beats elegance.** A warning students never see is worthless. Mobile + SMS/WhatsApp
   are non-negotiable for tier-2/3 reach.
5. **Turn differentiators into evidence.** The guardian/representative/promulgation/audit
   data is exactly what NAAC/NBA want — package it for export.

---

## 2. Workstream 7a — The integration layer (the linchpin)

### 2.1 Schema

```prisma
model IntegrationSource {
  id          String   @id @default(cuid())
  name        String
  kind        String                       // "CSV" | "REST_PULL" | "WEBHOOK_PUSH" | "GOOGLE_SHEET" | "GENERIC_ERP"
  config      Json                         // endpoint, field mappings, auth ref (secret stored out of band)
  isActive    Boolean  @default(true)
  lastSyncedAt DateTime?
  status      String   @default("IDLE")    // "IDLE" | "SYNCING" | "ERROR"
  webhookSecret String?                     // for WEBHOOK_PUSH sources
  createdAt   DateTime @default(now())
  syncRuns    SyncRun[]
  refs        ExternalRef[]
}

model SyncRun {
  id              String   @id @default(cuid())
  sourceId        String
  entityType      String                    // "STUDENT" | "FEE" | "ATTENDANCE" | "CALENDAR" | "UNIT" | "STAFF"
  startedAt       DateTime @default(now())
  finishedAt      DateTime?
  status          String   @default("RUNNING") // "RUNNING" | "OK" | "PARTIAL" | "ERROR"
  recordsIngested Int      @default(0)
  errors          Json?
  source IntegrationSource @relation(fields: [sourceId], references: [id], onDelete: Cascade)
  @@index([sourceId])
}

model ExternalRef {                         // maps an external id ↔ an internal record (idempotency + provenance)
  id          String   @id @default(cuid())
  sourceId    String
  entityType  String
  externalId  String
  internalId  String
  raw         Json?                          // last raw snapshot
  lastSyncedAt DateTime @default(now())
  source IntegrationSource @relation(fields: [sourceId], references: [id], onDelete: Cascade)
  @@unique([sourceId, entityType, externalId])
  @@index([internalId])
}

model FeeRecord {                            // ingested operational data; read-only in CampusSync
  id         String   @id @default(cuid())
  studentId  String
  term       String
  amountDue  Float
  amountPaid Float    @default(0)
  dueDate    DateTime?
  status     String                          // "PAID" | "PARTIAL" | "DUE" | "OVERDUE"
  sourceId   String?                          // provenance
  syncedAt   DateTime @default(now())
  student User @relation("StudentFees", fields: [studentId], references: [id], onDelete: Cascade)
  @@index([studentId])
}

model AttendanceSummary {                    // lightweight, term-level; feeds cohort-state + the student's own view
  id         String   @id @default(cuid())
  studentId  String
  term       String
  percentage Float
  sourceId   String?
  syncedAt   DateTime @default(now())
  student User @relation("StudentAttendance", fields: [studentId], references: [id], onDelete: Cascade)
  @@unique([studentId, term])
}
```

Add back-relations on `User`. Calendar ingestion writes to the existing
`AcademicCalendarEntry`; roster ingestion upserts `StudentProfile`; staff/unit ingestion
upserts `Unit`/`Membership`.

### 2.2 The adapter pattern

```ts
type SourceKind = "CSV" | "REST_PULL" | "WEBHOOK_PUSH" | "GOOGLE_SHEET" | "GENERIC_ERP";
type EntityType = "STUDENT" | "FEE" | "ATTENDANCE" | "CALENDAR" | "UNIT" | "STAFF";

interface SourceAdapter {
  kind: SourceKind;
  // pull adapters fetch since the last sync; push adapters implement normalize() only
  fetch?(entity: EntityType, since?: Date): Promise<RawRecord[]>;
  normalize(entity: EntityType, raw: RawRecord): NormalizedEntity; // maps external → internal shape via config field-mappings
}
```

Ship **three generic adapters first** — CSV upload, REST pull (paginated, `since`-based),
and inbound webhook — plus a Google-Sheet adapter (common in small colleges). Vendor-specific
connectors (e.g. a native CampX adapter) come later, only on demand. A field-mapping config
on `IntegrationSource` keeps adapters generic instead of hard-coding each ERP's schema.

### 2.3 The sync engine

A `runSync(sourceId, entityType)` (invoked by the existing cron runner, or by a webhook):
fetch/receive → `normalize` → **upsert idempotently keyed on `ExternalRef`** → write the
internal record (read-only, `sourceId` provenance, `syncedAt`) → record a `SyncRun`. External
source wins for operational data; never overwrite governance data. Surface sync health in an
admin observability page.

### 2.4 Inbound + outbound APIs

- **Inbound:** `POST /api/integrations/[sourceId]/webhook` — verified by per-source
  `webhookSecret`, normalizes and upserts. Lets an ERP push events (fee paid, student added).
- **Outbound:** `GET /api/public/accountability/*` (API-key auth, read-only, **no confidential
  data**) — exposes grievance/SLA/audit metrics so an ERP or BI tool can consume CampusSync's
  accountability layer. This is what makes CampusSync a *component* others integrate, not an island.

### 2.5 Why this is the linchpin

Roster → `StudentProfile` (accurate cohorts, no manual entry — fixes onboarding *and*
freshness); calendar → `AcademicCalendarEntry` (the guardian's date checks become real);
fees → `FeeRecord` and attendance → `AttendanceSummary` (the Representative can finally say
"this cohort is mid-fee-cycle and low on attendance"). The AI layers stop being blind.

---

## 3. Workstream 7b — Mobile (PWA first, native deferred)

- Add a web-app **manifest** + **service worker** (offline shell + cached read views),
  making CampusSync installable on phones. Reuses the existing Next.js stack — no separate app.
- **Web Push** (VAPID) for notifications:

```prisma
model PushSubscription {
  id        String   @id @default(cuid())
  userId    String
  endpoint  String   @unique
  keys      Json
  createdAt DateTime @default(now())
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

- Mobile-first responsive pass on the **student portal** and the **high-frequency staff
  actions** (acknowledge, approve, resolve, deliberate). Native iOS/Android apps are
  explicitly deferred until adoption justifies them — PWA gets ~90% of the value at ~10% of the cost.

---

## 4. Workstream 7c — Multi-channel reach

Generalize `lib/mailer.ts` into a channel registry; each channel no-ops gracefully when its
keys are absent (mirror the existing graceful-degradation pattern):

```ts
type Channel = "IN_APP" | "EMAIL" | "PUSH" | "SMS" | "WHATSAPP";
interface ChannelAdapter { channel: Channel; send(to: Recipient, msg: Message): Promise<void>; }
```

```prisma
model NotificationPreference {
  id         String   @id @default(cuid())
  userId     String   @unique
  channels   String[]                       // opted-in channels
  quietStart Int?                            // hour 0–23
  quietEnd   Int?
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

Route by **importance, proportionally** (don't spam): high-stakes events — a new EFFECTIVE
rule that binds you, an SLA breach, a grievance status change, a notice targeting your cohort
— go to SMS/WhatsApp/Push; routine items stay in-app/email. Respect preferences and quiet
hours. This is the reach gap that makes promulgation and the Representative actually land with
students who don't read institutional email.

---

## 5. Workstream 7d — Accountability as accreditation evidence

A metrics service over data you already generate, exported as the compliance asset CampX's
OBE/NEP tooling *doesn't* cover:

- grievance resolution rate + median resolution time (per unit, per term);
- SLA-breach rate and escalation counts;
- **promulgation compliance** — % of student-binding rules announced with adequate lead time;
- guardian findings raised vs overridden, with the override log (who/why);
- hardship trends by cohort; notice readiness at deadline.

Expose as: an **IQAC export** (CSV + a generated PDF/Excel via the existing document skills)
and the §2.4 outbound API. New capability `accountability.export` (IQAC + LEADERSHIP). No
confidential data ever enters an export — the confidentiality wall extends here.

---

## 6. Permissions (additions)

| Capability | Granted to |
|---|---|
| `integration.manage` (configure sources, field mappings, secrets) | SUPER_ADMIN |
| `integration.view_sync` (sync health/observability) | SUPER_ADMIN, LEADERSHIP |
| `accountability.export` (IQAC evidence) | IQAC members, LEADERSHIP |

The outbound public API authenticates by scoped **API key**, independent of user capabilities,
and returns no confidential data.

---

## 7. Rollout

- **7a — integration** (`npx prisma db push` for the new models): CSV + REST + webhook
  adapters; map roster/calendar/fees/attendance; sync observability. Highest priority — it
  repositions the product *and* fixes data freshness in one move.
- **7b — PWA + push.**
- **7c — multi-channel (SMS/WhatsApp) + preferences.**
- **7d — IQAC export + outbound API.**

---

## 8. Out of scope & the honest limits

- **Deliberately NOT building:** LMS, exam-paper/evaluation engine, payment gateway,
  HR/payroll, transport/hostel operations. That is the breadth game we chose not to play.
- Vendor-specific connectors and native mobile apps are deferred until demand proves them.
- **Honest limits:** (1) integration only works if the institution's system of record can
  export data (API/CSV/sheet) — some legacy systems can't, and those colleges need the
  manual/CSV path as a fallback. (2) The layer strategy asks an institution to run CampusSync
  *alongside* its ERP; the sell is the accountability it gains, so the outbound value
  (§5 evidence, §2.4 API) must be visible early. (3) None of this overrides the standing truth
  of this project — the system makes the accountable path easy and the gaps visible; it cannot
  force an institution to route its decisions, rules, or data through it.

---

*Phase 7 commits CampusSync to what it is best at and stops pretending to be what CampX
already is. It becomes the interoperable accountability layer: it plugs into whatever runs the
campus, reaches students where they are, and hands management the one thing the big ERPs don't
— provable evidence that no decision harmed a student in the dark.*