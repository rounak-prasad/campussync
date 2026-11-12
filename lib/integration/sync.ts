import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";
import {
  getAdapter,
  type EntityType,
  type NormalizedEntity,
  type RawRecord,
  type SourceConfig,
  type SourceKind,
} from "@/lib/integration/adapters";

/**
 * Phase 7 §2.3 — the sync engine. fetch/receive → normalize → upsert
 * idempotently keyed on ExternalRef → write the internal record (read-only,
 * sourceId provenance, syncedAt) → record a SyncRun. The external source wins
 * for OPERATIONAL data (roster, fees, attendance, calendar); it NEVER touches
 * governance data (units' rules, proposals, requests, hardships, audit).
 */

// Casting helpers — ingested values arrive as strings (CSV) or JSON scalars.
const str = (v: unknown): string => (v == null ? "" : String(v)).trim();
const num = (v: unknown): number => {
  const n = Number(str(v).replace(/[, ]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const intOrNull = (v: unknown): number | null => {
  const s = str(v);
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isInteger(n) ? n : null;
};
const dateOrNull = (v: unknown): Date | null => {
  const s = str(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};
const bool = (v: unknown): boolean => /^(true|1|yes|y)$/i.test(str(v));

export interface SyncResult {
  runId: string;
  status: "OK" | "PARTIAL" | "ERROR";
  recordsIngested: number;
  errors: string[];
}

class SkipRecord extends Error {}

/** Resolve a student User id from a roll number or an email (locator order). */
async function resolveStudentId(n: NormalizedEntity): Promise<string> {
  const rollNo = str(n.rollNo);
  if (rollNo) {
    const profile = await prisma.studentProfile.findUnique({
      where: { rollNo },
      select: { userId: true },
    });
    if (profile) return profile.userId;
  }
  const email = str(n.email ?? n.studentEmail).toLowerCase();
  if (email) {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (user) return user.id;
  }
  throw new SkipRecord(`no student matched (rollNo=${rollNo || "—"}, email=${email || "—"})`);
}

async function unitIdFromCode(code: string): Promise<string | null> {
  if (!code) return null;
  const unit = await prisma.unit.findUnique({ where: { code }, select: { id: true } });
  return unit?.id ?? null;
}

// ---------------------------------------------------------------------------
// Per-entity writers. Each returns the internal record id (for ExternalRef).
// Operational records carry the sourceId provenance + a fresh syncedAt.
// ---------------------------------------------------------------------------

async function writeStudent(n: NormalizedEntity): Promise<string> {
  const email = str(n.email).toLowerCase();
  const rollNo = str(n.rollNo);
  if (!email || !rollNo) throw new SkipRecord("student needs email and rollNo");
  const branchUnitId = await unitIdFromCode(str(n.branchCode));
  if (!branchUnitId) throw new SkipRecord(`unknown branch code "${str(n.branchCode)}"`);

  // Upsert the login (placeholder password — ingested users sign in via the
  // institution's own flow / reset; never a usable secret).
  const placeholder = await bcrypt.hash(`ext:${rollNo}:${Date.now()}`, 10);
  // Roster supplies phone (PII); verification stays with the OTP flow, so we
  // never set phoneVerified here.
  const phone = str(n.phone) || undefined;
  // Roles are governance data: an ingested roster row must never turn an
  // existing staff / leadership / admin account into a student.
  const existing = await prisma.user.findUnique({ where: { email }, select: { role: true } });
  if (existing && existing.role !== "STUDENT") {
    throw new SkipRecord(`"${email}" belongs to a non-student account; roster row ignored`);
  }
  const user = await prisma.user.upsert({
    where: { email },
    update: { name: str(n.name) || undefined, phone },
    create: { email, name: str(n.name) || rollNo, password: placeholder, role: "STUDENT", phone: phone ?? null },
    select: { id: true },
  });

  const profileData = {
    rollNo,
    branchUnitId,
    batchYear: intOrNull(n.batchYear) ?? new Date().getFullYear(),
    currentSemester: intOrNull(n.currentSemester) ?? 1,
    section: str(n.section) || null,
    isHosteller: bool(n.isHosteller),
    homeState: str(n.homeState) || null,
  };
  await prisma.studentProfile.upsert({
    where: { userId: user.id },
    update: profileData,
    create: { userId: user.id, ...profileData },
  });
  return user.id;
}

async function writeFee(n: NormalizedEntity, sourceId: string, refInternalId?: string): Promise<string> {
  const studentId = await resolveStudentId(n);
  const data = {
    studentId,
    term: str(n.term) || "—",
    amountDue: num(n.amountDue),
    amountPaid: num(n.amountPaid),
    dueDate: dateOrNull(n.dueDate),
    status: str(n.status).toUpperCase() || "DUE",
    sourceId,
    syncedAt: new Date(),
  };
  if (refInternalId) {
    const updated = await prisma.feeRecord
      .update({ where: { id: refInternalId }, data })
      .catch(() => null);
    if (updated) return updated.id;
  }
  const created = await prisma.feeRecord.create({ data, select: { id: true } });
  return created.id;
}

async function writeAttendance(n: NormalizedEntity, sourceId: string): Promise<string> {
  const studentId = await resolveStudentId(n);
  const term = str(n.term) || "—";
  const rec = await prisma.attendanceSummary.upsert({
    where: { studentId_term: { studentId, term } },
    update: { percentage: num(n.percentage), sourceId, syncedAt: new Date() },
    create: { studentId, term, percentage: num(n.percentage), sourceId },
    select: { id: true },
  });
  return rec.id;
}

async function writeCalendar(n: NormalizedEntity, refInternalId?: string): Promise<string> {
  const startDate = dateOrNull(n.startDate);
  const endDate = dateOrNull(n.endDate) ?? startDate;
  if (!startDate || !endDate) throw new SkipRecord("calendar entry needs startDate/endDate");
  const data = {
    branchUnitId: (await unitIdFromCode(str(n.branchCode))) ?? null,
    semester: intOrNull(n.semester),
    kind: str(n.kind).toUpperCase() || "EVENT",
    title: str(n.title) || "Untitled",
    startDate,
    endDate,
  };
  if (refInternalId) {
    const updated = await prisma.academicCalendarEntry
      .update({ where: { id: refInternalId }, data })
      .catch(() => null);
    if (updated) return updated.id;
  }
  const created = await prisma.academicCalendarEntry.create({ data, select: { id: true } });
  return created.id;
}

async function writeUnit(n: NormalizedEntity): Promise<string> {
  const code = str(n.code).toUpperCase();
  if (!code) throw new SkipRecord("unit needs a code");
  const validTypes = ["ACADEMIC", "ADMIN_OFFICE", "SUPPORT_SERVICE", "STATUTORY_COMMITTEE"];
  const type = validTypes.includes(str(n.type).toUpperCase()) ? str(n.type).toUpperCase() : "ACADEMIC";
  const parentId = await unitIdFromCode(str(n.parentCode).toUpperCase());
  const unit = await prisma.unit.upsert({
    where: { code },
    update: { name: str(n.name) || undefined, email: str(n.email) || null, parentId },
    create: { code, name: str(n.name) || code, type: type as never, email: str(n.email) || null, parentId },
    select: { id: true },
  });
  return unit.id;
}

async function writeStaff(n: NormalizedEntity): Promise<string> {
  const email = str(n.email).toLowerCase();
  if (!email) throw new SkipRecord("staff needs an email");
  const placeholder = await bcrypt.hash(`ext:${email}:${Date.now()}`, 10);
  // Roster supplies phone (PII); verification stays with the OTP flow.
  const phone = str(n.phone) || undefined;
  const user = await prisma.user.upsert({
    where: { email },
    update: { name: str(n.name) || undefined, phone },
    create: { email, name: str(n.name) || email, password: placeholder, role: "STAFF", phone: phone ?? null },
    select: { id: true },
  });
  const unitId = await unitIdFromCode(str(n.unitCode).toUpperCase());
  if (unitId) {
    const roles = ["HEAD", "DEPUTY", "STAFF", "MEMBER"];
    const role = roles.includes(str(n.unitRole).toUpperCase()) ? str(n.unitRole).toUpperCase() : "STAFF";
    await prisma.membership.upsert({
      where: { userId_unitId: { userId: user.id, unitId } },
      update: { title: str(n.title) || null },
      create: { userId: user.id, unitId, role: role as never, title: str(n.title) || null },
    });
  }
  return user.id;
}

async function writeEntity(
  entity: EntityType,
  n: NormalizedEntity,
  sourceId: string,
  refInternalId?: string
): Promise<string> {
  switch (entity) {
    case "STUDENT": return writeStudent(n);
    case "FEE": return writeFee(n, sourceId, refInternalId);
    case "ATTENDANCE": return writeAttendance(n, sourceId);
    case "CALENDAR": return writeCalendar(n, refInternalId);
    case "UNIT": return writeUnit(n);
    case "STAFF": return writeStaff(n);
    default: throw new SkipRecord(`unsupported entity ${entity}`);
  }
}

// ---------------------------------------------------------------------------
// The engine. `records` is supplied for push sources (CSV upload, webhook);
// pull sources (REST/Sheet) fetch since the last successful sync.
// ---------------------------------------------------------------------------

export async function runSync(
  sourceId: string,
  entityType: EntityType,
  opts: { records?: RawRecord[] } = {}
): Promise<SyncResult> {
  const source = await prisma.integrationSource.findUnique({ where: { id: sourceId } });
  if (!source) throw new Error("Integration source not found");

  const config = (source.config ?? {}) as SourceConfig;
  const adapter = getAdapter(source.kind as SourceKind, config);

  const run = await prisma.syncRun.create({
    data: { sourceId, entityType, status: "RUNNING" },
    select: { id: true },
  });
  await prisma.integrationSource.update({ where: { id: sourceId }, data: { status: "SYNCING" } });

  const errors: string[] = [];
  let ingested = 0;

  try {
    let raws = opts.records;
    if (!raws) {
      if (!adapter.fetch) throw new Error(`${source.kind} source requires pushed records`);
      raws = await adapter.fetch(entityType, source.lastSyncedAt ?? undefined);
    }

    for (const raw of raws) {
      try {
        const normalized = adapter.normalize(entityType, raw);
        if (!normalized.externalId) throw new SkipRecord("missing external id");

        // Idempotency + provenance: look up the existing mapping for this row.
        const existing = await prisma.externalRef.findUnique({
          where: {
            sourceId_entityType_externalId: { sourceId, entityType, externalId: normalized.externalId },
          },
          select: { id: true, internalId: true },
        });

        const internalId = await writeEntity(entityType, normalized, sourceId, existing?.internalId);

        await prisma.externalRef.upsert({
          where: {
            sourceId_entityType_externalId: { sourceId, entityType, externalId: normalized.externalId },
          },
          update: { internalId, raw: raw as object, lastSyncedAt: new Date() },
          create: { sourceId, entityType, externalId: normalized.externalId, internalId, raw: raw as object },
        });
        ingested++;
      } catch (err) {
        const msg = err instanceof SkipRecord ? err.message : `${(err as Error).message}`;
        errors.push(msg);
      }
    }

    const status: SyncResult["status"] = errors.length === 0 ? "OK" : ingested > 0 ? "PARTIAL" : "ERROR";
    await prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status,
        finishedAt: new Date(),
        recordsIngested: ingested,
        errors: errors.length ? errors.slice(0, 100) : undefined,
      },
    });
    await prisma.integrationSource.update({
      where: { id: sourceId },
      data: { status: status === "ERROR" ? "ERROR" : "IDLE", lastSyncedAt: new Date() },
    });
    return { runId: run.id, status, recordsIngested: ingested, errors };
  } catch (err) {
    const msg = (err as Error).message;
    await prisma.syncRun.update({
      where: { id: run.id },
      data: { status: "ERROR", finishedAt: new Date(), recordsIngested: ingested, errors: [msg] },
    });
    await prisma.integrationSource.update({ where: { id: sourceId }, data: { status: "ERROR" } });
    return { runId: run.id, status: "ERROR", recordsIngested: ingested, errors: [msg] };
  }
}
