import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPermissionUser } from "@/lib/permissions";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { notify, notifyMany } from "@/lib/notify";
import {
  computeDofpRoutingPlan,
  enforceDofpCompliance,
} from "@/lib/algorithms/governance-workflow";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getPermissionUser();
  if (!user || user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureWorkspaceTables();
  const todayIso = new Date().toISOString().slice(0, 10);
  const incomingDelegations = await prisma.staffLeaveDelegation
    .findMany({
      where: {
        delegateUserId: user.id,
        isActive: true,
        autoDelegateFiles: true,
        fromDate: { lte: todayIso },
        toDate: { gte: todayIso },
      },
    })
    .catch(() => []);

  const delegatedUnitIds = new Set(
    incomingDelegations.map((d) => d.unitId).filter((x): x is string => !!x)
  );
  const delegatedUnitCodes = new Set(
    incomingDelegations.map((d) => d.unitCode.toUpperCase())
  );

  const myUnitIds = new Set(user.memberships.map((m) => m.unitId));
  const isOversight = user.role === "SUPER_ADMIN" || user.role === "LEADERSHIP";

  const [files, units] = await Promise.all([
    prisma.officialFile.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        originUnit: { select: { id: true, code: true, name: true } },
        steps: {
          orderBy: { stepOrder: "asc" },
          include: { unit: { select: { id: true, code: true, name: true } } },
        },
      },
    }),
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { code: "asc" }],
      select: { id: true, code: true, name: true, type: true },
    }),
  ]);

  const serialized = files.map((f) => {
    const activeStep = f.steps.find((s) => s.status === "PENDING") || null;
    const isDelegatedStep =
      !!activeStep &&
      (delegatedUnitIds.has(activeStep.unitId) ||
        delegatedUnitCodes.has(activeStep.unit.code.toUpperCase()));
    const canSignActive =
      f.status === "IN_REVIEW" &&
      !!activeStep &&
      (isOversight || myUnitIds.has(activeStep.unitId) || isDelegatedStep);
    const canResubmit =
      f.status === "RETURNED" &&
      (f.raisedById === user.id || myUnitIds.has(f.originUnitId) || isOversight);

    return {
      id: f.id,
      fileNo: f.fileNo,
      title: f.title,
      category: f.category,
      subject: f.subject,
      noteBody: f.noteBody,
      amountInr: f.amountInr,
      dofpTier: f.dofpTier,
      autoRoutedReason: f.autoRoutedReason,
      isDelegatedStep,
      originUnit: f.originUnit,
      raisedByName: f.raisedByName,
      priority: f.priority,
      status: f.status,
      currentStepOrder: f.currentStepOrder,
      qrVerifyCode: f.qrVerifyCode,
      finalSanctionNo: f.finalSanctionNo,
      completedAt: f.completedAt?.toISOString() ?? null,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
      canSignActive,
      canResubmit,
      activeStepId: activeStep?.id ?? null,
      steps: f.steps.map((s) => ({
        id: s.id,
        stepOrder: s.stepOrder,
        unitId: s.unitId,
        unitCode: s.unit.code,
        unitName: s.unit.name,
        deskLabel: s.deskLabel,
        status: s.status,
        actedByName: s.actedByName,
        remarks: s.remarks,
        signatureStamp: s.signatureStamp,
        actedAt: s.actedAt?.toISOString() ?? null,
        dueAt: s.dueAt?.toISOString() ?? null,
      })),
    };
  });

  return NextResponse.json({
    files: serialized,
    units,
    myUnits: user.memberships.map((m) => ({
      unitId: m.unitId,
      code: m.code,
      role: m.role,
    })),
    viewerName: user.name || "University Officer",
  });
}

