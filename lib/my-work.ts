import { prisma } from "@/lib/prisma";
import { can, canConcludeDecision, type PermissionUser } from "@/lib/permissions";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { scoreAndRankWorkItemsWSJF } from "@/lib/algorithms/campus-intelligence";
import {
  WORK_KIND_LABEL,
  type ActiveDelegationSummary,
  type EmployeeDailyGlance,
  type WorkItem,
  type WorkKind,
  type WorkQuickAction,
} from "@/lib/my-work-types";

export { WORK_KIND_LABEL };
export type { EmployeeDailyGlance, WorkItem, WorkKind, WorkQuickAction };

export async function getEmployeeDailyGlance(
  user: PermissionUser
): Promise<EmployeeDailyGlance> {
  await ensureWorkspaceTables();
  const unitCodes = user.memberships.map((m) => m.code.toUpperCase());
  const unitIds = user.memberships.map((m) => m.unitId);
  const days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const todayDay = days[new Date().getDay()] || "MONDAY";
  const effectiveDay = todayDay === "SUNDAY" ? "MONDAY" : todayDay;
  const firstName = (user.name || "").split(" ").slice(-1)[0]?.toLowerCase() || "";

  const [slots, duties, waitingTokensCount, activeFilesInMyUnits, activeDelegationRows] = await Promise.all([
    prisma.groupTimetableSlot
      .findMany({
        where: { dayOfWeek: effectiveDay },
        take: 40,
      })
      .catch(() => []),
    prisma.invigilationDuty.findMany({ take: 20 }).catch(() => []),
    unitCodes.length > 0
      ? prisma.counterToken
          .count({
            where: {
              unitCode: { in: unitCodes },
              status: { in: ["WAITING", "SERVING"] },
            },
          })
          .catch(() => 0)
      : 0,
    unitIds.length > 0
      ? prisma.officialFileStep
          .count({
            where: {
              unitId: { in: unitIds },
              status: "PENDING",
            },
          })
          .catch(() => 0)
      : 0,
    prisma.staffLeaveDelegation
      .findMany({
        where: {
          isActive: true,
          OR: [{ userId: user.id }, { delegateUserId: user.id }],
        },
        orderBy: { createdAt: "desc" },
        take: 6,
      })
      .catch(() => []),
  ]);

  const mySlots = slots
    .filter(
      (s) =>
        (firstName && s.facultyName.toLowerCase().includes(firstName)) ||
        unitCodes.includes(s.courseCode.toUpperCase())
    )
    .slice(0, 4)
    .map((s) => ({
      timeSlot: s.timeSlot,
      subjectCode: s.subjectCode,
      subjectName: s.subjectName,
      roomNo: s.homeRoomNo,
      cohort: `${s.courseCode} Sem ${s.semester} · G${s.groupNo}`,
    }));

  const myDuties = duties
    .filter(
      (d) =>
        (firstName &&
          (d.chiefFacultyName.toLowerCase().includes(firstName) ||
            d.coFacultyName.toLowerCase().includes(firstName))) ||
        unitCodes.includes("EXAM")
    )
    .slice(0, 3)
    .map((d) => ({
      examDate: d.examDate,
      timeSlot: d.timeSlot,
      roomNo: d.roomNo,
      role:
        firstName && d.coFacultyName.toLowerCase().includes(firstName)
          ? "Co-Invigilator"
          : "Chief Invigilator",
    }));

  const delegations: ActiveDelegationSummary[] = activeDelegationRows.map((d) => ({
    id: d.id,
    staffName: d.staffName,
    delegateName: d.delegateName,
    unitCode: d.unitCode,
    fromDate: d.fromDate,
    toDate: d.toDate,
    reason: d.reason,
    direction: d.userId === user.id ? "OUTGOING" : "INCOMING",
  }));

  return {
    classesToday: mySlots,
    invigilations: myDuties,
    waitingTokensCount,
    activeFilesInMyUnits,
    delegations,
  };
}

