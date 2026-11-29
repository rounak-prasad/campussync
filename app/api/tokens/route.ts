import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOpsViewer, unauthorized, forbidden } from "@/lib/ops-auth";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { notify } from "@/lib/notify";
import {
  classifyCounterTokenRequest,
  priorityLaneWeight,
} from "@/lib/algorithms/campus-intelligence";

export const dynamic = "force-dynamic";

const OFFICE_UNITS: Record<string, string> = {
  ACCT: "Accounts & Finance",
  REG: "Registrar / Certificates",
  EXAM: "Examination Cell (CoE)",
  LIB: "Central Library",
  HOSTB: "Hostel Administration",
};

/**
 * Computes live M/M/c Priority-Ordered Queue Positions and EWMA Estimated Wait Minutes (EWT)
 * per desk window so students and clerks see accurate wait times.
 */
function enrichTokensWithQueueAnalytics<
  T extends {
    id: string;
    unitCode: string;
    deskCounter: string;
    status: string;
    priorityLane?: string;
    serviceCategory?: string;
    estimatedWaitMins?: number;
    calledAt: Date | null;
    completedAt: Date | null;
    createdAt: Date;
  }
>(rawTokens: T[]) {
  // Compute observed EWMA service duration per unit (fallback 5 mins)
  const avgServiceByUnit = new Map<string, number>();
  for (const t of rawTokens) {
    if (t.calledAt && t.completedAt) {
      const actualMins = Math.min(
        20,
        Math.max(2, (t.completedAt.getTime() - t.calledAt.getTime()) / 60_000)
      );
      const prev = avgServiceByUnit.get(t.unitCode) ?? 5;
      avgServiceByUnit.set(t.unitCode, Number((0.6 * prev + 0.4 * actualMins).toFixed(1)));
    }
  }

  // Sort: SERVING first, then WAITING by Priority Lane (EXAM_EMERGENCY > MEDICAL > OUTSTATION > REGULAR) then FIFO, then COMPLETED
  const statusRank = (s: string) =>
    s === "SERVING" ? 0 : s === "WAITING" ? 1 : s === "SKIPPED" ? 2 : 3;

  const sorted = [...rawTokens].sort((a, b) => {
    const sr = statusRank(a.status) - statusRank(b.status);
    if (sr !== 0) return sr;
    if (a.status === "WAITING") {
      const pr =
        priorityLaneWeight(a.priorityLane || "REGULAR") -
        priorityLaneWeight(b.priorityLane || "REGULAR");
      if (pr !== 0) return pr;
    }
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  // Accumulate live EWT per (unitCode, deskCounter)
  const windowWaitAccum = new Map<string, number>();
  const windowPosAccum = new Map<string, number>();

  for (const t of sorted) {
    if (t.status === "SERVING") {
      const wKey = `${t.unitCode}__${t.deskCounter}`;
      windowWaitAccum.set(wKey, 3); // ~3 mins remaining for active window customer
    }
  }

  return sorted.map((t) => {
    const wKey = `${t.unitCode}__${t.deskCounter}`;
    const serviceDur =
      t.estimatedWaitMins || Math.round(avgServiceByUnit.get(t.unitCode) || 5);

    if (t.status === "WAITING") {
      const pos = (windowPosAccum.get(wKey) || 0) + 1;
      const ewt = (windowWaitAccum.get(wKey) || 0) + (pos === 1 ? 2 : 0);
      windowPosAccum.set(wKey, pos);
      windowWaitAccum.set(wKey, ewt + serviceDur);
      return {
        ...t,
        queuePosition: pos,
        liveEstimatedWaitMins: Math.max(2, Math.round(ewt || serviceDur)),
        createdAt: t.createdAt.toISOString(),
      };
    }

    return {
      ...t,
      queuePosition: t.status === "SERVING" ? 0 : null,
      liveEstimatedWaitMins: t.status === "SERVING" ? 0 : null,
      createdAt: t.createdAt.toISOString(),
    };
  });
}

export async function GET() {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();

  await ensureWorkspaceTables();

  const allRecent = await prisma.counterToken.findMany({
    orderBy: { createdAt: "asc" },
    take: 80,
  });

  const enrichedAll = enrichTokensWithQueueAnalytics(allRecent);

  if (viewer.isStudent) {
    const myTokens = enrichedAll.filter(
      (t) =>
        t.studentId === viewer.id ||
        (viewer.rollNo && t.rollNo === viewer.rollNo)
    );
    return NextResponse.json({
      tokens: myTokens,
      offices: OFFICE_UNITS,
    });
  }

  const unitCodes = Array.from(viewer.unitCodes);
  const visible =
    viewer.isOversight || unitCodes.length === 0
      ? enrichedAll
      : enrichedAll.filter((t) => unitCodes.includes(t.unitCode));

  return NextResponse.json({
    tokens: visible,
    offices: OFFICE_UNITS,
  });
}

export async function POST(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();

  await ensureWorkspaceTables();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "bookToken");
  const actorName = viewer.name || viewer.email || "University Member";

  // 1. Student (or desk clerk) books a Smart M/M/c Load-Balanced Office Window Token
  if (action === "bookToken") {
    const unitCode = String(body.unitCode || "REG").toUpperCase();
    const purpose = String(
      body.purpose || "Document Verification / Fee Receipt Assistance"
    ).trim();
    const slotWindow = String(body.slotWindow || "11:00 AM - 11:30 AM").trim();

    let rollNo = viewer.rollNo || String(body.rollNo || "2301020001").trim();
    let studentName = actorName;
    let branchCode = "CSE";
    let studentId = viewer.id;

    const sp = await prisma.studentProfile
      .findUnique({
        where: { rollNo },
        include: { user: true, branch: true },
      })
      .catch(() => null);
    if (sp) {
      rollNo = sp.rollNo;
      studentName = sp.user.name;
      branchCode = sp.branch.code;
      studentId = sp.userId;
    }

    // Compute active window loads for M/M/c least-loaded window assignment
    const activeUnitTokens = await prisma.counterToken.findMany({
      where: { unitCode, status: { in: ["WAITING", "SERVING"] } },
    });
    const activeWindowLoads = new Map<string, number>();
    for (const at of activeUnitTokens) {
      activeWindowLoads.set(
        at.deskCounter,
        (activeWindowLoads.get(at.deskCounter) || 0) + (at.estimatedWaitMins || 5)
      );
    }

    const smart = classifyCounterTokenRequest({
      unitCode,
      purpose,
      requestedPriority: body.priorityLane ? String(body.priorityLane) : undefined,
      activeWindowLoads,
    });

    const seq = Math.floor(100 + Math.random() * 899);
    const tokenNo = `${unitCode}-${smart.priorityLane === "REGULAR" ? "T" : "P"}${seq}`;
    const created = await prisma.counterToken.create({
      data: {
        tokenNo,
        unitCode,
        unitName: OFFICE_UNITS[unitCode] || unitCode,
        studentId,
        rollNo,
        studentName,
        branchCode,
        purpose,
        slotWindow,
        priorityLane: smart.priorityLane,
        serviceCategory: smart.serviceCategory,
        estimatedWaitMins: smart.baseServiceMins,
        status: "WAITING",
        deskCounter: smart.recommendedWindow,
      },
    });

    return NextResponse.json({ token: created }, { status: 201 });
  }

  // Staff-only actions below
  if (viewer.isStudent) return forbidden();

  // 2. 1-Click Smart Priority Queue Caller (automatically calls highest-priority waiting token)
  if (action === "callNextSmartToken") {
    const unitCodes = Array.from(viewer.unitCodes);
    const waiting = await prisma.counterToken.findMany({
      where: {
        status: "WAITING",
        ...(viewer.isOversight || unitCodes.length === 0
          ? {}
          : { unitCode: { in: unitCodes } }),
      },
      orderBy: { createdAt: "asc" },
    });
    if (waiting.length === 0) {
      return NextResponse.json({ error: "No waiting tokens in queue." }, { status: 400 });
    }
    waiting.sort(
      (a, b) =>
        priorityLaneWeight(a.priorityLane) - priorityLaneWeight(b.priorityLane) ||
        a.createdAt.getTime() - b.createdAt.getTime()
    );
    const nextTok = waiting[0];
    const updated = await prisma.counterToken.update({
      where: { id: nextTok.id },
      data: {
        status: "SERVING",
        handledByName: actorName,
        calledAt: new Date(),
      },
    });

    if (nextTok.studentId) {
      await notify(
        nextTok.studentId,
        {
          kind: "CLEARANCE",
          title: `🔔 Priority Call: Token ${nextTok.tokenNo} at ${updated.deskCounter}!`,
          body: `Please proceed to ${updated.unitName} (${updated.deskCounter}).`,
          url: "/student",
          unitCode: nextTok.unitCode,
        },
        "HIGH"
      ).catch(() => {});
    }

    return NextResponse.json({ token: updated });
  }

  // 3. Staff calls or completes a specific Queue Token
  if (action === "updateTokenStatus") {
    const id = String(body.id || "");
    const status = String(body.status || "SERVING");
    const deskCounter = body.deskCounter ? String(body.deskCounter).trim() : undefined;

    const tok = await prisma.counterToken.findUnique({ where: { id } });
    if (!tok) return NextResponse.json({ error: "Token not found." }, { status: 404 });

    if (!viewer.isOversight && viewer.unitCodes.size > 0 && !viewer.unitCodes.has(tok.unitCode)) {
      return forbidden(`Only ${tok.unitCode} staff can manage this window queue.`);
    }

    const updated = await prisma.counterToken.update({
      where: { id },
      data: {
        status,
        handledByName: actorName,
        ...(deskCounter ? { deskCounter } : {}),
        ...(status === "SERVING" ? { calledAt: new Date() } : {}),
        ...(status === "COMPLETED" ? { completedAt: new Date() } : {}),
      },
    });

    if (status === "SERVING" && tok.studentId) {
      await notify(
        tok.studentId,
        {
          kind: "CLEARANCE",
          title: `🔔 Your Token ${tok.tokenNo} is Being Served Now!`,
          body: `Please proceed to ${updated.unitName} (${updated.deskCounter}).`,
          url: "/student",
          unitCode: tok.unitCode,
        },
        "HIGH"
      ).catch(() => {});
    }

    return NextResponse.json({ token: updated });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
