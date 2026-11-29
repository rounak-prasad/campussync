import { prisma } from "@/lib/prisma";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { notify, notifyMany } from "@/lib/notify";
import { runSlaSweep } from "@/lib/requests";
import { evaluateStudentEarlyWarning } from "@/lib/algorithms/campus-intelligence";

export interface AutopilotRunSummary {
  ruleCode: string;
  itemsAffected: number;
  summary: string;
}

/**
 * Executes one or all enabled Daily Autopilot rules and records an AutopilotLog.
 */
export async function executeAutopilot(opts: {
  ruleCode?: string | null;
  triggeredBy: string;
}): Promise<AutopilotRunSummary[]> {
  await ensureWorkspaceTables();

  const rules = await prisma.autopilotRule.findMany({
    where: opts.ruleCode
      ? { code: opts.ruleCode }
      : { isEnabled: true },
    orderBy: { createdAt: "asc" },
  });

  const results: AutopilotRunSummary[] = [];

  for (const rule of rules) {
    let itemsAffected = 0;
    let summary = "Completed with 0 changes needed.";

    if (rule.code === "AUTO_ADMIT_UNLOCK") {
      const locked = await prisma.noDuesClearance.findMany({
        where: { admitCardStatus: { not: "UNLOCKED" } },
      });
      for (const nd of locked) {
        const allOk =
          nd.accountsStatus === "CLEARED" &&
          nd.libraryStatus === "CLEARED" &&
          nd.hostelStatus === "CLEARED" &&
          nd.labStatus === "CLEARED" &&
          nd.proctorStatus === "CLEARED";
        if (allOk) {
          await prisma.noDuesClearance.update({
            where: { id: nd.id },
            data: {
              admitCardStatus: "UNLOCKED",
              reviewRequested: false,
              updatedBy: "CampusSync Autopilot",
            },
          });
          await prisma.studentProfile
            .updateMany({
              where: { rollNo: nd.rollNo },
              data: { admitCardIssued: true },
            })
            .catch(() => {});
          if (nd.studentId) {
            await notify(
              nd.studentId,
              {
                kind: "AUTOPILOT",
                title: "🎉 Official Exam Admit Card Auto-Unlocked!",
                body: "All 5 departments have cleared your No-Dues. Download your QR Hall Ticket on /student.",
                url: "/student",
                unitCode: "EXAM",
              },
              "HIGH"
            ).catch(() => {});
          }
          itemsAffected++;
        }
      }
      summary =
        itemsAffected > 0
          ? `Reconciled No-Dues & auto-unlocked ${itemsAffected} student Hall Ticket(s).`
          : `Verified ${locked.length} pending No-Dues record(s); all eligible Hall Tickets are already unlocked.`;
    } else if (rule.code === "RECTA_ATTENDANCE_SCAN") {
      const lowAtt = await prisma.attendanceSummary.findMany({
        where: { percentage: { lt: 75 } },
        include: {
          student: {
            select: {
              id: true,
              name: true,
              studentProfile: { select: { rollNo: true, proctorEmail: true } },
            },
          },
        },
      });
      for (const rec of lowAtt) {
        const roll = rec.student.studentProfile?.rollNo;
        if (roll) {
          await prisma.noDuesClearance
            .updateMany({
              where: { rollNo: roll },
              data: {
                proctorStatus: "PENDING",
                proctorNote: `Autopilot Alert: Attendance ${rec.percentage}% (<75% threshold) — Remedial/Condonation check needed.`,
              },
            })
            .catch(() => {});
        }
        await notify(
          rec.student.id,
          {
            kind: "AUTOPILOT",
            title: `Attendance Early-Warning (${rec.percentage}%)`,
            body: `Your term attendance is ${rec.percentage}% (below 75%). Contact your Faculty Proctor or attend scheduled Remedial sessions.`,
            url: "/student",
            unitCode: "ACADEMIC",
          },
          "ROUTINE"
        ).catch(() => {});
        itemsAffected++;
      }
      summary = `Scanned cohort attendance; flagged & alerted ${itemsAffected} student(s) below 75% threshold.`;
    } else if (rule.code === "DEADLINE_SLA_CHASER") {
      const slaRes = await runSlaSweep().catch(() => ({ breached: 0, autoClosed: 0 }));
      const soon = new Date(Date.now() + 48 * 3600_000);
      const dueNotices = await prisma.notice.findMany({
        where: {
          status: "ACTIVE",
          deadline: { lte: soon, gte: new Date() },
        },
        include: {
          targets: true,
          acknowledgments: true,
        },
      });

      let nudgedUnits = 0;
      for (const n of dueNotices) {
        const acked = new Set(n.acknowledgments.map((a) => a.unitId));
        const unackedUnitIds = n.targets
          .filter((t) => !acked.has(t.unitId))
          .map((t) => t.unitId);
        if (unackedUnitIds.length > 0) {
          const members = await prisma.membership.findMany({
            where: { unitId: { in: unackedUnitIds } },
            select: { userId: true },
          });
          await notifyMany(
            members.map((m) => m.userId),
            {
              kind: "AUTOPILOT",
              title: `⏰ Deadline Reminder: Acknowledge "${n.title}"`,
              body: `This notice deadline is within 48 hours and your unit has not marked readiness yet.`,
              url: `/notices/${n.id}`,
              unitCode: "REG",
            },
            "ROUTINE"
          ).catch(() => {});
          nudgedUnits += unackedUnitIds.length;
        }
      }
      itemsAffected = slaRes.breached + slaRes.autoClosed + nudgedUnits;
      summary = `SLA sweep escalated ${slaRes.breached} breached ticket(s), auto-closed ${slaRes.autoClosed} resolved ticket(s), and nudged ${nudgedUnits} unacknowledged unit(s).`;
    } else if (rule.code === "MORNING_BRIEF") {
      const staffMembers = await prisma.user.findMany({
        where: { role: { in: ["STAFF", "LEADERSHIP"] } },
        select: { id: true, name: true, memberships: { select: { unitId: true } } },
        take: 30,
      });
      const [openFiles, openReqs] = await Promise.all([
        prisma.officialFileStep.findMany({ where: { status: "PENDING" }, select: { unitId: true } }),
        prisma.request.findMany({
          where: { status: { in: ["SUBMITTED", "IN_PROGRESS"] } },
          select: { ownerUnitId: true },
        }),
      ]);

      for (const s of staffMembers) {
        const mySet = new Set(s.memberships.map((m) => m.unitId));
        const fCount = openFiles.filter((f) => mySet.has(f.unitId)).length;
        const rCount = openReqs.filter((r) => mySet.has(r.ownerUnitId)).length;
        if (fCount + rCount > 0) {
          await notify(
            s.id,
            {
              kind: "AUTOPILOT",
              title: `☀️ Morning Desk Brief: ${fCount + rCount} Pending Action(s)`,
              body: `You have ${fCount} Green-Sheet file(s) awaiting e-sign and ${rCount} active student ticket(s). Open Morning Desk to clear in 1 click.`,
              url: "/dashboard/my-work",
              unitCode: "AUTOPILOT",
            },
            "ROUTINE"
          ).catch(() => {});
          itemsAffected++;
        }
      }
      summary = `Delivered personalized Morning Desk briefs to ${itemsAffected} staff & leadership member(s).`;
    } else if (rule.code === "EWS_RISK_RADAR") {
      const [clearances, profiles, attendance, fees, holds] = await Promise.all([
        prisma.noDuesClearance.findMany().catch(() => []),
        prisma.studentProfile.findMany().catch(() => []),
        prisma.attendanceSummary.findMany().catch(() => []),
        prisma.feeRecord.findMany().catch(() => []),
        prisma.assetIssueLog.findMany({ where: { status: "HOLD_ACTIVE" } }).catch(() => []),
      ]);
      const profByRoll = new Map(profiles.map((p) => [p.rollNo, p]));
      const attByUser = new Map(attendance.map((a) => [a.studentId, a.percentage]));
      const feeByUser = new Map(
        fees.map((f) => [f.studentId, Math.max(0, f.amountDue - f.amountPaid)])
      );
      const holdRolls = new Set(holds.map((h) => h.rollNo));

      for (const c of clearances) {
        const prof = profByRoll.get(c.rollNo);
        const ews = evaluateStudentEarlyWarning({
          rollNo: c.rollNo,
          studentName: c.studentName,
          branchCode: c.branchCode,
          semester: c.semester,
          attendancePct: attByUser.get(c.studentId) ?? 85,
          cgpa: prof?.cgpa ?? 8.0,
          activeBacklogs: prof?.activeBacklogs ?? 0,
          feeBalanceDue: feeByUser.get(c.studentId) ?? 0,
          hasLibraryOrAssetHold: holdRolls.has(c.rollNo) || c.libraryStatus === "HOLD",
          proctorName: prof?.proctorName ?? "Prof. I. Sheikh",
        });

        if (ews.riskScore >= 15) {
          await prisma.studentRiskIntervention
            .upsert({
              where: { rollNo: ews.rollNo },
              update: {
                riskScore: ews.riskScore,
                riskBand: ews.riskBand,
                riskFactors: ews.riskFactors,
                recommendedAction: ews.recommendedAction,
                ownerUnitCode: ews.ownerUnitCode,
                assignedToName: ews.assignedToName,
              },
              create: {
                rollNo: ews.rollNo,
                studentName: ews.studentName,
                branchCode: ews.branchCode,
                semester: ews.semester,
                riskScore: ews.riskScore,
                riskBand: ews.riskBand,
                riskFactors: ews.riskFactors,
                recommendedAction: ews.recommendedAction,
                ownerUnitCode: ews.ownerUnitCode,
                assignedToName: ews.assignedToName,
                status: "OPEN",
              },
            })
            .catch(() => {});
          if (ews.riskBand === "CRITICAL_INTERVENTION" || ews.riskBand === "CONDONATION_WATCH") {
            itemsAffected++;
          }
        }
      }
      summary = `Computed multi-signal EWS Risk Index across ${clearances.length} students; flagged ${itemsAffected} high/condonation-risk student(s) for Proctor intervention.`;
    } else if (rule.code === "FILE_DELEGATION_ESCALATOR") {
      const todayIso = new Date().toISOString().slice(0, 10);
      const [pendingSteps, activeDels] = await Promise.all([
        prisma.officialFileStep.findMany({
          where: { status: "PENDING", file: { status: "IN_REVIEW" } },
          include: { file: true, unit: true },
        }),
        prisma.staffLeaveDelegation
          .findMany({
            where: {
              isActive: true,
              autoDelegateFiles: true,
              fromDate: { lte: todayIso },
              toDate: { gte: todayIso },
            },
          })
          .catch(() => []),
      ]);

      for (const st of pendingSteps) {
        const unitDel = activeDels.find(
          (d) => d.unitId === st.unitId || d.unitCode === st.unit.code
        );
        const isOverdue = st.dueAt && st.dueAt.getTime() < Date.now();
        if (unitDel?.delegateUserId) {
          await notify(
            unitDel.delegateUserId,
            {
              kind: "FILE",
              title: `Acting Charge E-Sign: ${st.file.fileNo}`,
              body: `${unitDel.staffName} is on leave (${unitDel.reason}). File "${st.file.title}" is routed to your Acting Charge desk.`,
              url: `/dashboard/files?open=${st.file.id}`,
              unitCode: st.unit.code,
            },
            "HIGH"
          ).catch(() => {});
          itemsAffected++;
        } else if (isOverdue) {
          const members = await prisma.membership.findMany({
            where: { unitId: st.unitId },
            select: { userId: true },
          });
          await notifyMany(
            members.map((m) => m.userId),
            {
              kind: "FILE",
              title: `⏰ Desk TAT Breached: ${st.file.fileNo}`,
              body: `"${st.file.title}" has exceeded its ${st.unit.code} turnaround window. Please e-sign or return.`,
              url: `/dashboard/files?open=${st.file.id}`,
              unitCode: st.unit.code,
            },
            "HIGH"
          ).catch(() => {});
          itemsAffected++;
        }
      }
      summary = `Audited ${pendingSteps.length} in-transit Green-Sheet file(s); routed/escalated ${itemsAffected} leave-delegated or SLA-overdue desk step(s).`;
    }

    await Promise.all([
      prisma.autopilotRule.update({
        where: { id: rule.id },
        data: {
          lastRunAt: new Date(),
          lastSummary: summary,
          totalRuns: { increment: 1 },
        },
      }),
      prisma.autopilotLog.create({
        data: {
          ruleId: rule.id,
          triggeredBy: opts.triggeredBy,
          itemsAffected,
          summary,
        },
      }),
    ]);

    results.push({ ruleCode: rule.code, itemsAffected, summary });
  }

  return results;
}
