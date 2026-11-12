import {
  PrismaClient,
  GlobalRole,
  UnitRole,
  UnitType,
  Priority,
  ReadinessStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays } from "date-fns";

const prisma = new PrismaClient();

// ===========================================================================
// CONFIGURATION, NOT CODE (spec §5): swap these arrays to reshape the system
// for any institution — CGU, a 40-branch university, or a small college.
// ===========================================================================

// --- Units: code, name, type, optional parent ------------------------------
const UNITS: {
  code: string;
  name: string;
  type: UnitType;
  parent?: string;
  description?: string;
  location?: string;
  phone?: string;
  email?: string;
}[] = [
  // Academic (students belong to the leaf branches)
  { code: "SOE",  name: "School of Engineering",                    type: "ACADEMIC" },
  { code: "CSE",  name: "B.Tech Computer Science & Engineering",    type: "ACADEMIC", parent: "SOE" },
  { code: "AIML", name: "B.Tech CSE (AI & Machine Learning)",       type: "ACADEMIC", parent: "SOE" },
  { code: "ECE",  name: "B.Tech Electronics & Communication Engg.", type: "ACADEMIC", parent: "SOE" },
  { code: "EEE",  name: "B.Tech Electrical & Electronics Engg.",    type: "ACADEMIC", parent: "SOE" },
  { code: "ME",   name: "B.Tech Mechanical Engineering",            type: "ACADEMIC", parent: "SOE" },
  { code: "CE",   name: "B.Tech Civil Engineering",                 type: "ACADEMIC", parent: "SOE" },
  { code: "SOM",  name: "School of Management",                     type: "ACADEMIC" },
  { code: "MBA",  name: "Master of Business Administration",        type: "ACADEMIC", parent: "SOM" },

  // Administrative offices
  {
    code: "REG", name: "Registrar / General Administration", type: "ADMIN_OFFICE",
    description: "General administration, records and institutional correspondence.",
    location: "Admin Block, GF", phone: "011-2345-6700", email: "registrar@campus.edu",
  },
  {
    code: "EXAM", name: "Examination (Controller of Examinations)", type: "ADMIN_OFFICE",
    description: "Examinations, results, enrollment verification and hall allocation.",
    location: "Block A, Room 101", phone: "011-2345-6789", email: "exam@campus.edu",
  },
  {
    code: "ACCT", name: "Accounts & Finance", type: "ADMIN_OFFICE",
    description: "Fees, receipts, financial verification and audits.",
    location: "Block B, Room 201", phone: "011-2345-6780", email: "accounts@campus.edu",
  },
  {
    code: "ADMSN", name: "Admissions", type: "ADMIN_OFFICE",
    description: "Admissions, enrollment lists and student onboarding.",
    location: "Block C, Room 101", phone: "011-2345-6781", email: "admissions@campus.edu",
  },

  // Support services
  {
    code: "LIB", name: "Library", type: "SUPPORT_SERVICE",
    description: "Books, memberships, clearances and reading resources.",
    location: "Main Block, GF", phone: "011-2345-6782", email: "library@campus.edu",
  },
  { code: "HOSTB",  name: "Hostel (Boys)",          type: "SUPPORT_SERVICE", email: "hostel.boys@campus.edu" },
  { code: "HOSTG",  name: "Hostel (Girls)",         type: "SUPPORT_SERVICE", email: "hostel.girls@campus.edu" },
  { code: "TRANS",  name: "Transport",              type: "SUPPORT_SERVICE", email: "transport@campus.edu" },
  { code: "HEALTH", name: "Health Centre",          type: "SUPPORT_SERVICE", email: "health@campus.edu" },
  {
    code: "SPORTS", name: "Sports / Gymkhana", type: "SUPPORT_SERVICE",
    description: "Sports facilities, events and equipment.",
    location: "Sports Complex", phone: "011-2345-6783", email: "sports@campus.edu",
  },
  { code: "IT", name: "IT & Network Services", type: "SUPPORT_SERVICE", email: "it@campus.edu" },

  // Statutory committees & cells
  { code: "GRIEV", name: "Grievance Redressal Cell",                type: "STATUTORY_COMMITTEE", email: "grievance@campus.edu" },
  { code: "ARAG",  name: "Anti-Ragging Committee",                  type: "STATUTORY_COMMITTEE", email: "antiragging@campus.edu" },
  { code: "ICC",   name: "Internal Complaints Committee (ICC)",     type: "STATUTORY_COMMITTEE", email: "icc@campus.edu" },
  { code: "SCST",  name: "SC/ST Cell",                              type: "STATUTORY_COMMITTEE", email: "scst@campus.edu" },
  { code: "IQAC",  name: "Internal Quality Assurance Cell (IQAC)",  type: "STATUTORY_COMMITTEE", email: "iqac@campus.edu" },
  { code: "TNP",   name: "Training & Placement Cell",               type: "STATUTORY_COMMITTEE", email: "placements@campus.edu" },
];

// --- Coordination graph: dependent needs prerequisite first ------------------
const DEPENDENCIES: { dependent: string; prerequisite: string; note: string }[] = [
  { dependent: "EXAM",  prerequisite: "ADMSN", note: "Hall allocation needs the enrollment list from Admissions." },
  { dependent: "EXAM",  prerequisite: "ACCT",  note: "Exam admit cards require fee clearance from Accounts." },
  { dependent: "EXAM",  prerequisite: "LIB",   note: "Admit cards require library no-dues." },
  { dependent: "ACCT",  prerequisite: "ADMSN", note: "Fee accounts depend on the admitted-student list." },
  { dependent: "HOSTB", prerequisite: "ACCT",  note: "Hostel allotment needs hostel-fee confirmation." },
  { dependent: "HOSTG", prerequisite: "ACCT",  note: "Hostel allotment needs hostel-fee confirmation." },
  { dependent: "TNP",   prerequisite: "EXAM",  note: "Placement eligibility needs results/transcripts from Examination." },
  { dependent: "TNP",   prerequisite: "ACCT",  note: "Placement clearance needs no-dues from Accounts." },
];

