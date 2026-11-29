import { prisma } from "@/lib/prisma";

let workspaceBootstrapped = false;

/**
 * Self-healing bootstrapper for Phase 12 Employee Workspace tables.
 * Ensures that even if PostgreSQL was started without running `npx prisma db push`
 * or `npx prisma db seed`, every table exists and has realistic starter data.
 */
export async function ensureWorkspaceTables(): Promise<void> {
  if (workspaceBootstrapped) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "InAppNotification" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "kind" TEXT NOT NULL DEFAULT 'SYSTEM',
        "title" TEXT NOT NULL,
        "body" TEXT NOT NULL,
        "href" TEXT NOT NULL DEFAULT '/dashboard/my-work',
        "actorName" TEXT,
        "unitCode" TEXT,
        "isRead" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OfficialFile" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "fileNo" TEXT NOT NULL UNIQUE,
        "title" TEXT NOT NULL,
        "category" TEXT NOT NULL DEFAULT 'BUDGET_APPROVAL',
        "subject" TEXT NOT NULL,
        "noteBody" TEXT NOT NULL,
        "amountInr" DOUBLE PRECISION,
        "originUnitId" TEXT NOT NULL,
        "raisedById" TEXT NOT NULL,
        "raisedByName" TEXT NOT NULL,
        "priority" TEXT NOT NULL DEFAULT 'NORMAL',
        "status" TEXT NOT NULL DEFAULT 'IN_REVIEW',
        "currentStepOrder" INTEGER NOT NULL DEFAULT 1,
        "qrVerifyCode" TEXT NOT NULL UNIQUE,
        "finalSanctionNo" TEXT,
        "completedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OfficialFileStep" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "fileId" TEXT NOT NULL,
        "stepOrder" INTEGER NOT NULL,
        "unitId" TEXT NOT NULL,
        "deskLabel" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'WAITING',
        "actedByName" TEXT,
        "remarks" TEXT,
        "signatureStamp" TEXT,
        "actedAt" TIMESTAMP(3),
        "dueAt" TIMESTAMP(3),
        UNIQUE("fileId", "stepOrder")
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "WorkroomChannel" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "slug" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "unitId" TEXT,
        "badge" TEXT NOT NULL DEFAULT 'CROSS-DEPT',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "WorkroomMessage" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "authorId" TEXT NOT NULL,
        "authorName" TEXT NOT NULL,
        "authorRoleTitle" TEXT,
        "unitCode" TEXT,
        "body" TEXT NOT NULL,
        "mentionedUnitCode" TEXT,
        "linkedRef" TEXT,
        "convertedTaskRef" TEXT,
        "isPinned" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CounterToken" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "tokenNo" TEXT NOT NULL UNIQUE,
        "unitCode" TEXT NOT NULL,
        "unitName" TEXT NOT NULL,
        "studentId" TEXT NOT NULL,
        "rollNo" TEXT NOT NULL,
        "studentName" TEXT NOT NULL,
        "branchCode" TEXT NOT NULL DEFAULT 'CSE',
        "purpose" TEXT NOT NULL,
        "slotWindow" TEXT NOT NULL DEFAULT '11:00 AM - 11:30 AM',
        "status" TEXT NOT NULL DEFAULT 'WAITING',
        "deskCounter" TEXT NOT NULL DEFAULT 'Window 1',
        "handledByName" TEXT,
        "calledAt" TIMESTAMP(3),
        "completedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ClassroomCheckInCode" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "classroomId" TEXT NOT NULL,
        "otpCode" TEXT NOT NULL,
        "lectureDate" TEXT NOT NULL,
        "topicCovered" TEXT NOT NULL,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "checkedInStudentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "createdByName" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AutopilotRule" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "code" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "scheduleCron" TEXT NOT NULL,
        "ownerUnitCode" TEXT NOT NULL DEFAULT 'ALL',
        "isEnabled" BOOLEAN NOT NULL DEFAULT true,
        "lastRunAt" TIMESTAMP(3),
        "lastSummary" TEXT,
        "totalRuns" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AutopilotLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "ruleId" TEXT NOT NULL,
        "triggeredBy" TEXT NOT NULL,
        "itemsAffected" INTEGER NOT NULL DEFAULT 0,
        "summary" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Phase 13 Self-Healing Columns & Tables (DoFP, Priority Queue, Leave Delegation, EWS Radar)
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "OfficialFile"
        ADD COLUMN IF NOT EXISTS "dofpTier" TEXT NOT NULL DEFAULT 'DEPARTMENTAL_SANCTION',
        ADD COLUMN IF NOT EXISTS "autoRoutedReason" TEXT;
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      ALTER TABLE "CounterToken"
        ADD COLUMN IF NOT EXISTS "priorityLane" TEXT NOT NULL DEFAULT 'REGULAR',
        ADD COLUMN IF NOT EXISTS "serviceCategory" TEXT NOT NULL DEFAULT 'DOCUMENT_ATTESTATION',
        ADD COLUMN IF NOT EXISTS "estimatedWaitMins" INTEGER NOT NULL DEFAULT 5;
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "StaffLeaveDelegation" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "staffName" TEXT NOT NULL,
        "unitId" TEXT,
        "unitCode" TEXT NOT NULL DEFAULT 'CSE',
        "delegateUserId" TEXT,
        "delegateName" TEXT NOT NULL,
        "fromDate" TEXT NOT NULL,
        "toDate" TEXT NOT NULL,
        "reason" TEXT NOT NULL DEFAULT 'Official Conference / Duty Leave',
        "autoDelegateFiles" BOOLEAN NOT NULL DEFAULT true,
        "autoSubstituteClasses" BOOLEAN NOT NULL DEFAULT true,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "StudentRiskIntervention" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "rollNo" TEXT NOT NULL UNIQUE,
        "studentName" TEXT NOT NULL,
        "branchCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 1,
        "riskScore" INTEGER NOT NULL DEFAULT 0,
        "riskBand" TEXT NOT NULL DEFAULT 'MODERATE_WATCH',
        "riskFactors" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "recommendedAction" TEXT NOT NULL,
        "ownerUnitCode" TEXT NOT NULL DEFAULT 'ACADEMIC',
        "assignedToName" TEXT,
        "status" TEXT NOT NULL DEFAULT 'OPEN',
        "resolutionNote" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 1. Ensure all 6 Autopilot Rules exist (idempotent upsert so existing DBs gain Phase 13 rules)
    const starterRules = [
      {
        code: "MORNING_BRIEF",
        name: "9:00 AM WSJF Employee Daily Agenda & Morning Brief",
        description:
          "Scores pending tickets, notices, green-sheet files, and due approvals via WSJF + Dependency Centrality into each employee's Morning Desk.",
        scheduleCron: "Daily · 09:00 AM",
        ownerUnitCode: "ALL",
      },
      {
        code: "RECTA_ATTENDANCE_SCAN",
        name: "Weekly <75% Attendance Early-Warning & Proctor Alert",
        description:
          "Scans live AttendanceSummary records, flags students below 75%, updates Proctor review notes, and notifies both student and proctor automatically.",
        scheduleCron: "Fridays · 05:00 PM",
        ownerUnitCode: "ACADEMIC",
      },
      {
        code: "EWS_RISK_RADAR",
        name: "Multi-Factor Predictive Student Early-Warning (EWS) Radar",
        description:
          "Computes 0–100 composite risk scores combining Attendance, Backlogs, CGPA, Fee Balance & Library Holds to trigger early Proctor counseling.",
        scheduleCron: "Daily · 06:00 PM",
        ownerUnitCode: "IQAC",
      },
      {
        code: "FILE_DELEGATION_ESCALATOR",
        name: "e-Office Green-Sheet SLA & Out-of-Office Acting-Charge Router",
        description:
          "Detects Green-Sheet files stalled past desk SLA or sitting at an officer on leave, alerting the Acting-Charge Delegate & Registrar.",
        scheduleCron: "Every 2 Hours",
        ownerUnitCode: "REG",
      },
      {
        code: "DEADLINE_SLA_CHASER",
        name: "Automatic Notice Readiness & Ticket SLA Chaser",
        description:
          "Nudges units with unacknowledged notices due within 48h and escalates overdue student/inter-department tickets without manual follow-up.",
        scheduleCron: "Every 4 Hours",
        ownerUnitCode: "REG",
      },
      {
        code: "AUTO_ADMIT_UNLOCK",
        name: "Instant Multi-Dept No-Dues -> Hall Ticket Auto-Unlocker",
        description:
          "Continuously reconciles verified Fee UTRs, cleared Library/Lab logs, and Proctor status to unlock locked Admit Cards automatically.",
        scheduleCron: "Continuous · Every Sweep",
        ownerUnitCode: "EXAM",
      },
    ];
    for (const r of starterRules) {
      await prisma.autopilotRule
        .upsert({
          where: { code: r.code },
          update: {},
          create: r,
        })
        .catch(() => {});
    }

    // 2. Seed default Workroom Channels if empty
    const channelCount = await prisma.workroomChannel.count().catch(() => 0);
    if (channelCount === 0) {
      const [units, staffUsers] = await Promise.all([
        prisma.unit.findMany({ where: { isActive: true } }),
        prisma.user.findMany({ where: { role: { not: "STUDENT" } }, take: 5 }),
      ]);
      const byCode = new Map(units.map((u) => [u.code, u]));
      const starterChannels = [
        {
          slug: "campus-coord",
          name: "#campus-coordination",
          description: "Live cross-department coordination between Registrar, Exam Cell, Accounts, Hostels, and HoDs.",
          unitId: null,
          badge: "ALL UNITS",
        },
        {
          slug: "exam-control",
          name: "#exam-seat-and-bundles",
          description: "Controller of Examinations, invigilation swaps, room shifts, and hall ticket readiness.",
          unitId: byCode.get("EXAM")?.id ?? null,
          badge: "EXAM",
        },
        {
          slug: "accounts-clearance",
          name: "#accounts-and-no-dues",
          description: "Fast UTR verification, scholarship disbursement queries, and fee clearance handshakes.",
          unitId: byCode.get("ACCT")?.id ?? null,
          badge: "ACCT",
        },
        {
          slug: "academic-hods",
          name: "#hod-and-proctor-council",
          description: "Academic branch heads, proctors, substitute teaching, and curriculum file movement.",
          unitId: byCode.get("CSE")?.id ?? null,
          badge: "ACADEMIC",
        },
      ];

      for (const ch of starterChannels) {
        await prisma.workroomChannel
          .upsert({
            where: { slug: ch.slug },
            update: {},
            create: ch,
          })
          .catch(() => {});
      }

      const coordChan = await prisma.workroomChannel.findUnique({
        where: { slug: "campus-coord" },
      });
      if (coordChan && staffUsers.length >= 2) {
        await prisma.workroomMessage
          .createMany({
            data: [
              {
                channelId: coordChan.id,
                authorId: staffUsers[0].id,
                authorName: staffUsers[0].name,
                authorRoleTitle: "University Coordination",
                unitCode: "REG",
                body: "Good morning team! Odd Semester Hall Ticket clearance is live. @ACCT and @LIB please clear verified returns directly from your Morning Desk.",
                mentionedUnitCode: "ACCT",
                isPinned: true,
              },
              {
                channelId: coordChan.id,
                authorId: staffUsers[1].id,
                authorName: staffUsers[1].name,
                authorRoleTitle: "Department Lead",
                unitCode: "EXAM",
                body: "SmartSeat room charts for NB-101 to NB-110 are published. Any displaced regular classes have been shifted to BS-001..BS-004 automatically.",
                mentionedUnitCode: "CSE",
                linkedRef: "ALLOC-EXAM-2610-NB101",
              },
            ],
          })
          .catch(() => {});
      }
    }

    // 3. Seed starter Official Green-Sheet Files if empty
    const fileCount = await prisma.officialFile.count().catch(() => 0);
    if (fileCount === 0) {
      const [units, staffUsers] = await Promise.all([
        prisma.unit.findMany({ where: { isActive: true } }),
        prisma.user.findMany({ where: { role: { not: "STUDENT" } }, take: 6 }),
      ]);
      const cse = units.find((u) => u.code === "CSE") || units[0];
      const acct = units.find((u) => u.code === "ACCT") || units[0];
      const reg = units.find((u) => u.code === "REG") || units[0];
      const proposer = staffUsers.find((u) => u.email.includes("cse")) || staffUsers[0];

      if (cse && acct && reg && proposer) {
        const f1 = await prisma.officialFile
          .create({
            data: {
              fileNo: "FILE-CGU-2026-0001",
              title: "Smart India Hackathon Internal Nodal Round — Refreshment & Auditorium Sanction",
              category: "EVENT_PROPOSAL",
              subject: "Financial sanction of ₹45,000 & Main Auditorium allotment for 36-hour SIH Nodal Hackathon",
              noteBody:
                "1. Dept of CSE is hosting the 36-hour Smart India Hackathon nodal selection for 65 student teams.\n2. HoD CSE has endorsed the mentor roster.\n3. Submitted to Accounts (ACCT) for ₹45,000 budget concurrence and Registrar (REG) for final administrative sanction.",
              amountInr: 45000,
              originUnitId: cse.id,
              raisedById: proposer.id,
              raisedByName: proposer.name,
              priority: "URGENT",
              status: "IN_REVIEW",
              currentStepOrder: 2,
              qrVerifyCode: "CGU-FILE-2026-0001-SIH",
            },
          })
          .catch(() => null);

        if (f1) {
          await prisma.officialFileStep
            .createMany({
              data: [
                {
                  fileId: f1.id,
                  stepOrder: 1,
                  unitId: cse.id,
                  deskLabel: "1. HoD CSE Endorsement",
                  status: "APPROVED",
                  actedByName: proposer.name,
                  remarks: "Recommended. Faculty invigilators assigned for overnight mentoring.",
                  signatureStamp: `E-SIGNED · ${proposer.name} (CSE) · Verified`,
                  actedAt: new Date(Date.now() - 3600_000 * 5),
                },
                {
                  fileId: f1.id,
                  stepOrder: 2,
                  unitId: acct.id,
                  deskLabel: "2. Finance & Budget Concurrence (ACCT)",
                  status: "PENDING",
                  dueAt: new Date(Date.now() + 3600_000 * 24),
                },
                {
                  fileId: f1.id,
                  stepOrder: 3,
                  unitId: reg.id,
                  deskLabel: "3. Registrar Final Administrative Order (REG)",
                  status: "WAITING",
                  dueAt: new Date(Date.now() + 3600_000 * 48),
                },
              ],
            })
            .catch(() => {});
        }
      }
    }

    // 4. Seed starter Student Counter Queue Tokens if empty
    const tokenCount = await prisma.counterToken.count().catch(() => 0);
    if (tokenCount === 0) {
      const students = await prisma.studentProfile
        .findMany({ include: { user: true, branch: true }, take: 3 })
        .catch(() => []);
      if (students.length > 0) {
        const s0 = students[0];
        const s1 = students[1] || students[0];
        await prisma.counterToken
          .createMany({
            data: [
              {
                tokenNo: "ACCT-T101",
                unitCode: "ACCT",
                unitName: "Accounts & Finance",
                studentId: s0.userId,
                rollNo: s0.rollNo,
                studentName: s0.user.name,
                branchCode: s0.branch.code,
                purpose: "Education Loan Demand Letter & Fee Structure Stamp",
                slotWindow: "10:30 AM - 11:00 AM",
                status: "WAITING",
                deskCounter: "Counter 2 (Scholarships & Loans)",
              },
              {
                tokenNo: "REG-T201",
                unitCode: "REG",
                unitName: "Registrar / Academic Records",
                studentId: s1.userId,
                rollNo: s1.rollNo,
                studentName: s1.user.name,
                branchCode: s1.branch.code,
                purpose: "Original Passport / NSP Bonafide Attestation",
                slotWindow: "11:00 AM - 11:30 AM",
                status: "WAITING",
                deskCounter: "Window 1 (Certificates)",
              },
            ],
            skipDuplicates: true,
          })
          .catch(() => {});
      }
    }

    workspaceBootstrapped = true;
  } catch (err) {
    console.warn("[workspace-bootstrap] skipped (DB offline or initializing):", err);
  }
}
