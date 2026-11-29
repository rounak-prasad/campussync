import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPermissionUser, can } from "@/lib/permissions";
import { getOpsViewer, canOpsUnit } from "@/lib/ops-auth";
import { notify, notifyMany } from "@/lib/notify";
import { logActivity } from "@/lib/activity";
import { triggerPusher } from "@/lib/pusher-server";
import { channels, events } from "@/lib/realtime";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";

export const dynamic = "force-dynamic";

export async function GET() {
  const [pUser, viewer] = await Promise.all([
    getPermissionUser(),
    getOpsViewer(),
  ]);
  if (!pUser || !viewer || viewer.isStudent) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureWorkspaceTables();
  const peers = await prisma.user.findMany({
    where: { role: { in: ["STAFF", "LEADERSHIP", "SUPER_ADMIN"] }, id: { not: pUser.id } },
    select: {
      id: true,
      name: true,
      email: true,
      memberships: { include: { unit: { select: { code: true } } } },
    },
    orderBy: { name: "asc" },
    take: 40,
  });
  return NextResponse.json({
    peers: peers.map((p) => ({
      id: p.id,
      name: p.name,
      unitCodes: p.memberships.map((m) => m.unit.code),
    })),
  });
}

export async function POST(req: Request) {
  const [pUser, viewer] = await Promise.all([
    getPermissionUser(),
    getOpsViewer(),
  ]);
  if (!pUser || !viewer || viewer.isStudent) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const actorName = pUser.name || viewer.email || "University Staff";

  // 1. 1-Click Mark Unit Ready on a Notice
  if (action === "ackNoticeReady") {
    const noticeId = String(body.noticeId || "");
    const unitId = String(body.unitId || "");
    if (!pUser.memberships.some((m) => m.unitId === unitId) && !viewer.isOversight) {
      return NextResponse.json({ error: "Not a member of this unit." }, { status: 403 });
    }
    const ack = await prisma.noticeAcknowledgment.upsert({
      where: { noticeId_unitId: { noticeId, unitId } },
      update: { readinessStatus: "READY", acknowledgedById: pUser.id },
      create: {
        noticeId,
        unitId,
        acknowledgedById: pUser.id,
        readinessStatus: "READY",
        readinessNote: "Marked Ready from Morning Desk",
      },
      include: { unit: true, notice: { select: { title: true } } },
    });
    await logActivity(
      noticeId,
      "READINESS",
      `${ack.unit.name} marked Ready by ${actorName}.`,
      actorName
    );
    const payload = {
      noticeId,
      noticeTitle: ack.notice.title,
      unitId: ack.unitId,
      unitName: ack.unit.name,
      readinessStatus: ack.readinessStatus,
      readinessNote: ack.readinessNote,
    };
    await Promise.all([
      triggerPusher(channels.adminNotices, events.readinessUpdated, payload).catch(() => {}),
      triggerPusher(channels.publicReadiness, events.readinessUpdated, payload).catch(() => {}),
    ]);
    return NextResponse.json({
      ok: true,
      message: `${ack.unit.name} marked READY for "${ack.notice.title}".`,
    });
  }

  // 2. 1-Click E-Sign & Forward Official Green-Sheet File
  if (action === "signAndForwardFile") {
    const fileId = String(body.fileId || "");
    const stepId = String(body.stepId || "");
    const step = await prisma.officialFileStep.findUnique({
      where: { id: stepId },
      include: { unit: true, file: { include: { steps: { orderBy: { stepOrder: "asc" } } } } },
    });
    if (!step || step.fileId !== fileId) {
      return NextResponse.json({ error: "File step not found." }, { status: 404 });
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const activeDelegation = await prisma.staffLeaveDelegation
      .findFirst({
        where: {
          delegateUserId: pUser.id,
          isActive: true,
          autoDelegateFiles: true,
          fromDate: { lte: todayIso },
          toDate: { gte: todayIso },
          OR: [{ unitId: step.unitId }, { unitCode: step.unit.code }],
        },
      })
      .catch(() => null);

    if (
      !viewer.isOversight &&
      !pUser.memberships.some((m) => m.unitId === step.unitId) &&
      !activeDelegation
    ) {
      return NextResponse.json({ error: "Only members or active delegates of the assigned desk unit can e-sign." }, { status: 403 });
    }

    const actingLabel = activeDelegation
      ? `${actorName} [PP / Acting Charge for ${activeDelegation.staffName}]`
      : actorName;
    const stamp = `E-SIGNED · ${actingLabel} (${step.unit.code}) · ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`;
    await prisma.officialFileStep.update({
      where: { id: step.id },
      data: {
        status: "APPROVED",
        actedByName: actorName,
        remarks: String(body.remarks || "Concurred & digitally signed via Morning Desk."),
        signatureStamp: stamp,
        actedAt: new Date(),
      },
    });

    const nextStep = step.file.steps.find((s) => s.stepOrder > step.stepOrder);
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
          title: `Green-Sheet File ${step.file.fileNo} Forwarded to Your Desk`,
          body: `${actorName} (${step.unit.code}) e-signed "${step.file.title}". Now awaiting ${nextStep.deskLabel}.`,
          url: `/dashboard/files?open=${fileId}`,
          unitCode: step.unit.code,
        },
        "HIGH"
      ).catch(() => {});

      return NextResponse.json({
        ok: true,
        message: `E-Signed ${step.file.fileNo} & forwarded to ${nextStep.deskLabel}!`,
      });
    } else {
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
        step.file.raisedById,
        {
          kind: "FILE",
          title: `Official File ${step.file.fileNo} Fully Sanctioned (${sanctionNo})`,
          body: `All departments have signed off on "${step.file.title}". Download your QR-verified Green-Sheet order.`,
          url: `/dashboard/files?open=${fileId}`,
          unitCode: step.unit.code,
        },
        "HIGH"
      ).catch(() => {});

      return NextResponse.json({
        ok: true,
        message: `Final Sanction Order ${sanctionNo} issued for ${step.file.fileNo}!`,
      });
    }
  }

  // 3. 1-Click Call or Complete Student Counter Queue Token
  if (action === "callOrCompleteToken") {
    const tokenId = String(body.tokenId || "");
    const nextStatus = body.nextStatus === "COMPLETED" ? "COMPLETED" : "SERVING";
    const tok = await prisma.counterToken.findUnique({ where: { id: tokenId } });
    if (!tok) {
      return NextResponse.json({ error: "Token not found." }, { status: 404 });
    }
    await prisma.counterToken.update({
      where: { id: tokenId },
      data: {
        status: nextStatus,
        handledByName: actorName,
        ...(nextStatus === "SERVING" ? { calledAt: new Date() } : { completedAt: new Date() }),
      },
    });
    if (nextStatus === "SERVING" && tok.studentId) {
      await notify(
        tok.studentId,
        {
          kind: "CLEARANCE",
          title: `🔔 Token ${tok.tokenNo} Called at ${tok.deskCounter}!`,
          body: `Please step up to ${tok.unitName} (${tok.deskCounter}) for "${tok.purpose}".`,
          url: "/student",
          unitCode: tok.unitCode,
        },
        "HIGH"
      ).catch(() => {});
    }
    return NextResponse.json({
      ok: true,
      message:
        nextStatus === "SERVING"
          ? `Called Token ${tok.tokenNo} (${tok.studentName}) to ${tok.deskCounter}!`
          : `Completed Token ${tok.tokenNo}.`,
    });
  }

  // 4. 1-Click Advance Inter-Department UnitRequest
  if (action === "advanceUnitRequest") {
    const id = String(body.id || "");
    const nextStatus = String(body.nextStatus || "IN_PROGRESS");
    const row = await prisma.unitRequest.findUnique({ where: { id } });
    if (!row) {
      return NextResponse.json({ error: "Department request not found." }, { status: 404 });
    }
    const inFrom = row.raisedById === pUser.id || pUser.memberships.some((m) => m.unitId === row.fromUnitId);
    const handles = can(pUser, "unitrequest.handle", { unit: { id: row.toUnitId } }) || viewer.isOversight;
    if ((nextStatus === "CLOSED" && !inFrom && !viewer.isOversight) || (nextStatus !== "CLOSED" && !handles)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await prisma.$transaction([
      prisma.unitRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          handledByName: nextStatus !== "CLOSED" ? actorName : row.handledByName,
          closedAt: nextStatus === "CLOSED" ? new Date() : row.closedAt,
        },
      }),
      prisma.unitRequestMessage.create({
        data: {
          requestId: id,
          authorName: actorName,
          kind: "STATUS",
          body: `Updated status to ${nextStatus} from Morning Desk.`,
        },
      }),
    ]);
    return NextResponse.json({
      ok: true,
      message: `Department request ${row.refNo} moved to ${nextStatus}.`,
    });
  }

  // 5. 1-Click Approve Gate-Pass
  if (action === "approveGatePass") {
    const id = String(body.id || "");
    const stage = body.stage === "WARDEN" ? "WARDEN" : "PROCTOR";
    const gp = await prisma.gatePassRequest.findUnique({ where: { id } });
    if (!gp) return NextResponse.json({ error: "Gate-pass not found." }, { status: 404 });

    const nextProctor = stage === "PROCTOR" ? "APPROVED" : gp.proctorStatus;
    const nextWarden = stage === "WARDEN" ? "APPROVED" : gp.wardenStatus;
    const qr =
      nextProctor === "APPROVED" && nextWarden === "APPROVED"
        ? `CGU-GATEPASS-${gp.passNo}-VERIFIED`
        : gp.securityQrCode;

    await prisma.gatePassRequest.update({
      where: { id },
      data: {
        proctorStatus: nextProctor,
        proctorBy: stage === "PROCTOR" ? actorName : gp.proctorBy,
        wardenStatus: nextWarden,
        wardenBy: stage === "WARDEN" ? actorName : gp.wardenBy,
        securityQrCode: qr,
      },
    });
    if (gp.studentId) {
      await notify(
        gp.studentId,
        {
          kind: "CLEARANCE",
          title: qr ? `Gate-Pass ${gp.passNo} Approved (QR Ready!)` : `Gate-Pass ${gp.passNo} ${stage} Approved`,
          body: qr
            ? `Both Proctor and Hostel Warden approved your pass to ${gp.destination}.`
            : `${actorName} approved the ${stage} stage of your Gate-Pass.`,
          url: "/student",
        },
        "HIGH"
      ).catch(() => {});
    }
    return NextResponse.json({
      ok: true,
      message: `Approved ${stage} stage for Gate-Pass ${gp.passNo}.`,
    });
  }

  // 6. 1-Click Verify Fee UTR
  if (action === "verifyFeeUtr") {
    if (!canOpsUnit(viewer, { codes: ["ACCT", "REG"] })) {
      return NextResponse.json({ error: "Only Accounts (ACCT) can verify UTRs." }, { status: 403 });
    }
    const id = String(body.id || "");
    const utr = await prisma.feeUtrVerification.findUnique({ where: { id } });
    if (!utr) return NextResponse.json({ error: "UTR not found." }, { status: 404 });

    const receiptNo = `RCPT-CGU-2026-${Math.floor(10000 + Math.random() * 89999)}`;
    await prisma.feeUtrVerification.update({
      where: { id },
      data: { status: "VERIFIED", receiptNo, verifiedBy: actorName },
    });

    const sp = await prisma.studentProfile
      .findUnique({ where: { rollNo: utr.rollNo }, select: { userId: true } })
      .catch(() => null);
    if (sp?.userId) {
      await prisma.feeRecord
        .updateMany({
          where: { studentId: sp.userId },
          data: { status: "PAID", syncedAt: new Date() },
        })
        .catch(() => {});
    }

    const nd = await prisma.noDuesClearance.findFirst({ where: { rollNo: utr.rollNo } });
    if (nd) {
      const canUnlock =
        nd.libraryStatus === "CLEARED" &&
        nd.hostelStatus === "CLEARED" &&
        nd.labStatus === "CLEARED";
      await prisma.noDuesClearance.update({
        where: { id: nd.id },
        data: {
          accountsStatus: "CLEARED",
          accountsNote: `Verified UTR ${utr.utrNumber} (${receiptNo})`,
          proctorStatus: "CLEARED",
          admitCardStatus: canUnlock ? "UNLOCKED" : nd.admitCardStatus,
        },
      });
    }
    return NextResponse.json({
      ok: true,
      message: `Verified UTR ${utr.utrNumber} (${receiptNo}) & updated No-Dues!`,
    });
  }

  // 7. 1-Click Clear Student No-Dues Review
  if (action === "clearStudentReview") {
    const id = String(body.id || "");
    const field = String(body.departmentField || "proctorStatus");
    const nd = await prisma.noDuesClearance.findUnique({ where: { id } });
    if (!nd) return NextResponse.json({ error: "Clearance record not found." }, { status: 404 });

    const next = {
      accountsStatus: field === "accountsStatus" ? "CLEARED" : nd.accountsStatus,
      libraryStatus: field === "libraryStatus" ? "CLEARED" : nd.libraryStatus,
      hostelStatus: field === "hostelStatus" ? "CLEARED" : nd.hostelStatus,
      labStatus: field === "labStatus" ? "CLEARED" : nd.labStatus,
      proctorStatus: field === "proctorStatus" ? "CLEARED" : nd.proctorStatus,
    };
    const allOk = Object.values(next).every((v) => v === "CLEARED");
    await prisma.noDuesClearance.update({
      where: { id },
      data: {
        ...next,
        reviewRequested: !allOk,
        admitCardStatus: allOk ? "UNLOCKED" : nd.admitCardStatus,
        updatedBy: actorName,
      },
    });
    return NextResponse.json({
      ok: true,
      message: allOk
        ? `Cleared ${nd.studentName} & unlocked Official Hall Ticket!`
        : `Cleared your department's status for ${nd.studentName}.`,
    });
  }

  // 8. 1-Click Release Official Certificate
  if (action === "releaseCertificate") {
    if (!canOpsUnit(viewer, { codes: ["REG", "EXAM"] })) {
      return NextResponse.json({ error: "Only Registrar or Exam Cell can release certificates." }, { status: 403 });
    }
    const id = String(body.id || "");
    const cert = await prisma.officialCertificate.update({
      where: { id },
      data: { status: "ISSUED", approvedBy: `${actorName} (Registrar Sign-Off)` },
    });
    if (cert.studentId) {
      await notify(
        cert.studentId,
        {
          kind: "CLEARANCE",
          title: `Official ${cert.certType} Certificate Issued (${cert.certNo})`,
          body: `Signed by ${actorName}. Download on /student.`,
          url: "/student",
        },
        "HIGH"
      ).catch(() => {});
    }
    return NextResponse.json({
      ok: true,
      message: `Signed & released ${cert.certNo} for ${cert.studentName}!`,
    });
  }

  // 9. Set Out-of-Office / Acting-Charge Leave Delegation
  if (action === "setOutOfOfficeDelegation") {
    await ensureWorkspaceTables();
    const delegateUserId = String(body.delegateUserId || "").trim();
    const fromDate = String(body.fromDate || new Date().toISOString().slice(0, 10)).trim();
    const toDate = String(
      body.toDate ||
        new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
    ).trim();
    const reason = String(body.reason || "Official Conference / Duty Leave").trim();

    const delegateUser = delegateUserId
      ? await prisma.user.findUnique({ where: { id: delegateUserId } })
      : null;
    const delegateName =
      delegateUser?.name || String(body.delegateName || "Deputy Officer").trim();

    const primaryUnit = pUser.memberships[0];
    const created = await prisma.staffLeaveDelegation.create({
      data: {
        userId: pUser.id,
        staffName: actorName,
        unitId: primaryUnit?.unitId ?? null,
        unitCode: primaryUnit?.code ?? "REG",
        delegateUserId: delegateUser?.id ?? null,
        delegateName,
        fromDate,
        toDate,
        reason,
        autoDelegateFiles: true,
        autoSubstituteClasses: true,
        isActive: true,
      },
    });

    if (delegateUser?.id) {
      await notify(
        delegateUser.id,
        {
          kind: "FILE",
          title: `Acting Charge Delegated by ${actorName}`,
          body: `You have been designated Acting Charge for ${primaryUnit?.code || "Unit"} (${fromDate} to ${toDate} · ${reason}). Pending Green-Sheet files will appear on your Morning Desk.`,
          url: "/dashboard/my-work",
          unitCode: primaryUnit?.code || "REG",
        },
        "HIGH"
      ).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      delegation: created,
      message: `Active Out-of-Office Delegation set: ${delegateName} will cover your ${primaryUnit?.code || ""} desk (${fromDate} → ${toDate}).`,
    });
  }

  // 10. Cancel / Resume Desk from Out-of-Office Delegation
  if (action === "cancelOutOfOfficeDelegation") {
    await ensureWorkspaceTables();
    const id = String(body.id || "");
    await prisma.staffLeaveDelegation.updateMany({
      where: { id, OR: [{ userId: pUser.id }, { delegateUserId: pUser.id }] },
      data: { isActive: false },
    });
    return NextResponse.json({
      ok: true,
      message: "Resumed normal desk charge; Out-of-Office delegation ended.",
    });
  }

  return NextResponse.json({ error: "Unknown quick action" }, { status: 400 });
}