// --- Sample people (Membership is created from this) -------------------------
const PEOPLE: {
  name: string;
  email: string;
  role: GlobalRole;
  password: string;
  unit?: string;
  unitRole?: UnitRole;
  title?: string;
}[] = [
  { name: "Campus Administrator", email: "admin@campus.edu",     role: "SUPER_ADMIN", password: "Admin@1234" },
  { name: "Registrar",            email: "registrar@campus.edu", role: "LEADERSHIP",  password: "Lead@1234", unit: "REG",  unitRole: "HEAD", title: "Registrar" },
  { name: "Dr. R. Mehta",         email: "coe@campus.edu",       role: "STAFF",       password: "Head@1234", unit: "EXAM", unitRole: "HEAD", title: "Controller of Examinations" },
  { name: "Mrs. A. Verma",        email: "accounts@campus.edu",  role: "STAFF",       password: "Head@1234", unit: "ACCT", unitRole: "HEAD", title: "Finance Officer" },
  { name: "Prof. I. Sheikh",      email: "cse.hod@campus.edu",   role: "STAFF",       password: "Head@1234", unit: "CSE",  unitRole: "HEAD", title: "HoD, CSE" },
  // Part 3 demo positions — the §9 allow/deny matrix uses these.
  { name: "Sunita Rao",           email: "exam.staff@campus.edu", role: "STAFF",      password: "Staff@1234", unit: "EXAM", unitRole: "STAFF",  title: "Examination Clerk" },
  { name: "Mr. K. Iyer",          email: "acct.deputy@campus.edu",role: "STAFF",      password: "Staff@1234", unit: "ACCT", unitRole: "DEPUTY", title: "Deputy Finance Officer" },
  { name: "Ms. P. Das",           email: "reg.clerk@campus.edu",  role: "STAFF",      password: "Staff@1234", unit: "REG",  unitRole: "STAFF",  title: "Records Clerk" },
  { name: "Dr. N. Kaur",          email: "arag.member@campus.edu",role: "STAFF",      password: "Staff@1234", unit: "ARAG", unitRole: "MEMBER", title: "Committee Member" },
  { name: "Dr. M. Joshi",         email: "iqac.member@campus.edu",role: "STAFF",      password: "Staff@1234", unit: "IQAC", unitRole: "MEMBER", title: "IQAC Coordinator" },
];

// --- Request catalog (Part 2, spec §6): data, not logic ----------------------
// `ownerUnit` is a Unit code from Part 1. Extend or swap per college.
const REQUEST_TYPES: {
  code: string;
  name: string;
  category: string;
  ownerUnit: string;
  slaHours: number;
  isConfidential?: boolean;
  requiresAttachment?: boolean;
  isOfficialRecord?: boolean;
  description?: string;
}[] = [
  // Documents — official records: a clerk prepares, only an approver releases
  // (Part 3 §5: resolve additionally requires record.release).
  { code: "BONAFIDE",   name: "Bonafide Certificate",       category: "Documents",   ownerUnit: "REG",   slaHours: 48,  isOfficialRecord: true },
  { code: "TRANSCRIPT", name: "Transcript / Marksheet",     category: "Documents",   ownerUnit: "EXAM",  slaHours: 120, isOfficialRecord: true },
  { code: "MIGRATION",  name: "Migration Certificate",      category: "Documents",   ownerUnit: "EXAM",  slaHours: 120, isOfficialRecord: true },
  // Finance
  { code: "FEE_REFUND", name: "Fee Refund",                 category: "Finance",     ownerUnit: "ACCT",  slaHours: 168 },
  { code: "FEE_QUERY",  name: "Fee / Receipt Query",        category: "Finance",     ownerUnit: "ACCT",  slaHours: 72 },
  { code: "SCHOLARSHIP",name: "Scholarship / Freeship",     category: "Finance",     ownerUnit: "ACCT",  slaHours: 240 },
  // Examination
  { code: "REVAL",      name: "Revaluation Request",        category: "Examination", ownerUnit: "EXAM",  slaHours: 240 },
  // Hostel / facilities
  { code: "HOSTEL",     name: "Hostel Issue",               category: "Hostel",      ownerUnit: "HOSTB", slaHours: 72 },
  { code: "TRANSPORT",  name: "Transport / Bus Pass",       category: "Facilities",  ownerUnit: "TRANS", slaHours: 72 },
  { code: "IT_ACCESS",  name: "Portal / Login Issue",       category: "Facilities",  ownerUnit: "IT",    slaHours: 48 },
  // Grievances & statutory (confidential where required)
  { code: "GRIEVANCE",  name: "General Grievance",          category: "Grievance",   ownerUnit: "GRIEV", slaHours: 168 },
  { code: "RAGGING",    name: "Ragging Complaint",          category: "Grievance",   ownerUnit: "ARAG",  slaHours: 24,  isConfidential: true },
  { code: "HARASSMENT", name: "Harassment Complaint (ICC)", category: "Grievance",   ownerUnit: "ICC",   slaHours: 24,  isConfidential: true },
];

// --- Sample students (StudentProfile) ----------------------------------------
const STUDENTS: {
  name: string;
  email: string;
  password: string;
  rollNo: string;
  branch: string;
  batchYear: number;
  currentSemester: number;
  section: string;
  isHosteller: boolean;
  homeState: string;
}[] = [
  { name: "Raghav Verma",      email: "raghav@campus.edu", password: "Student@1234", rollNo: "2601020001", branch: "CSE",  batchYear: 2026, currentSemester: 1, section: "G1", isHosteller: true,  homeState: "Odisha" },
  { name: "Aarav Sharma",      email: "s1@campus.edu", password: "Student@1234", rollNo: "2301020001", branch: "CSE",  batchYear: 2023, currentSemester: 5, section: "A", isHosteller: true,  homeState: "Assam" },
  { name: "Diya Patel",        email: "s2@campus.edu", password: "Student@1234", rollNo: "2301040014", branch: "ECE",  batchYear: 2023, currentSemester: 5, section: "B", isHosteller: false, homeState: "Odisha" },
  { name: "Priyanka Mohanty",  email: "s3@campus.edu", password: "Student@1234", rollNo: "2301020002", branch: "CSE",  batchYear: 2023, currentSemester: 5, section: "A", isHosteller: false, homeState: "Odisha" },
  { name: "Rohan Verma",       email: "s4@campus.edu", password: "Student@1234", rollNo: "2301020003", branch: "CSE",  batchYear: 2023, currentSemester: 5, section: "A", isHosteller: true,  homeState: "Bihar" },
  { name: "Sneha Nayak",       email: "s5@campus.edu", password: "Student@1234", rollNo: "2401020041", branch: "CSE",  batchYear: 2024, currentSemester: 3, section: "B", isHosteller: false, homeState: "Odisha" },
  { name: "Kunal Chatterjee",  email: "s6@campus.edu", password: "Student@1234", rollNo: "2401020042", branch: "CSE",  batchYear: 2024, currentSemester: 3, section: "B", isHosteller: true,  homeState: "West Bengal" },
  { name: "Harshvardhan Roy",  email: "s7@campus.edu", password: "Student@1234", rollNo: "2201020015", branch: "AIML", batchYear: 2022, currentSemester: 7, section: "A", isHosteller: true,  homeState: "West Bengal" },
  { name: "Vikramaditya Jena", email: "s8@campus.edu", password: "Student@1234", rollNo: "2301040015", branch: "ECE",  batchYear: 2023, currentSemester: 5, section: "A", isHosteller: true,  homeState: "Odisha" },
];

// ===========================================================================
// Seed logic (spec §6.2): units first, then dependencies, then people +
// memberships, then students — plus a few demo notices on the new model.
// ===========================================================================