export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user || user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureWorkspaceTables();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "createFile");
  const actorName = user.name || "University Officer";
  const isOversight = user.role === "SUPER_ADMIN" || user.role === "LEADERSHIP";

  // 0. Preview statutory Delegation of Financial Powers (DoFP / GFR) route
  if (action === "previewDofp") {
    const allUnits = await prisma.unit.findMany({ where: { isActive: true }, select: { code: true } });
    const plan = computeDofpRoutingPlan({
      category: String(body.category || "BUDGET_APPROVAL"),
      amountInr: body.amountInr ? Number(body.amountInr) : 0,
      originUnitCode: user.memberships[0]?.code,
      availableUnitCodes: new Set(allUnits.map((u) => u.code.toUpperCase())),
    });
    return NextResponse.json({ plan });
  }

  // 1. Create & Route a New Multi-Department Green-Sheet File
  if (action === "createFile") {
    const title = String(body.title || "").trim();
    const subject = String(body.subject || title).trim();
    const noteBody = String(body.noteBody || "").trim();
    if (!title || !noteBody) {
      return NextResponse.json(
        { error: "File title and note-sheet body are required." },
        { status: 400 }
      );
    }

    const allUnits = await prisma.unit.findMany({ where: { isActive: true } });
    const unitByCode = new Map(allUnits.map((u) => [u.code.toUpperCase(), u]));
    const unitById = new Map(allUnits.map((u) => [u.id, u]));

    const originUnitId =
      (body.originUnitId && unitById.has(String(body.originUnitId))
        ? String(body.originUnitId)
        : user.memberships[0]?.unitId) ||
      allUnits[0]?.id;

    if (!originUnitId) {
      return NextResponse.json({ error: "No active units configured." }, { status: 400 });
    }

    const amountInr =
      body.amountInr !== undefined && body.amountInr !== "" && Number(body.amountInr) > 0
        ? Number(body.amountInr)
        : null;

    const rawSteps: { unitCode?: string; unitId?: string; deskLabel?: string }[] =
      Array.isArray(body.steps) && body.steps.length > 0 ? body.steps : [];

    // Enforce Delegation of Financial Powers (DoFP / GFR) statutory desks!
    const dofpChecked = enforceDofpCompliance({
      submittedSteps: rawSteps.map((s) => ({
        unitCode:
          s.unitCode ||
          (s.unitId ? unitById.get(s.unitId)?.code : undefined) ||
          "REG",
        deskLabel: s.deskLabel,
      })),
      category: String(body.category || "BUDGET_APPROVAL"),
      amountInr,
      originUnitCode: unitById.get(originUnitId)?.code,
      availableUnitCodes: new Set(allUnits.map((u) => u.code.toUpperCase())),
    });

    const resolvedSteps: {
      unitId: string;
      unitCode: string;
      deskLabel: string;
      slaHours: number;
    }[] = [];
    for (let i = 0; i < dofpChecked.finalSteps.length; i++) {
      const st = dofpChecked.finalSteps[i];
      const u =
        unitByCode.get(st.unitCode.toUpperCase()) ||
        unitByCode.get("REG") ||
        allUnits[0];
      if (!u) continue;
      resolvedSteps.push({
        unitId: u.id,
        unitCode: u.code,
        deskLabel: st.deskLabel?.trim() || `Step ${i + 1}: ${u.name} (${u.code})`,
        slaHours: st.slaHours || 24,
      });
    }

    const count = await prisma.officialFile.count();
    const seq = String(count + 1).padStart(4, "0");
    const fileNo = `FILE-CGU-2026-${seq}`;
    const qrVerifyCode = `CGU-GS-${seq}-${Math.floor(100 + Math.random() * 899)}`;

    let cumulativeHours = 0;
    const created = await prisma.officialFile.create({
      data: {
        fileNo,
        title,
        category: String(body.category || "BUDGET_APPROVAL"),
        subject,
        noteBody,
        amountInr,
        originUnitId,
        raisedById: user.id,
        raisedByName: actorName,
        priority: body.priority === "URGENT" ? "URGENT" : "NORMAL",
        status: "IN_REVIEW",
        dofpTier: dofpChecked.dofpTier,
        autoRoutedReason: dofpChecked.autoRoutedReason,
        currentStepOrder: 1,
        qrVerifyCode,
        steps: {
          create: resolvedSteps.map((s, idx) => {
            cumulativeHours += body.priority === "URGENT" ? Math.max(12, Math.round(s.slaHours / 2)) : s.slaHours;
            return {
              stepOrder: idx + 1,
              unitId: s.unitId,
              deskLabel: `${idx + 1}. ${s.deskLabel.replace(/^\d+\.\s*/, "")}`,
              status: idx === 0 ? "PENDING" : "WAITING",
              dueAt: new Date(Date.now() + cumulativeHours * 3600_000),
            };
          }),
        },
      },
    });

    // Notify first desk members
    if (resolvedSteps[0]) {
      const firstMembers = await prisma.membership.findMany({
        where: { unitId: resolvedSteps[0].unitId, userId: { not: user.id } },
        select: { userId: true },
      });
      await notifyMany(
        firstMembers.map((m) => m.userId),
        {
          kind: "FILE",
          title: `New Green-Sheet File ${fileNo}: ${title}`,
          body: `${actorName} initiated "${title}"${
            amountInr ? ` (₹${amountInr.toLocaleString("en-IN")})` : ""
          }. Waiting at ${resolvedSteps[0].deskLabel}.`,
          url: `/dashboard/files?open=${created.id}`,
          unitCode: resolvedSteps[0].unitCode,
        },
        body.priority === "URGENT" ? "HIGH" : "ROUTINE"
      ).catch(() => {});
    }

    return NextResponse.json({ fileNo, id: created.id }, { status: 201 });
  }

  // 2. Decide Active Desk Step (APPROVE & FORWARD | RETURN | REJECT)
  if (action === "decideStep") {
    const fileId = String(body.fileId || "");
    const decision = String(body.decision || "APPROVED"); // APPROVED | RETURNED | REJECTED
    const remarks = String(body.remarks || "").trim();

    const file = await prisma.officialFile.findUnique({
      where: { id: fileId },
      include: {
        steps: {
          orderBy: { stepOrder: "asc" },
          include: { unit: true },
        },
      },
    });
    if (!file) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    const activeStep = file.steps.find((s) => s.status === "PENDING");
    if (!activeStep) {
      return NextResponse.json({ error: "No active pending step on this file." }, { status: 400 });
    }

    const myUnitIds = new Set(user.memberships.map((m) => m.unitId));
    const todayIso = new Date().toISOString().slice(0, 10);
    const activeDel = await prisma.staffLeaveDelegation
      .findFirst({
        where: {
          delegateUserId: user.id,
          isActive: true,
          autoDelegateFiles: true,
          fromDate: { lte: todayIso },
          toDate: { gte: todayIso },
          OR: [{ unitId: activeStep.unitId }, { unitCode: activeStep.unit.code }],
        },
      })
      .catch(() => null);

    if (!isOversight && !myUnitIds.has(activeStep.unitId) && !activeDel) {
      return NextResponse.json(
        { error: `Only ${activeStep.unit.code}, an active Acting-Charge Delegate, or Leadership can sign this step.` },
        { status: 403 }
      );
    }

    const signerDisplay = activeDel
      ? `${actorName} [PP / Acting Charge for ${activeDel.staffName}]`
      : actorName;

    const stamp = `${
      decision === "APPROVED" ? "E-SIGNED" : decision
    } · ${signerDisplay} (${activeStep.unit.code}) · ${new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })}`;

    await prisma.officialFileStep.update({
      where: { id: activeStep.id },
      data: {
        status: decision,
        actedByName: actorName,
        remarks:
          remarks ||
          (decision === "APPROVED"
            ? "Verified & concurred."
            : "Returned for clarification."),
        signatureStamp: stamp,
        actedAt: new Date(),
      },
    });

    if (decision === "RETURNED" || decision === "REJECTED") {
      await prisma.officialFile.update({
        where: { id: fileId },
        data: { status: decision },
      });
      await notify(
        file.raisedById,
        {
          kind: "FILE",
          title: `File ${file.fileNo} ${decision === "RETURNED" ? "Returned for Clarification" : "Declined"}`,
          body: `${actorName} (${activeStep.unit.code}): "${remarks || "Please review remarks on Green-Sheet."}"`,
          url: `/dashboard/files?open=${file.id}`,
          unitCode: activeStep.unit.code,
        },
        "HIGH"
      ).catch(() => {});

      return NextResponse.json({ status: decision });
    }

    const nextStep = file.steps.find((s) => s.stepOrder > activeStep.stepOrder);
    if (nextStep) {
      await Promise.all([
        prisma.officialFileStep.update({
          where: { id: nextStep.id },
          data: { status: "PENDING" },
        }),
        prisma.officialFile.update({
          where: { id: fileId },
          data: { currentStepOrder: nextStep.stepOrder },
        }),
      ]);

      const nextMembers = await prisma.membership.findMany({
        where: { unitId: nextStep.unitId },
        select: { userId: true },
      });
      await notifyMany(
        nextMembers.map((m) => m.userId),
        {
          kind: "FILE",
          title: `File ${file.fileNo} Forwarded to ${nextStep.unit.code}`,
          body: `${actorName} (${activeStep.unit.code}) signed "${file.title}". Awaiting ${nextStep.deskLabel}.`,
          url: `/dashboard/files?open=${file.id}`,
          unitCode: nextStep.unit.code,
        },
        "HIGH"
      ).catch(() => {});

      return NextResponse.json({
        status: "IN_REVIEW",
        nextDesk: nextStep.deskLabel,
      });
    }

    const sanctionNo = `SANC-CGU-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    await prisma.officialFile.update({
      where: { id: fileId },
      data: {
        status: "APPROVED",
        finalSanctionNo: sanctionNo,
        completedAt: new Date(),
      },
    });
    await notify(
      file.raisedById,
      {
        kind: "FILE",
        title: `Official Sanction Issued (${sanctionNo}) for ${file.fileNo}`,
        body: `All departments have e-signed "${file.title}". Your printable QR Green-Sheet Order is ready.`,
        url: `/dashboard/files?open=${file.id}`,
        unitCode: activeStep.unit.code,
      },
      "HIGH"
    ).catch(() => {});

    return NextResponse.json({
      status: "APPROVED",
      finalSanctionNo: sanctionNo,
    });
  }

  // 3. Resubmit a Returned File after adding clarification note
  if (action === "resubmitFile") {
    const fileId = String(body.fileId || "");
    const addendum = String(body.addendum || "").trim();
    const file = await prisma.officialFile.findUnique({
      where: { id: fileId },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
    if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });

    const returnedStep =
      file.steps.find((s) => s.status === "RETURNED") || file.steps[0];
    if (returnedStep) {
      await prisma.officialFileStep.update({
        where: { id: returnedStep.id },
        data: {
          status: "PENDING",
          remarks: `Resubmitted by ${actorName}: ${addendum || "Clarification attached in note."}`,
        },
      });
    }
    await prisma.officialFile.update({
      where: { id: fileId },
      data: {
        status: "IN_REVIEW",
        noteBody: addendum
          ? `${file.noteBody}\n\n[Clarification Note — ${actorName}]: ${addendum}`
          : file.noteBody,
      },
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