export async function getMyWork(user: PermissionUser): Promise<WorkItem[]> {
  await ensureWorkspaceTables();
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);

  // Resolve Out-of-Office Acting Charge Delegations granted TO this employee today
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

  const delegatedUnitMap = new Map<string, string>(); // unitId -> staffName
  for (const del of incomingDelegations) {
    if (del.unitId) delegatedUnitMap.set(del.unitId, del.staffName);
  }

  const unitIds = Array.from(
    new Set([
      ...user.memberships.map((m) => m.unitId),
      ...incomingDelegations.map((d) => d.unitId).filter((x): x is string => !!x),
    ])
  );
  const unitCodes = new Set([
    ...user.memberships.map((m) => m.code.toUpperCase()),
    ...incomingDelegations.map((d) => d.unitCode.toUpperCase()),
  ]);
  const codeOf = new Map([
    ...incomingDelegations
      .filter((d) => !!d.unitId)
      .map((d) => [d.unitId!, d.unitCode] as [string, string]),
    ...user.memberships.map((m) => [m.unitId, m.code] as [string, string]),
  ]);
  const unitsWhere = (cap: Parameters<typeof can>[1]) =>
    unitIds.filter((id) => can(user, cap, { unit: { id } }));

  const processUnits = unitsWhere("request.process");
  const handleUnits = unitsWhere("unitrequest.handle");
  const respondUnits = unitsWhere("decision.respond");
  const actUnits = unitsWhere("decision.act");
  const approveUnits = unitsWhere("resource.approve");
  const deliberateUnits = unitsWhere("proposal.deliberate");
  const isLeadership = user.role === "LEADERSHIP";
  const isOversight = user.role === "LEADERSHIP" || user.role === "SUPER_ADMIN";

  const isAcct = isOversight || unitCodes.has("ACCT");
  const isLib = isOversight || unitCodes.has("LIB");
  const isHostel = isOversight || unitCodes.has("HOSTB") || unitCodes.has("HOSTG");
  const isRegOrExam = isOversight || unitCodes.has("REG") || unitCodes.has("EXAM");
  const isAcademic =
    isOversight ||
    ["CSE", "AIML", "ECE", "EEE", "ME", "CE", "MBA", "BSC_AG", "SOE"].some((c) =>
      unitCodes.has(c)
    );

  const [
    notices,
    studentRequests,
    unitRequests,
    openDecisions,
    actions,
    bookings,
    proposals,
    pendingFileSteps,
    waitingTokens,
    pendingGatePasses,
    pendingFeeUtrs,
    clearanceReviews,
    pendingCerts,
    ungradedSubmissions,
  ] = await Promise.all([
    unitIds.length
      ? prisma.notice.findMany({
          where: { status: "ACTIVE", targets: { some: { unitId: { in: unitIds } } } },
          select: {
            id: true,
            title: true,
            priority: true,
            deadline: true,
            targets: { where: { unitId: { in: unitIds } }, select: { unitId: true } },
            acknowledgments: {
              where: { unitId: { in: unitIds } },
              select: { unitId: true, readinessStatus: true },
            },
          },
        })
      : [],
    processUnits.length
      ? prisma.request.findMany({
          where: {
            ownerUnitId: { in: processUnits },
            status: { in: ["SUBMITTED", "IN_PROGRESS"] },
            OR: [{ assigneeId: null }, { assigneeId: user.id }],
          },
          select: {
            id: true,
            ticketNo: true,
            title: true,
            status: true,
            priority: true,
            isConfidential: true,
            slaDueAt: true,
            ownerUnitId: true,
            type: { select: { name: true } },
          },
        })
      : [],
    prisma.unitRequest.findMany({
      where: {
        OR: [
          { toUnitId: { in: handleUnits }, status: { in: ["OPEN", "IN_PROGRESS"] } },
          {
            status: "DONE",
            OR: [{ raisedById: user.id }, { fromUnitId: { in: unitIds } }],
          },
        ],
      },
      include: {
        fromUnit: { select: { code: true } },
        toUnit: { select: { code: true } },
      },
    }),
    prisma.decision.findMany({
      where: {
        status: "OPEN",
        ...(isLeadership
          ? {}
          : {
              OR: [
                { units: { some: { unitId: { in: respondUnits } } } },
                { originUnitId: { in: unitIds } },
              ],
            }),
      },
      include: {
        originUnit: { select: { code: true } },
        units: { include: { unit: { select: { code: true } } } },
      },
    }),
    actUnits.length
      ? prisma.decisionAction.findMany({
          where: { status: "OPEN", ownerUnitId: { in: actUnits }, decision: { status: "DECIDED" } },
          include: { decision: { select: { id: true, refNo: true, title: true } } },
        })
      : [],
    approveUnits.length
      ? prisma.resourceBooking.findMany({
          where: {
            status: "PENDING",
            endAt: { gt: now },
            resource: { ownerUnitId: { in: approveUnits } },
          },
          include: {
            resource: { select: { name: true } },
            requestingUnit: { select: { code: true } },
          },
        })
      : [],
    deliberateUnits.length
      ? prisma.ruleProposal.findMany({
          where: {
            status: { in: ["PROPOSED", "UNDER_DELIBERATION"] },
            involvements: { some: { unitId: { in: deliberateUnits }, acknowledgedAt: null } },
          },
          select: { id: true, title: true, originUnit: { select: { code: true } } },
        })
      : [],
    // 8. Official Green-Sheet Files awaiting e-sign at my unit's desk
    isOversight || unitIds.length > 0
      ? prisma.officialFileStep
          .findMany({
            where: {
              status: "PENDING",
              ...(isOversight ? {} : { unitId: { in: unitIds } }),
              file: { status: "IN_REVIEW" },
            },
            include: {
              unit: { select: { code: true } },
              file: {
                include: { originUnit: { select: { code: true } } },
              },
            },
          })
          .catch(() => [])
      : [],
    // 9. Counter queue tokens waiting at my unit's window
    isOversight || unitCodes.size > 0
      ? prisma.counterToken
          .findMany({
            where: {
              status: { in: ["WAITING", "SERVING"] },
              ...(isOversight ? {} : { unitCode: { in: Array.from(unitCodes) } }),
            },
            orderBy: { createdAt: "asc" },
            take: 8,
          })
          .catch(() => [])
      : [],
    // 10. Pending Gate-Pass approvals for Proctors or Wardens
    isAcademic || isHostel
      ? prisma.gatePassRequest
          .findMany({
            where: {
              OR: [
                ...(isAcademic ? [{ proctorStatus: "PENDING" }] : []),
                ...(isHostel ? [{ wardenStatus: "PENDING" }] : []),
              ],
            },
            orderBy: { createdAt: "desc" },
            take: 8,
          })
          .catch(() => [])
      : [],
    // 11. Pending Fee UTR verifications (Accounts)
    isAcct
      ? prisma.feeUtrVerification
          .findMany({
            where: { status: "PENDING_VERIFICATION" },
            orderBy: { createdAt: "desc" },
            take: 8,
          })
          .catch(() => [])
      : [],
    // 12. Student Clearance Reviews requested
    isAcct || isLib || isHostel || isAcademic
      ? prisma.noDuesClearance
          .findMany({
            where: { reviewRequested: true },
            take: 8,
          })
          .catch(() => [])
      : [],
    // 13. Official Certificates awaiting Registrar sign-off
    isRegOrExam
      ? prisma.officialCertificate
          .findMany({
            where: { status: "PENDING" },
            orderBy: { issuedAt: "desc" },
            take: 8,
          })
          .catch(() => [])
      : [],
    // 14. Turned-in Classroom submissions awaiting grading
    prisma.classroomSubmission
      .findMany({
        where: {
          status: "TURNED_IN",
          item: {
            classroom: {
              isArchived: false,
              OR: [
                { createdById: user.id },
                {
                  enrollments: {
                    some: { userId: user.id, role: { in: ["TEACHER", "CO_TEACHER"] } },
                  },
                },
              ],
            },
          },
        },
        take: 8,
        include: {
          student: { select: { name: true } },
          item: {
            select: {
              id: true,
              title: true,
              classroomId: true,
              classroom: { select: { name: true, subjectCode: true } },
            },
          },
        },
      })
      .catch(() => []),
  ]);

  const items: WorkItem[] = [];
  const past = (d: Date | null) => !!d && d.getTime() < now.getTime();
  const iso = (d: Date | null) => (d ? d.toISOString() : null);

  // Official Green-Sheet Files
  for (const step of pendingFileSteps) {
    const delegatedFor = delegatedUnitMap.get(step.unitId) || null;
    items.push({
      id: `file-step-${step.id}`,
      kind: "OFFICIAL_FILE",
      ask: delegatedFor
        ? `Acting Charge E-Sign (${delegatedFor}): ${step.deskLabel}`
        : `E-Sign: ${step.deskLabel}`,
      title: step.file.title,
      context: `${step.file.fileNo} · From ${step.file.originUnit.code}${
        step.file.amountInr ? ` · ₹${step.file.amountInr.toLocaleString("en-IN")}` : ""
      }`,
      href: `/dashboard/files?open=${step.file.id}`,
      due: iso(step.dueAt),
      overdue: past(step.dueAt),
      urgent: step.file.priority === "URGENT",
      delegatedFor,
      quickAction: {
        action: "signAndForwardFile",
        label: delegatedFor ? "✍️ Sign (Acting Charge)" : "✍️ E-Sign & Forward",
        payload: { fileId: step.file.id, stepId: step.id },
        tone: "indigo",
      },
    });
  }

  // Counter Queue Tokens
  for (const tok of waitingTokens) {
    const isServing = tok.status === "SERVING";
    items.push({
      id: `token-${tok.id}`,
      kind: "COUNTER_TOKEN",
      ask: isServing ? `Serving at ${tok.deskCounter}` : `Waiting at ${tok.deskCounter}`,
      title: `${tok.tokenNo} — ${tok.studentName} (${tok.rollNo})`,
      context: `${tok.unitCode} · ${tok.purpose} · Slot ${tok.slotWindow}`,
      href: `/dashboard/chat?tab=queue`,
      due: null,
      overdue: false,
      urgent: isServing,
      quickAction: {
        action: "callOrCompleteToken",
        label: isServing ? "✓ Complete Visit" : "🔔 Call Next Token",
        payload: { tokenId: tok.id, nextStatus: isServing ? "COMPLETED" : "SERVING" },
        tone: isServing ? "emerald" : "amber",
      },
    });
  }

  // Notices
  for (const n of notices) {
    for (const t of n.targets) {
      const ack = n.acknowledgments.find((a) => a.unitId === t.unitId);
      if (ack && ack.readinessStatus === "READY") continue;
      const unitCode = codeOf.get(t.unitId) ?? "Unit";
      items.push({
        id: `notice-${n.id}-${t.unitId}`,
        kind: "NOTICE",
        ask: ack ? `Update readiness (${unitCode})` : `Acknowledge for ${unitCode}`,
        title: n.title,
        context: `Targeted to ${unitCode}`,
        href: `/notices/${n.id}`,
        due: iso(n.deadline),
        overdue: past(n.deadline),
        urgent: n.priority === "URGENT" || n.priority === "HIGH",
        quickAction: {
          action: "ackNoticeReady",
          label: "✓ Mark Ready",
          payload: { noticeId: n.id, unitId: t.unitId },
          tone: "emerald",
        },
      });
    }
  }

  // Student SLA Requests
  for (const r of studentRequests) {
    items.push({
      id: `request-${r.id}`,
      kind: "STUDENT_REQUEST",
      ask: r.status === "SUBMITTED" ? "Pick up student ticket" : "Resolve ticket",
      title: r.isConfidential ? `Confidential ${r.type.name}` : r.title,
      context: `${r.ticketNo} · ${codeOf.get(r.ownerUnitId) ?? ""}`,
      href: `/dashboard/requests/${r.id}`,
      due: iso(r.slaDueAt),
      overdue: past(r.slaDueAt),
      urgent: r.priority === "URGENT" || r.priority === "HIGH",
    });
  }

  // Inter-Department Unit Requests
  for (const r of unitRequests) {
    const mine = r.status !== "DONE";
    const nextActionLabel =
      r.status === "OPEN"
        ? "▶ Pick Up"
        : r.status === "IN_PROGRESS"
        ? "✓ Mark Done"
        : "✓ Confirm & Close";
    const nextStatus =
      r.status === "OPEN"
        ? "IN_PROGRESS"
        : r.status === "IN_PROGRESS"
        ? "DONE"
        : "CLOSED";
    items.push({
      id: `unitreq-${r.id}`,
      kind: "UNIT_REQUEST",
      ask:
        r.status === "OPEN"
          ? "Pick up department ask"
          : r.status === "IN_PROGRESS"
          ? "Complete department ask"
          : "Confirm completion",
      title: r.title,
      context: mine
        ? `${r.refNo} · asked by ${r.fromUnit.code}`
        : `${r.refNo} · completed by ${r.toUnit.code}`,
      href: `/dashboard/unit-requests?open=${r.id}`,
      due: mine ? iso(r.neededBy) : null,
      overdue: mine && past(r.neededBy),
      urgent: r.priority === "URGENT",
      quickAction: {
        action: "advanceUnitRequest",
        label: nextActionLabel,
        payload: { id: r.id, nextStatus },
        tone: r.status === "OPEN" ? "indigo" : "emerald",
      },
    });
  }

  // Gate-Passes
  for (const gp of pendingGatePasses) {
    const stageToSign =
      isAcademic && gp.proctorStatus === "PENDING" ? "PROCTOR" : "WARDEN";
    items.push({
      id: `gp-${gp.id}-${stageToSign}`,
      kind: "GATE_PASS",
      ask: `Approve ${stageToSign === "PROCTOR" ? "Proctor" : "Warden"} Gate-Pass`,
      title: `${gp.studentName} (${gp.rollNo}) → ${gp.destination}`,
      context: `${gp.passNo} · ${gp.passType.replace(/_/g, " ")} (${gp.fromDate} to ${gp.toDate})`,
      href: `/dashboard/operations`,
      due: null,
      overdue: false,
      urgent: gp.passType === "MEDICAL_CONDONATION",
      quickAction: {
        action: "approveGatePass",
        label: `✓ Approve (${stageToSign === "PROCTOR" ? "Proctor" : "Warden"})`,
        payload: { id: gp.id, stage: stageToSign },
        tone: "emerald",
      },
    });
  }

  // Fee UTR Verifications
  for (const utr of pendingFeeUtrs) {
    items.push({
      id: `utr-${utr.id}`,
      kind: "FEE_UTR",
      ask: "Verify Fee UTR & Unlock No-Dues",
      title: `UTR ${utr.utrNumber} — ₹${utr.amountPaid.toLocaleString("en-IN")}`,
      context: `${utr.studentName} (${utr.rollNo} · ${utr.branchCode} Sem ${utr.semester})`,
      href: `/dashboard/automation`,
      due: null,
      overdue: false,
      urgent: true,
      quickAction: {
        action: "verifyFeeUtr",
        label: "✓ Verify UTR & Clear",
        payload: { id: utr.id },
        tone: "emerald",
      },
    });
  }

  // Clearance Reviews
  for (const cr of clearanceReviews) {
    const deptField = isAcct
      ? "accountsStatus"
      : isLib
      ? "libraryStatus"
      : isHostel
      ? "hostelStatus"
      : "proctorStatus";
    items.push({
      id: `cr-${cr.id}`,
      kind: "CLEARANCE_REVIEW",
      ask: "Student requested No-Dues review",
      title: `${cr.studentName} (${cr.rollNo}) — Hall Ticket Locked`,
      context: cr.reviewNote || `${cr.branchCode} Sem ${cr.semester}`,
      href: `/dashboard/operations`,
      due: null,
      overdue: false,
      urgent: true,
      quickAction: {
        action: "clearStudentReview",
        label: "✓ Clear My Dept",
        payload: { id: cr.id, departmentField: deptField },
        tone: "emerald",
      },
    });
  }

  // Official Certificates
  for (const cert of pendingCerts) {
    items.push({
      id: `cert-${cert.id}`,
      kind: "CERTIFICATE",
      ask: "Sign & release official certificate",
      title: `${cert.certType} — ${cert.studentName} (${cert.rollNo})`,
      context: `${cert.certNo} · Purpose: ${cert.purpose}`,
      href: `/dashboard/operations`,
      due: null,
      overdue: false,
      urgent: false,
      quickAction: {
        action: "releaseCertificate",
        label: "✓ Sign & Issue",
        payload: { id: cert.id },
        tone: "indigo",
      },
    });
  }

  // Ungraded Classroom Submissions
  for (const sub of ungradedSubmissions) {
    items.push({
      id: `sub-${sub.id}`,
      kind: "CLASSROOM_SUBMISSION",
      ask: "Grade turned-in assignment",
      title: `${sub.item.title} — ${sub.student.name}`,
      context: `${sub.item.classroom.subjectCode || ""} ${sub.item.classroom.name}`,
      href: `/dashboard/classroom?classId=${sub.item.classroomId}`,
      due: null,
      overdue: false,
      urgent: false,
    });
  }

  // Joint Decisions
  for (const d of openDecisions) {
    const href = `/dashboard/decisions?open=${d.id}`;
    const base = { kind: "DECISION" as const, title: d.title, href, due: null, overdue: false, urgent: false };
    for (const u of d.units) {
      if (u.stance === "PENDING" && respondUnits.includes(u.unitId)) {
        items.push({
          ...base,
          id: `decision-pos-${d.id}-${u.unitId}`,
          ask: `Record ${u.unit.code}'s position`,
          context: `${d.refNo} · raised by ${d.originUnit.code}`,
        });
      }
    }
    const stances = d.units.map((u) => u.stance);
    const objected = stances.includes("OBJECT");
    if (isLeadership ? objected : canConcludeDecision(user, { originUnitId: d.originUnitId, stances })) {
      items.push({
        ...base,
        id: `decision-conclude-${d.id}`,
        ask: isLeadership ? "Settle: a unit objected" : "Conclude: all units have answered",
        context: `${d.refNo} · raised by ${d.originUnit.code}`,
        urgent: isLeadership,
      });
    }
  }

  // Decision Actions
  for (const a of actions) {
    items.push({
      id: `action-${a.id}`,
      kind: "DECISION_ACTION",
      ask: "Report action taken",
      title: a.title,
      context: `${a.decision.refNo} · ${a.decision.title}`,
      href: `/dashboard/decisions?open=${a.decision.id}`,
      due: iso(a.dueDate),
      overdue: past(a.dueDate),
      urgent: false,
    });
  }

  // Resource Bookings
  for (const b of bookings) {
    items.push({
      id: `booking-${b.id}`,
      kind: "BOOKING",
      ask: "Approve or decline venue/resource",
      title: `${b.resource.name} for ${b.requestingUnit.code}`,
      context: `${b.refNo} · ${b.purpose}`,
      href: "/dashboard/resources?tab=approve",
      due: iso(b.startAt),
      overdue: past(b.startAt),
      urgent: false,
    });
  }

  // Rule Proposals
  for (const p of proposals) {
    items.push({
      id: `proposal-${p.id}`,
      kind: "PROPOSAL",
      ask: "Deliberate on rule proposal",
      title: p.title,
      context: p.originUnit ? `Proposed by ${p.originUnit.code}` : "Rule proposal",
      href: "/dashboard/proposals",
      due: null,
      overdue: false,
      urgent: false,
    });
  }

  // Compute "1-Blocker Away" student roll numbers for WSJF critical-path boost
  const allLockedClearances = await prisma.noDuesClearance
    .findMany({
      where: { admitCardStatus: { not: "UNLOCKED" } },
      select: {
        rollNo: true,
        accountsStatus: true,
        libraryStatus: true,
        hostelStatus: true,
        labStatus: true,
        proctorStatus: true,
      },
    })
    .catch(() => []);

  const oneBlockerAwayRolls = new Set<string>();
  for (const nd of allLockedClearances) {
    const uncleared = [
      nd.accountsStatus,
      nd.libraryStatus,
      nd.hostelStatus,
      nd.labStatus,
      nd.proctorStatus,
    ].filter((s) => s !== "CLEARED").length;
    if (uncleared === 1) {
      oneBlockerAwayRolls.add(nd.rollNo);
    }
  }

  return scoreAndRankWorkItemsWSJF(items, { oneBlockerAwayRolls });
}