async function main() {
  console.log("🌱 Seeding CampusSync database (units + coordination graph)...");

  // --- Clean slate (FK-safe order) -----------------------------------------
  await prisma.groupTimetableConfig.deleteMany().catch(() => {});
  await prisma.campusRoomBlueprint.deleteMany().catch(() => {});
  await prisma.examRoomRequisition.deleteMany().catch(() => {});
  await prisma.groupTimetableSlot.deleteMany().catch(() => {});
  await prisma.officialCertificate.deleteMany().catch(() => {});
  await prisma.placementDrive.deleteMany().catch(() => {});
  await prisma.roomAllocation.deleteMany().catch(() => {});
  await prisma.gatePassRequest.deleteMany().catch(() => {});
  await prisma.noDuesClearance.deleteMany().catch(() => {});
  await prisma.sharedDataTableLog.deleteMany().catch(() => {});
  await prisma.sharedDataTableAccess.deleteMany().catch(() => {});
  await prisma.sharedDataTable.deleteMany().catch(() => {});
  await prisma.classroomComment.deleteMany().catch(() => {});
  await prisma.classroomSubmissionFile.deleteMany().catch(() => {});
  await prisma.classroomSubmission.deleteMany().catch(() => {});
  await prisma.classroomAttachment.deleteMany().catch(() => {});
  await prisma.classroomItem.deleteMany().catch(() => {});
  await prisma.classroomEnrollment.deleteMany().catch(() => {});
  await prisma.classroomTopic.deleteMany().catch(() => {});
  await prisma.classroom.deleteMany().catch(() => {});
  await prisma.proposalComment.deleteMany().catch(() => {});
  await prisma.proposalSignal.deleteMany().catch(() => {});
  await prisma.proposalUnitInvolvement.deleteMany().catch(() => {});
  await prisma.proposalCohortScope.deleteMany().catch(() => {});
  await prisma.ruleProposal.deleteMany().catch(() => {});
  await prisma.feeRecord.deleteMany().catch(() => {});
  await prisma.attendanceSummary.deleteMany().catch(() => {});
  await prisma.noticeOutcome.deleteMany();
  await prisma.hardshipFact.deleteMany();
  await prisma.knowledgeChunk.deleteMany();
  await prisma.academicCalendarEntry.deleteMany();
  await prisma.requestEvent.deleteMany();
  await prisma.requestAttachment.deleteMany();
  await prisma.request.deleteMany();
  await prisma.requestType.deleteMany();
  await prisma.counter.deleteMany();
  await prisma.noticeAcknowledgment.deleteMany();
  await prisma.noticeCohortTarget.deleteMany();
  await prisma.noticeTarget.deleteMany();
  await prisma.notice.deleteMany();
  await prisma.noticeTemplate.deleteMany();
  await prisma.unitVoice.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.user.deleteMany();
  await prisma.unitDependency.deleteMany();
  await prisma.unit.deleteMany();

  // --- 1. Units (parents before children — creation order in the array) ----
  const unitByCode = new Map<string, string>();
  for (const u of UNITS) {
    const parentId = u.parent ? unitByCode.get(u.parent) : undefined;
    if (u.parent && !parentId) {
      throw new Error(
        `Seed config error: unit "${u.code}" lists parent "${u.parent}" before it is defined`
      );
    }
    const unit = await prisma.unit.create({
      data: {
        code: u.code,
        name: u.name,
        type: u.type,
        parentId: parentId ?? null,
        description: u.description ?? null,
        location: u.location ?? null,
        phone: u.phone ?? null,
        email: u.email ?? null,
      },
    });
    unitByCode.set(u.code, unit.id);
  }
  console.log(`✅ Created ${UNITS.length} units`);

  // --- 2. Coordination graph ------------------------------------------------
  for (const d of DEPENDENCIES) {
    const dependentId = unitByCode.get(d.dependent);
    const prerequisiteId = unitByCode.get(d.prerequisite);
    if (!dependentId || !prerequisiteId) {
      throw new Error(
        `Seed config error: dependency ${d.dependent} → ${d.prerequisite} references an unknown unit code`
      );
    }
    await prisma.unitDependency.create({
      data: { dependentId, prerequisiteId, note: d.note },
    });
  }
  console.log(`✅ Created ${DEPENDENCIES.length} coordination edges`);

  // --- 3. People + memberships ----------------------------------------------
  const hash = (plain: string) => bcrypt.hashSync(plain, 10);
  const userByEmail = new Map<string, string>();

  for (const p of PEOPLE) {
    const user = await prisma.user.create({
      data: {
        name: p.name,
        email: p.email,
        password: hash(p.password),
        role: p.role,
      },
    });
    userByEmail.set(p.email, user.id);

    if (p.unit) {
      const unitId = unitByCode.get(p.unit);
      if (!unitId) {
        throw new Error(
          `Seed config error: person "${p.email}" references unknown unit "${p.unit}"`
        );
      }
      await prisma.membership.create({
        data: {
          userId: user.id,
          unitId,
          role: p.unitRole ?? "STAFF",
          title: p.title ?? null,
        },
      });
    }
  }
  console.log(`✅ Created ${PEOPLE.length} people (with memberships)`);

  // --- 4. Students + profiles -----------------------------------------------
  for (const s of STUDENTS) {
    const branchUnitId = unitByCode.get(s.branch);
    if (!branchUnitId) {
      throw new Error(
        `Seed config error: student "${s.rollNo}" references unknown branch "${s.branch}"`
      );
    }
    const user = await prisma.user.create({
      data: {
        name: s.name,
        email: s.email,
        password: hash(s.password),
        role: "STUDENT",
        studentProfile: {
          create: {
            rollNo: s.rollNo,
            branchUnitId,
            batchYear: s.batchYear,
            currentSemester: s.currentSemester,
            section: s.section,
            isHosteller: s.isHosteller,
            homeState: s.homeState,
          },
        },
      },
    });
    userByEmail.set(s.email, user.id);
  }
  console.log(`✅ Created ${STUDENTS.length} students (with profiles)`);

  // --- 5. Demo notices on the new model ---------------------------------
  const adminId = userByEmail.get("admin@campus.edu")!;
  const id = (code: string) => unitByCode.get(code)!;
  const now = new Date();

  // Notice 1: targets EXAM + ACCT, public, cohort: all CSE 5th-sem Sec A.
  await prisma.notice.create({
    data: {
      title: "Fee Form Submission Deadline",
      content:
        "All students must submit the fees updation form before the deadline.\n\n" +
        "Accounts & Finance must prepare fee receipts and verification slips.\n\n" +
        "The Examination office must cross-check enrollment status before processing.",
      priority: Priority.HIGH,
      isPublic: true,
      deadline: addDays(now, 7),
      createdById: adminId,
      targets: {
        create: [{ unitId: id("ACCT") }, { unitId: id("EXAM") }],
      },
      // No cohort rows = reaches every student (null/absent means "all").
    },
  });

  // Notice 2: exam schedule — EXAM + ADMSN targeted, cohort = sem 5 across
  // branches; pre-seeded acknowledgments demonstrate the readiness engine.
  const notice2 = await prisma.notice.create({
    data: {
      title: "Annual Examination Schedule Published",
      content:
        "The annual examination schedule has been released. All units to prepare accordingly.",
      priority: Priority.NORMAL,
      isPublic: true,
      deadline: addDays(now, 14),
      createdById: adminId,
      targets: {
        create: [{ unitId: id("EXAM") }, { unitId: id("ADMSN") }],
      },
      cohortTargets: {
        create: [{ semester: 5 }], // all branches, semester 5, all sections
      },
    },
  });

  await prisma.noticeAcknowledgment.create({
    data: {
      noticeId: notice2.id,
      unitId: id("EXAM"),
      acknowledgedById: userByEmail.get("coe@campus.edu")!,
      readinessStatus: ReadinessStatus.READY,
      readinessNote: "Exam hall allocation complete, invigilators assigned",
    },
  });
  await prisma.noticeAcknowledgment.create({
    data: {
      noticeId: notice2.id,
      unitId: id("ADMSN"),
      acknowledgedById: userByEmail.get("admin@campus.edu")!,
      readinessStatus: ReadinessStatus.PREPARING,
      readinessNote: "Student enrollment list being compiled, ready by day before deadline",
    },
  });

  // Notice 3: CSE-only cohort example (branch + semester + section).
  await prisma.notice.create({
    data: {
      title: "CSE 5th Semester Lab Allocation — Section A",
      content:
        "Section A of CSE 5th semester reports to the new AI lab from Monday. " +
        "IT & Network Services must provision lab accounts beforehand.",
      priority: Priority.NORMAL,
      isPublic: true,
      deadline: addDays(now, 5),
      createdById: adminId,
      targets: {
        create: [{ unitId: id("CSE") }, { unitId: id("IT") }],
      },
      cohortTargets: {
        create: [
          { branchUnitId: id("CSE"), semester: 5, section: "A", batchYear: 2023 },
        ],
      },
    },
  });

  // Notice 4: internal financial audit (private — staff only).
  await prisma.notice.create({
    data: {
      title: "Internal Financial Audit",
      content:
        "An internal financial audit will be conducted. Accounts & Finance must prepare all " +
        "ledgers, fee collection records and reconciliation statements for review.",
      priority: Priority.HIGH,
      isPublic: false,
      deadline: addDays(now, 3),
      createdById: adminId,
      targets: {
        create: [{ unitId: id("ACCT") }],
      },
    },
  });

  console.log("✅ Created 4 notices (with cohort targets + 2 pre-seeded acknowledgments)");

  // --- 6. Request catalog (Part 2, spec §6) ---------------------------------
  for (const t of REQUEST_TYPES) {
    const ownerUnitId = unitByCode.get(t.ownerUnit);
    if (!ownerUnitId) {
      throw new Error(
        `Seed config error: request type "${t.code}" references unknown unit "${t.ownerUnit}"`
      );
    }
    await prisma.requestType.create({
      data: {
        code: t.code,
        name: t.name,
        category: t.category,
        ownerUnitId,
        slaHours: t.slaHours,
        isConfidential: t.isConfidential ?? false,
        requiresAttachment: t.requiresAttachment ?? false,
        isOfficialRecord: t.isOfficialRecord ?? false,
        description: t.description ?? null,
      },
    });
  }
  console.log(`✅ Created ${REQUEST_TYPES.length} request types (the catalog)`);

  // --- 7. Demo tickets — show the tracker, the SLA clock and confidentiality.
  const hours = (n: number) => n * 60 * 60 * 1000;
  let seq = 0;
  const nextTicket = () => {
    seq += 1;
    return `REQ-${now.getFullYear()}-${String(seq).padStart(6, "0")}`;
  };
  await prisma.counter.create({
    data: { key: `REQ-${now.getFullYear()}`, value: 4 },
  });

  const s1 = userByEmail.get("s1@campus.edu")!;
  const s2 = userByEmail.get("s2@campus.edu")!;
  const typeOf = (code: string) =>
    prisma.requestType.findUniqueOrThrow({ where: { code } });

  // a) Fresh BONAFIDE — SUBMITTED, clock running.
  {
    const t = await typeOf("BONAFIDE");
    await prisma.request.create({
      data: {
        ticketNo: nextTicket(),
        typeId: t.id,
        requesterId: s1,
        ownerUnitId: t.ownerUnitId,
        status: "SUBMITTED",
        title: "Bonafide certificate for passport application",
        body: "I need a bonafide certificate addressed to the Regional Passport Office. Roll no CSE2023001.",
        slaDueAt: new Date(now.getTime() + hours(t.slaHours)),
        events: {
          create: [
            {
              type: "CREATED",
              message: `Request submitted to Registrar / General Administration · SLA ${t.slaHours}h.`,
              actorName: "Aarav Sharma",
              actorRole: "STUDENT",
            },
          ],
        },
      },
    });
  }

  // b) FEE_REFUND — IN_PROGRESS with a public update and an internal note.
  {
    const t = await typeOf("FEE_REFUND");
    await prisma.request.create({
      data: {
        ticketNo: nextTicket(),
        typeId: t.id,
        requesterId: s1,
        ownerUnitId: t.ownerUnitId,
        assigneeId: userByEmail.get("accounts@campus.edu")!,
        status: "IN_PROGRESS",
        title: "Refund of duplicate semester fee payment",
        body: "Paid the semester fee twice on the portal (txn IDs 88231 and 88232). Requesting refund of the duplicate.",
        slaDueAt: new Date(now.getTime() + hours(t.slaHours) - hours(20)),
        openedAt: new Date(now.getTime() - hours(20)),
        createdAt: new Date(now.getTime() - hours(20)),
        events: {
          create: [
            {
              type: "CREATED",
              message: `Request submitted to Accounts & Finance · SLA ${t.slaHours}h.`,
              actorName: "Aarav Sharma",
              actorRole: "STUDENT",
              createdAt: new Date(now.getTime() - hours(20)),
            },
            {
              type: "STATUS_CHANGE",
              message: "Picked up by Mrs. A. Verma (Accounts & Finance) — in progress.",
              actorName: "Mrs. A. Verma",
              actorRole: "STAFF",
              createdAt: new Date(now.getTime() - hours(18)),
            },
            {
              type: "COMMENT",
              message: "Cross-checking both transactions with the payment gateway report.",
              actorName: "Mrs. A. Verma",
              actorRole: "STAFF",
              visibility: "INTERNAL",
              createdAt: new Date(now.getTime() - hours(17)),
            },
            {
              type: "COMMENT",
              message: "Both payments located. Refund initiated to the original payment method — allow 3–5 working days.",
              actorName: "Mrs. A. Verma",
              actorRole: "STAFF",
              createdAt: new Date(now.getTime() - hours(2)),
            },
          ],
        },
      },
    });
  }

  // c) HOSTEL — overdue and unescalated: the SLA sweep demo (it will breach
  //    this ticket and escalate to the Registrar via the parent chain).
  {
    const t = await typeOf("HOSTEL");
    await prisma.request.create({
      data: {
        ticketNo: nextTicket(),
        typeId: t.id,
        requesterId: s1,
        ownerUnitId: t.ownerUnitId,
        status: "SUBMITTED",
        title: "Water leakage in Room 214, Boys Hostel",
        body: "Continuous leakage from the bathroom ceiling since last week; the room wall is soaked.",
        slaDueAt: new Date(now.getTime() - hours(8)), // already past due
        openedAt: new Date(now.getTime() - hours(80)),
        createdAt: new Date(now.getTime() - hours(80)),
        events: {
          create: [
            {
              type: "CREATED",
              message: `Request submitted to Hostel (Boys) · SLA ${t.slaHours}h.`,
              actorName: "Aarav Sharma",
              actorRole: "STUDENT",
              createdAt: new Date(now.getTime() - hours(80)),
            },
          ],
        },
      },
    });
  }

  // d) Confidential RAGGING complaint — visible ONLY to the Anti-Ragging
  //    Committee and the requester (hard data-layer rule, spec §5).
  {
    const t = await typeOf("RAGGING");
    await prisma.request.create({
      data: {
        ticketNo: nextTicket(),
        typeId: t.id,
        requesterId: s2,
        ownerUnitId: t.ownerUnitId,
        status: "SUBMITTED",
        isConfidential: true,
        priority: Priority.URGENT,
        title: "Ragging incident near the hostel mess",
        body: "Reporting an incident involving seniors near the mess on Tuesday evening. Details withheld here; available to the committee.",
        slaDueAt: new Date(now.getTime() + hours(t.slaHours)),
        events: {
          create: [
            {
              type: "CREATED",
              message: `Confidential request submitted to Anti-Ragging Committee · SLA ${t.slaHours}h.`,
              actorName: "Student",
              actorRole: "STUDENT",
            },
          ],
        },
      },
    });
  }

  console.log("✅ Created 4 demo requests (incl. 1 overdue for the SLA sweep, 1 confidential)");

  // --- 8. Guardian memory (Phase 4): calendar, rulebook, hardship ledger ----
  // Academic calendar — powers the deterministic date/load checks (§2.4).
  await prisma.academicCalendarEntry.createMany({
    data: [
      {
        kind: "EXAM",
        title: "End-semester examinations (Sem 5)",
        semester: 5,
        startDate: addDays(now, 10),
        endDate: addDays(now, 20),
      },
      {
        kind: "FEE_WINDOW",
        title: "Semester fee payment window",
        startDate: addDays(now, 25),
        endDate: addDays(now, 40),
      },
      {
        kind: "HOLIDAY",
        title: "Mid-semester break",
        startDate: addDays(now, 45),
        endDate: addDays(now, 52),
      },
    ],
  });

  // Rulebook / statutory chunks — incl. two HARD rules carrying machine-
  // checkable CHECK directives for the deterministic backstop (§4.4).
  await prisma.knowledgeChunk.createMany({
    data: [
      {
        source: "STATUTORY",
        title: "Minimum notice period for fee deadlines",
        sourceRef: "Rule 4.2",
        isHardRule: true,
        content:
          "No fee-related deadline may give students less than 15 days' notice from the date of publication. " +
          "Shorter windows have repeatedly forced emergency travel and penalised outstation students.\n" +
          "CHECK: min_lead_days=15 match=fee",
      },
      {
        source: "STATUTORY",
        title: "No student deadlines inside examination windows",
        sourceRef: "Rule 7.1",
        isHardRule: true,
        content:
          "Administrative deadlines requiring student action must not fall within a scheduled examination window " +
          "for the affected cohort. Exams take absolute precedence over administrative compliance.\n" +
          "CHECK: no_deadline_in_calendar kind=EXAM",
      },
      {
        source: "POLICY",
        title: "Outstation travel lead time",
        sourceRef: "Policy TR-9",
        content:
          "Any notice requiring physical presence on campus must allow at least 21 days where the affected " +
          "audience includes hostellers from outside the state — confirmed rail tickets routinely require " +
          "three weeks' booking, longer during monsoon and festival seasons.",
      },
      {
        source: "DECISION",
        title: "Precedent: fee deadline extended after verified travel hardships (2025)",
        sourceRef: "Circular 2025-118",
        content:
          "In the 2025 winter term, a 7-day fee deadline drew 23 verified can't-comply reports from " +
          "North-East hosteller cohorts; the deadline was extended by 14 days and the Registrar directed " +
          "that future fee windows respect Rule 4.2 strictly.",
      },
    ],
  });

  // Verified-hardship ledger (§2.2) — distilled facts, never raw complaints.
  await prisma.hardshipFact.createMany({
    data: [
      {
        sourceType: "COMPLIANCE_REPORT",
        sourceIds: [],
        branchUnitId: null,
        category: "Travel",
        condition:
          "Hostellers from the North-East cannot obtain confirmed train tickets on less than ~30 days' notice, especially in monsoon season.",
        severity: "HIGH",
        isRecurring: true,
        occurrences: 4,
        firstSeenAt: addDays(now, -180),
        lastSeenAt: addDays(now, -20),
        evidenceLinks: [],
      },
      {
        sourceType: "COMPLIANCE_REPORT",
        sourceIds: [],
        branchUnitId: id("CSE"),
        category: "Exam load",
        condition:
          "CSE semester-5 students face stacked lab submissions in the two weeks before end-semester exams; extra administrative deadlines in that window go widely unmet.",
        severity: "MEDIUM",
        isRecurring: true,
        occurrences: 2,
        firstSeenAt: addDays(now, -120),
        lastSeenAt: addDays(now, -30),
        evidenceLinks: [],
      },
    ],
  });

  // Verified compliance reports — raw material for the §3 curation pipeline.
  const feeNotice = await prisma.notice.findFirst({
    where: { title: "Fee Form Submission Deadline" },
    select: { id: true },
  });
  if (feeNotice) {
    await prisma.complianceReport.createMany({
      data: [
        {
          noticeId: feeNotice.id,
          reason: "TRAVEL",
          note: "I'm a hosteller from Assam; no confirmed tickets available within the window.",
          authorName: "Aarav Sharma",
          canComplyBy: addDays(now, 18),
          verifierStatus: "VERIFIED",
          verifierConfidence: 86,
          verifierReasoning:
            "Rail availability checks confirm no confirmed berths on the Guwahati corridor inside 14 days.",
          verifiedAt: now,
        },
        {
          noticeId: feeNotice.id,
          reason: "TRAVEL",
          note: "Same issue from Odisha — tatkal is the only option and it routinely fails.",
          authorName: "Diya Patel",
          canComplyBy: addDays(now, 15),
          verifierStatus: "PLAUSIBLE",
          verifierConfidence: 64,
          verifierReasoning: "Seasonal demand on the route supports the claim.",
          verifiedAt: now,
        },
      ],
    });
  }

  // A past-deadline archived notice so the outcome loop (§2.3) has work to do.
  await prisma.notice.create({
    data: {
      title: "Library No-Dues Submission (last term)",
      content: "All final-semester students to clear library dues before the term closes.",
      priority: Priority.NORMAL,
      isPublic: true,
      status: "ARCHIVED",
      deadline: addDays(now, -30),
      createdAt: addDays(now, -45),
      createdById: adminId,
      targets: { create: [{ unitId: id("LIB") }] },
    },
  });

  console.log("✅ Guardian memory seeded: 3 calendar entries, 4 knowledge chunks (2 hard rules), 2 hardship facts, 2 verified reports, 1 past notice");
  // --- Seed sample AttendanceSummary, FeeRecord & Google Classroom -----------
  const s1Id = userByEmail.get("s1@campus.edu");
  const s2Id = userByEmail.get("s2@campus.edu");
  const s3Id = userByEmail.get("s3@campus.edu");
  const s4Id = userByEmail.get("s4@campus.edu");
  const cseHodId = userByEmail.get("cse.hod@campus.edu") ?? adminId;

  const attData = [
    { uid: s1Id, pct: 88, fee: "PAID", due: 0 },
    { uid: s2Id, pct: 91, fee: "PAID", due: 0 },
    { uid: s3Id, pct: 84, fee: "PAID", due: 0 },
    { uid: s4Id, pct: 68, fee: "PARTIAL", due: 18500 },
  ];
  for (const row of attData) {
    if (!row.uid) continue;
    await prisma.attendanceSummary.upsert({
      where: { studentId_term: { studentId: row.uid, term: "Odd 2026-27" } },
      update: { percentage: row.pct },
      create: { studentId: row.uid, term: "Odd 2026-27", percentage: row.pct },
    });
    await prisma.feeRecord.create({
      data: {
        studentId: row.uid,
        term: "Odd 2026-27",
        amountDue: 95000,
        amountPaid: 95000 - row.due,
        status: row.fee,
      },
    });
  }

  const daaClass = await prisma.classroom.create({
    data: {
      name: "Design & Analysis of Algorithms",
      subjectCode: "CS30101",
      section: "A",
      room: "NB-204",
      semester: 5,
      description: "Core CSE 5th Semester course covering Asymptotic Complexity, Divide & Conquer, Dynamic Programming, Greedy & Graph Algorithms.",
      joinCode: "cgu5daa",
      bannerTheme: "indigo",
      unitId: id("CSE"),
      createdById: cseHodId,
      enrollments: {
        create: [
          { userId: cseHodId, role: "TEACHER" },
          ...(s1Id ? [{ userId: s1Id, role: "STUDENT" as const }] : []),
          ...(s3Id ? [{ userId: s3Id, role: "STUDENT" as const }] : []),
          ...(s4Id ? [{ userId: s4Id, role: "STUDENT" as const }] : []),
        ],
      },
    },
  });

  const topicNotes = await prisma.classroomTopic.create({
    data: {
      classroomId: daaClass.id,
      name: "Lecture Notes & Study Material",
      sortOrder: 1,
    },
  });
  const topicAssign = await prisma.classroomTopic.create({
    data: {
      classroomId: daaClass.id,
      name: "Assignments & Lab Sheets",
      sortOrder: 2,
    },
  });

  await prisma.classroomItem.create({
    data: {
      classroomId: daaClass.id,
      authorId: cseHodId,
      type: "ANNOUNCEMENT",
      title: "Welcome to CS30101 — Design & Analysis of Algorithms",
      description: "Welcome to our CampusSync Classroom! Lecture slides, lab sheets, and assignment turn-ins for Semester 5 CSE Section A will be posted here. Class Join Code: cgu5daa",
      isPinned: true,
    },
  });

  await prisma.classroomItem.create({
    data: {
      classroomId: daaClass.id,
      topicId: topicNotes.id,
      authorId: cseHodId,
      type: "MATERIAL",
      title: "Module 1 & 2 Complete Lecture Notes (Master Theorem & Divide-and-Conquer)",
      description: "Reference notes and solved recurrence relation examples for Mid-Sem and End-Sem preparation.",
    },
  });

  await prisma.classroomItem.create({
    data: {
      classroomId: daaClass.id,
      topicId: topicAssign.id,
      authorId: cseHodId,
      type: "ASSIGNMENT",
      title: "Assignment 1: Implement Dijkstra & Bellman-Ford Shortest Path in C++/Python",
      description: "Submit your source code and time-complexity analysis PDF comparing Dijkstra and Bellman-Ford on sparse vs dense graphs.",
      points: 100,
      dueDate: addDays(now, 7),
    },
  });

  console.log("✅ Seeded Google Classroom (CS30101 · Join Code: cgu5daa) + 8 students + attendance/fee records");
  // --- Seed sample Inter-Department Shared Airtable Data Table ---------------
  await prisma.sharedDataTable.create({
    data: {
      title: "Odd Sem 2026-27 — Cross-Department Exam Eligibility, Fee & Recta Tracker",
      subtitle: "Shared between CSE (Owner), Examination & Accounts (Can Edit), and Library/Placement (View Only)",
      ownerUnitId: id("CSE"),
      createdById: cseHodId,
      lastEditedById: cseHodId,
      lastEditedByName: "Prof. I. Sheikh",
      lastEditedUnitCode: "CSE",
      groupByColId: "col-sem",
      subGroupByColId: "col-cat",
      sortColId: "col-roll",
      sortDir: "asc",
      version: 2,
      isInstitutionWide: true,
      columns: [
        { id: "col-roll", name: "Roll No", type: "text" },
        { id: "col-name", name: "Student Name", type: "text" },
        { id: "col-branch", name: "Branch", type: "select", options: ["CSE", "AIML", "ECE", "ME"] },
        { id: "col-sem", name: "Semester", type: "select", options: ["3rd Sem", "5th Sem", "7th Sem"] },
        { id: "col-sec", name: "Section", type: "select", options: ["Sec A", "Sec B"] },
        { id: "col-cat", name: "Category", type: "select", options: ["Regular", "Recta / Backlog", "Remedial"] },
        { id: "col-fee", name: "Accounts Clearance", type: "select", options: ["Cleared", "Pending Fee", "Scholarship Hold"] },
        { id: "col-room", name: "Exam Hall (CoE)", type: "text" },
        { id: "col-admit", name: "Admit Card Issued", type: "checkbox" },
      ],
      rows: [
        {
          id: "sr-1",
          cells: {
            "col-roll": "2301020001",
            "col-name": "Aarav Sharma",
            "col-branch": "CSE",
            "col-sem": "5th Sem",
            "col-sec": "Sec A",
            "col-cat": "Regular",
            "col-fee": "Cleared",
            "col-room": "NB-101",
            "col-admit": true,
          },
        },
        {
          id: "sr-2",
          cells: {
            "col-roll": "2301020002",
            "col-name": "Priyanka Mohanty",
            "col-branch": "CSE",
            "col-sem": "5th Sem",
            "col-sec": "Sec A",
            "col-cat": "Regular",
            "col-fee": "Cleared",
            "col-room": "NB-101",
            "col-admit": true,
          },
        },
        {
          id: "sr-3",
          cells: {
            "col-roll": "2301020003",
            "col-name": "Rohan Verma",
            "col-branch": "CSE",
            "col-sem": "5th Sem",
            "col-sec": "Sec A",
            "col-cat": "Recta / Backlog",
            "col-fee": "Pending Fee",
            "col-room": "ME-204 (Recta)",
            "col-admit": false,
          },
        },
        {
          id: "sr-4",
          cells: {
            "col-roll": "2401020041",
            "col-name": "Sneha Nayak",
            "col-branch": "CSE",
            "col-sem": "3rd Sem",
            "col-sec": "Sec B",
            "col-cat": "Regular",
            "col-fee": "Cleared",
            "col-room": "CS-202",
            "col-admit": true,
          },
        },
      ],
      shares: {
        create: [
          { unitId: id("EXAM"), accessLevel: "EDIT" },
          { unitId: id("ACCT"), accessLevel: "EDIT" },
          { unitId: id("ADMSN"), accessLevel: "EDIT" },
          { unitId: id("LIB"), accessLevel: "VIEW" },
          { unitId: id("TNP"), accessLevel: "VIEW" },
        ],
      },
      editLogs: {
        create: [
          {
            actorId: cseHodId,
            actorName: "Prof. I. Sheikh",
            unitCode: "CSE",
            summary: "Published table & granted EDIT access to EXAM, ACCT, ADMSN and VIEW access to LIB, TNP",
            version: 1,
          },
          {
            actorId: userByEmail.get("coe@campus.edu") ?? cseHodId,
            actorName: "Dr. R. Mehta",
            unitCode: "EXAM",
            summary: "Allocated Exam Halls (NB-101, ME-204) for Regular & Recta groups",
            version: 2,
          },
        ],
      },
    },
  });

  console.log("✅ Seeded Inter-Department Shared Airtable Data Table (CSE + EXAM + ACCT + LIB)");

  // --- Seed Phase 10: Unified University Operations --------------------------
  const allStudents = await prisma.studentProfile.findMany({
    include: { user: true, branch: true },
    orderBy: { rollNo: "asc" },
  });

  const demoStudentMeta: Record<string, {
    cgpa: number;
    backlogs: number;
    proctorName: string;
    proctorEmail: string;
    hostelName: string;
    hostelRoom: string;
    examHall: string;
    examSeat: string;
    accountsStatus: string;
    accountsNote?: string;
    libraryStatus: string;
    libraryNote?: string;
    hostelStatus: string;
    labStatus: string;
    proctorStatus: string;
    admitStatus: string;
  }> = {
    "2301020001": {
      cgpa: 8.74, backlogs: 0, proctorName: "Prof. I. Sheikh", proctorEmail: "cse.hod@campus.edu",
      hostelName: "Aryabhatta Boys Hostel", hostelRoom: "B-204", examHall: "NB-101", examSeat: "Seat A-14",
      accountsStatus: "CLEARED", libraryStatus: "CLEARED", hostelStatus: "CLEARED", labStatus: "CLEARED", proctorStatus: "CLEARED", admitStatus: "UNLOCKED",
    },
    "2301020002": {
      cgpa: 9.12, backlogs: 0, proctorName: "Prof. I. Sheikh", proctorEmail: "cse.hod@campus.edu",
      hostelName: "Day Scholar", hostelRoom: "N/A", examHall: "NB-101", examSeat: "Seat A-15",
      accountsStatus: "CLEARED", libraryStatus: "CLEARED", hostelStatus: "CLEARED", labStatus: "CLEARED", proctorStatus: "CLEARED", admitStatus: "UNLOCKED",
    },
    "2301020003": {
      cgpa: 6.45, backlogs: 2, proctorName: "Prof. I. Sheikh", proctorEmail: "cse.hod@campus.edu",
      hostelName: "Aryabhatta Boys Hostel", hostelRoom: "B-310", examHall: "ME-204 (Recta Hall)", examSeat: "Seat R-04",
      accountsStatus: "PENDING", accountsNote: "Odd Sem balance ₹18,500 overdue",
      libraryStatus: "HOLD", libraryNote: "Overdue book: Intro to Algorithms (CLRS)",
      hostelStatus: "CLEARED", labStatus: "CLEARED", proctorStatus: "PENDING", admitStatus: "LOCKED_DUES",
    },
    "2301040014": {
      cgpa: 8.38, backlogs: 0, proctorName: "Dr. R. Mehta", proctorEmail: "coe@campus.edu",
      hostelName: "Day Scholar", hostelRoom: "N/A", examHall: "CS-201", examSeat: "Seat B-08",
      accountsStatus: "CLEARED", libraryStatus: "CLEARED", hostelStatus: "CLEARED", labStatus: "CLEARED", proctorStatus: "CLEARED", admitStatus: "UNLOCKED",
    },
  };

  for (let i = 0; i < allStudents.length; i++) {
    const sp = allStudents[i];
    const meta = demoStudentMeta[sp.rollNo] || {
      cgpa: 7.85 + (i % 3) * 0.35,
      backlogs: i === 5 ? 1 : 0,
      proctorName: "Prof. I. Sheikh",
      proctorEmail: "cse.hod@campus.edu",
      hostelName: sp.isHosteller ? "Aryabhatta Boys Hostel" : "Day Scholar",
      hostelRoom: sp.isHosteller ? `C-10${i + 1}` : "N/A",
      examHall: i % 2 === 0 ? "NB-101" : "CS-201",
      examSeat: `Seat B-${10 + i}`,
      accountsStatus: "CLEARED",
      libraryStatus: "CLEARED",
      hostelStatus: "CLEARED",
      labStatus: "CLEARED",
      proctorStatus: "CLEARED",
      admitStatus: "UNLOCKED",
    };

    await prisma.studentProfile.update({
      where: { id: sp.id },
      data: {
        proctorName: meta.proctorName,
        proctorEmail: meta.proctorEmail,
        cgpa: meta.cgpa,
        activeBacklogs: meta.backlogs,
        hostelName: meta.hostelName,
        hostelRoom: meta.hostelRoom,
        examHall: meta.examHall,
        examSeat: meta.examSeat,
        examDate: "26.10.2026",
        examSitting: "1st Sitting (10:00 AM - 12:00 Noon)",
        admitCardIssued: meta.admitStatus === "UNLOCKED",
      },
    });

    await prisma.noDuesClearance.create({
      data: {
        studentId: sp.userId,
        rollNo: sp.rollNo,
        studentName: sp.user.name,
        branchCode: sp.branch.code,
        semester: sp.currentSemester,
        section: sp.section || "A",
        term: "Odd 2026-27",
        accountsStatus: meta.accountsStatus,
        accountsNote: meta.accountsNote ?? null,
        libraryStatus: meta.libraryStatus,
        libraryNote: meta.libraryNote ?? null,
        hostelStatus: meta.hostelStatus,
        labStatus: meta.labStatus,
        proctorStatus: meta.proctorStatus,
        examHall: meta.examHall,
        examSeat: meta.examSeat,
        examDate: "26.10.2026",
        examSitting: "1st Sitting (10:00 AM - 12:00 Noon)",
        admitCardStatus: meta.admitStatus,
      },
    });
  }

  if (s1Id) {
    await prisma.gatePassRequest.createMany({
      data: [
        {
          passNo: "GP-2026-00101",
          studentId: s1Id,
          rollNo: "2301020001",
          studentName: "Aarav Sharma",
          branchCode: "CSE",
          semester: 5,
          hostelName: "Aryabhatta Boys Hostel",
          hostelRoom: "B-204",
          passType: "OVERNIGHT_HOSTEL",
          reason: "Attending ACM ICPC Regional Hackathon & visiting family in Guwahati",
          destination: "Bhubaneswar Railway Station / Guwahati",
          fromDate: "2026-11-14",
          toDate: "2026-11-17",
          parentPhone: "+91-9864011223",
          proctorStatus: "APPROVED",
          proctorBy: "Prof. I. Sheikh (CSE Proctor)",
          proctorNote: "Attendance is 88% (>75%). Approved for hackathon.",
          wardenStatus: "APPROVED",
          wardenBy: "Chief Warden (HOSTB)",
          wardenNote: "Verified parent consent via phone. Out-pass issued.",
          securityQrCode: "CGU-GATEPASS-GP-2026-00101-VERIFIED",
        },
        ...(s4Id
          ? [
              {
                passNo: "GP-2026-00102",
                studentId: s4Id,
                rollNo: "2301020003",
                studentName: "Rohan Verma",
                branchCode: "CSE",
                semester: 5,
                hostelName: "Aryabhatta Boys Hostel",
                hostelRoom: "B-310",
                passType: "MEDICAL_CONDONATION",
                reason: "Medical fever recovery & attendance condonation request (68% -> 75%)",
                destination: "Campus Health Centre / Hostel B-310",
                fromDate: "2026-11-10",
                toDate: "2026-11-12",
                parentPhone: "+91-9431022334",
                proctorStatus: "PENDING",
                wardenStatus: "PENDING",
              },
            ]
          : []),
      ],
    });

    await prisma.officialCertificate.create({
      data: {
        certNo: "CGU/REG/BON/2026/001",
        studentId: s1Id,
        rollNo: "2301020001",
        studentName: "Aarav Sharma",
        branchCode: "CSE",
        semester: 5,
        certType: "BONAFIDE",
        purpose: "National Scholarship Portal (NSP) & Education Loan Verification",
        status: "ISSUED",
        approvedBy: "Registrar (REG)",
        verifyCode: "CGU-BON-2301020001-994A",
      },
    });
  }

  await prisma.roomAllocation.createMany({
    data: [
      {
        roomNo: "NB-101",
        building: "New Academic Block",
        capacity: 60,
        date: "26.10.2026",
        timeSlot: "10:00 AM - 12:00 Noon",
        purpose: "EXAM_SITTING",
        title: "Mid-Term Sitting Arrangement (CSE Sem 5 - MA203)",
        unitCode: "EXAM",
        bookedBy: "Dr. R. Mehta (CoE)",
        studentCount: 45,
      },
      {
        roomNo: "CS-201",
        building: "Computer Science Block",
        capacity: 50,
        date: "26.10.2026",
        timeSlot: "10:00 AM - 12:00 Noon",
        purpose: "EXAM_SITTING",
        title: "Mid-Term Sitting Arrangement (ECE/CSIT - CY201/CY202)",
        unitCode: "EXAM",
        bookedBy: "Dr. R. Mehta (CoE)",
        studentCount: 45,
      },
      {
        roomNo: "CS-201",
        building: "Computer Science Block",
        capacity: 50,
        date: "26.10.2026",
        timeSlot: "10:00 AM - 12:00 Noon",
        purpose: "RECTA_REMEDIAL",
        title: "CSE Recta / Backlog Extra Lab Session (CS30101)",
        unitCode: "CSE",
        bookedBy: "Prof. I. Sheikh (HoD CSE)",
        studentCount: 22,
      },
      {
        roomNo: "ME-204",
        building: "Mechanical Block",
        capacity: 40,
        date: "26.10.2026",
        timeSlot: "02:00 PM - 04:00 PM",
        purpose: "EXAM_SITTING",
        title: "2nd Sitting Backlog & Recta Examination",
        unitCode: "EXAM",
        bookedBy: "Dr. R. Mehta (CoE)",
        studentCount: 32,
      },
    ],
  });

  await prisma.placementDrive.createMany({
    data: [
      {
        companyName: "TCS Digital & Prime",
        roleTitle: "Systems Engineer / Digital Innovator",
        packageCtc: "7.0 - 11.5 LPA",
        driveDate: "2026-11-22",
        venueRoom: "TNP Auditorium, Block C",
        minCgpa: 7.5,
        maxBacklogs: 0,
        minAttendance: 75,
        eligibleBranches: ["CSE", "AIML", "ECE"],
        eligibleSemester: 5,
        status: "OPEN",
        appliedRollNos: ["2301020001", "2301020002"],
      },
      {
        companyName: "Infosys Specialist Programmer",
        roleTitle: "Specialist Programmer (SP) & DSE",
        packageCtc: "9.5 LPA",
        driveDate: "2026-11-28",
        venueRoom: "Central Computer Centre (NB-101)",
        minCgpa: 7.0,
        maxBacklogs: 0,
        minAttendance: 75,
        eligibleBranches: ["CSE", "AIML", "ECE", "EEE"],
        eligibleSemester: 5,
        status: "OPEN",
        appliedRollNos: ["2301020001"],
      },
      {
        companyName: "Capgemini Exceller",
        roleTitle: "Software Analyst (All Branches)",
        packageCtc: "5.75 - 7.5 LPA",
        driveDate: "2026-12-04",
        venueRoom: "Placement Seminar Hall",
        minCgpa: 6.0,
        maxBacklogs: 2,
        minAttendance: 65,
        eligibleBranches: ["CSE", "AIML", "ECE", "EEE", "ME", "CE"],
        eligibleSemester: 5,
        status: "OPEN",
        appliedRollNos: ["2301020001", "2301020003"],
      },
    ],
  });

  console.log("✅ Seeded Phase 10 Unified University Operations (No-Dues, Proctor Gate-Passes, Room Conflict Guard, Placement Drives, Certificates)");
  console.log("🎉 Seed complete!");
  console.log("\nLogin credentials:");
  console.log("  Super Admin  → admin@campus.edu     / Admin@1234");
  console.log("  Leadership   → registrar@campus.edu / Lead@1234   (Registrar — escalation target)");
  console.log("  CoE (EXAM)   → coe@campus.edu       / Head@1234");
  console.log("  Accounts     → accounts@campus.edu  / Head@1234");
  console.log("  CSE HoD      → cse.hod@campus.edu   / Head@1234");
  console.log("  EXAM clerk   → exam.staff@campus.edu / Staff@1234  (STAFF: drafts + processes)");
  console.log("  ACCT deputy  → acct.deputy@campus.edu/ Staff@1234  (DEPUTY: publishes + resolves)");
  console.log("  REG clerk    → reg.clerk@campus.edu  / Staff@1234  (prepares; can't release records)");
  console.log("  ARAG member  → arag.member@campus.edu/ Staff@1234  (confidential committee work)");
  console.log("  IQAC member  → iqac.member@campus.edu/ Staff@1234  (knowledge.manage + quality dashboard)");
  console.log("  Student      → s1@campus.edu        / Student@1234 (or just open /student)");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("❌ Seed failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
