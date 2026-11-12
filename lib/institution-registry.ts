import { prisma } from "@/lib/prisma";

/**
 * Self-Healing Master Institution Registry (`lib/institution-registry.ts`)
 * -------------------------------------------------------------------------
 * Ensures that even if the user has not restarted `npm run dev` or run
 * `npx prisma generate` after an update, all foundational tables
 * (`CampusRoomBlueprint`, `GroupTimetableConfig`, `GroupTimetableSlot`,
 * `ExamRoomRequisition`, `InstitutionProfile`, `InstitutionCourse`,
 * `InstitutionSubject`) are automatically created in PostgreSQL via
 * `CREATE TABLE IF NOT EXISTS` and queried safely!
 */

export interface RoomBlueprintRecord {
  id: string;
  roomNo: string;
  building: string;
  floor: string;
  roomType: string;
  benchColumns: number;
  benchesPerColumn: number;
  totalBenches: number;
  seatsPerBench: number;
  totalCapacity: number;
  notes: string | null;
}

export interface InstitutionCourseRecord {
  id: string;
  code: string; // e.g. "CSE", "ECE", "BSC_AG", "MBA"
  name: string; // e.g. "B.Tech - Computer Science & Engineering"
  degree: string; // e.g. "B.Tech", "B.Sc.", "M.Tech", "MBA", "M.Sc."
  schoolName: string; // e.g. "School of Engineering"
  totalSemesters: number; // e.g. 8
  groupsPerSemester: number; // e.g. 10
  defaultBuilding: string; // e.g. "New Academic Block"
  homeRoomPrefix: string; // e.g. "NB-1"
}

export interface InstitutionSubjectRecord {
  id: string;
  courseCode: string;
  semester: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
}

export interface InstitutionProfileRecord {
  id: string;
  universityName: string;
  shortCode: string;
  academicYear: string;
  activeTerm: string;
  cityState: string;
  defaultGroupSize: number;
  defaultGroupsPerSem: number;
}

export const INITIAL_COURSES: Omit<InstitutionCourseRecord, "id">[] = [
  { code: "CSE", name: "B.Tech - Computer Science & Engineering", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 10, defaultBuilding: "New Academic Block", homeRoomPrefix: "NB-1" },
  { code: "AIML", name: "B.Tech - CSE (AI & Machine Learning)", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 6, defaultBuilding: "Computer Science Block", homeRoomPrefix: "CS-2" },
  { code: "CSE_DS", name: "B.Tech - CSE (Data Science)", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 4, defaultBuilding: "Computer Science Block", homeRoomPrefix: "CS-3" },
  { code: "ECE", name: "B.Tech - Electronics & Communication Engg.", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 4, defaultBuilding: "Electronics Block", homeRoomPrefix: "EC-1" },
  { code: "EEE", name: "B.Tech - Electrical & Electronics Engg.", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 3, defaultBuilding: "Electrical Block", homeRoomPrefix: "EE-1" },
  { code: "ME", name: "B.Tech - Mechanical Engineering", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 4, defaultBuilding: "Mechanical Block", homeRoomPrefix: "ME-2" },
  { code: "CE", name: "B.Tech - Civil Engineering", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 3, defaultBuilding: "Civil Block", homeRoomPrefix: "CV-1" },
  { code: "RAI", name: "B.Tech - Robotics & Artificial Intelligence", degree: "B.Tech", schoolName: "School of Engineering", totalSemesters: 8, groupsPerSemester: 2, defaultBuilding: "Mechanical Block", homeRoomPrefix: "ME-1" },
  { code: "BSC_AG", name: "B.Sc. (Hons.) Agriculture", degree: "B.Sc.", schoolName: "School of Agriculture", totalSemesters: 8, groupsPerSemester: 4, defaultBuilding: "Basic Science Block", homeRoomPrefix: "BS-0" },
  { code: "BSC_FSC", name: "B.Sc. Forensic Science", degree: "B.Sc.", schoolName: "School of Applied Sciences", totalSemesters: 6, groupsPerSemester: 2, defaultBuilding: "Basic Science Block", homeRoomPrefix: "BS-1" },
  { code: "MBA", name: "Master of Business Administration", degree: "MBA", schoolName: "School of Management", totalSemesters: 4, groupsPerSemester: 3, defaultBuilding: "Management Block", homeRoomPrefix: "MB-1" },
  { code: "MSC_BIO", name: "M.Sc. Biotechnology", degree: "M.Sc.", schoolName: "School of Applied Sciences", totalSemesters: 4, groupsPerSemester: 2, defaultBuilding: "Basic Science Block", homeRoomPrefix: "BS-2" },
  { code: "MA_ENG", name: "M.A. English & Humanities", degree: "M.A.", schoolName: "School of Humanities", totalSemesters: 4, groupsPerSemester: 2, defaultBuilding: "Basic Science Block", homeRoomPrefix: "BS-3" },
];

export const INITIAL_ROOMS: Omit<RoomBlueprintRecord, "id">[] = [
  { roomNo: "NB-101", building: "New Academic Block", floor: "1st Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 1 Home Room" },
  { roomNo: "NB-102", building: "New Academic Block", floor: "1st Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 2 Home Room" },
  { roomNo: "NB-103", building: "New Academic Block", floor: "1st Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 3 Home Room" },
  { roomNo: "NB-104", building: "New Academic Block", floor: "1st Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 4 Home Room" },
  { roomNo: "NB-105", building: "New Academic Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 5 Home Room" },
  { roomNo: "NB-106", building: "New Academic Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 6 Home Room" },
  { roomNo: "NB-107", building: "New Academic Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 7 Home Room" },
  { roomNo: "NB-108", building: "New Academic Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 8 Home Room" },
  { roomNo: "NB-109", building: "New Academic Block", floor: "3rd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 9 Home Room" },
  { roomNo: "NB-110", building: "New Academic Block", floor: "3rd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE Sem 1 · Group 10 Home Room" },
  { roomNo: "CS-201", building: "Computer Science Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE / AIML Lecture Hall" },
  { roomNo: "CS-202", building: "Computer Science Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "CSE / AIML Lecture Hall" },
  { roomNo: "CS-203", building: "Computer Science Block", floor: "2nd Floor", roomType: "LECTURE_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 3, totalCapacity: 45, notes: "ECE / CSIT Lecture Hall (3-Seater Benches)" },
  { roomNo: "BS-001", building: "Basic Science Block", floor: "Ground Floor", roomType: "EXAM_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "Vacant Reserve Hall (Agriculture / Science / Exam Shift)" },
  { roomNo: "BS-002", building: "Basic Science Block", floor: "Ground Floor", roomType: "EXAM_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "Vacant Reserve Hall (Exam & Class Shift)" },
  { roomNo: "BS-003", building: "Basic Science Block", floor: "Ground Floor", roomType: "EXAM_HALL", benchColumns: 2, benchesPerColumn: 8, totalBenches: 16, seatsPerBench: 3, totalCapacity: 48, notes: "Vacant Reserve Hall (2 Cols × 8 Benches × 3 Seats)" },
  { roomNo: "BS-004", building: "Basic Science Block", floor: "1st Floor", roomType: "EXAM_HALL", benchColumns: 4, benchesPerColumn: 5, totalBenches: 20, seatsPerBench: 2, totalCapacity: 40, notes: "Vacant Reserve Hall (Twin-Desk Exam Hall)" },
  { roomNo: "ME-204", building: "Mechanical Block", floor: "2nd Floor", roomType: "EXAM_HALL", benchColumns: 3, benchesPerColumn: 5, totalBenches: 15, seatsPerBench: 4, totalCapacity: 60, notes: "Mechanical & Robotics Lecture / Exam Hall" },
];

export const INITIAL_SUBJECTS: Omit<InstitutionSubjectRecord, "id">[] = [
  { courseCode: "CSE", semester: 1, subjectCode: "CS101", subjectName: "Programming for Problem Solving (C)", facultyName: "Prof. R. K. Sharma" },
  { courseCode: "CSE", semester: 1, subjectCode: "MA101", subjectName: "Engineering Calculus & Linear Algebra", facultyName: "Dr. S. Pattnaik" },
  { courseCode: "CSE", semester: 1, subjectCode: "PH101", subjectName: "Quantum & Semiconductor Physics", facultyName: "Dr. A. Mohapatra" },
  { courseCode: "CSE", semester: 1, subjectCode: "EE101", subjectName: "Basic Electrical & Electronics Engg.", facultyName: "Prof. K. Swain" },
  { courseCode: "CSE", semester: 1, subjectCode: "HS101", subjectName: "Technical Communication & Ethics", facultyName: "Dr. M. Chatterjee" },
  { courseCode: "CSE", semester: 1, subjectCode: "CS191", subjectName: "Computer Programming & Linux Lab", facultyName: "Prof. P. Nayak" },
  { courseCode: "CSE", semester: 5, subjectCode: "CS30101", subjectName: "Design & Analysis of Algorithms", facultyName: "Prof. I. Sheikh" },
  { courseCode: "CSE", semester: 5, subjectCode: "CS30102", subjectName: "Operating Systems & Kernel Design", facultyName: "Dr. B. Mishra" },
  { courseCode: "CSE", semester: 5, subjectCode: "CS30103", subjectName: "Computer Networks & Protocols", facultyName: "Prof. T. Das" },
  { courseCode: "CSE", semester: 5, subjectCode: "CS30104", subjectName: "Database Management Systems", facultyName: "Dr. R. Tripathy" },
  { courseCode: "AIML", semester: 3, subjectCode: "AI201", subjectName: "Probability & Statistical Machine Learning", facultyName: "Prof. S. Sen" },
  { courseCode: "AIML", semester: 3, subjectCode: "CS202", subjectName: "Data Structures & Graph Algorithms", facultyName: "Prof. I. Sheikh" },
  { courseCode: "ECE", semester: 3, subjectCode: "EC201", subjectName: "Signals & Systems", facultyName: "Dr. N. Pradhan" },
  { courseCode: "ECE", semester: 3, subjectCode: "EC202", subjectName: "Digital Logic & Verilog Design", facultyName: "Prof. V. Rao" },
  { courseCode: "ME", semester: 3, subjectCode: "ME201", subjectName: "Engineering Thermodynamics & Heat Transfer", facultyName: "Dr. P. K. Rout" },
  { courseCode: "BSC_AG", semester: 3, subjectCode: "AGRO301", subjectName: "Crop Production Technology-I (Kharif Crops)", facultyName: "Dr. B. K. Sahoo" },
  { courseCode: "BSC_FSC", semester: 3, subjectCode: "UGFSS3", subjectName: "Forensic Chemistry & Toxicology", facultyName: "Dr. R. Mohanty" },
  { courseCode: "MBA", semester: 1, subjectCode: "MB101", subjectName: "Organizational Behavior & Corporate Strategy", facultyName: "Prof. A. Sengupta" },
];

let schemaBootstrapped = false;

export async function ensureMasterTablesExist() {
  if (schemaBootstrapped) return;
  try {
    // 1. CampusRoomBlueprint table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CampusRoomBlueprint" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "roomNo" TEXT NOT NULL UNIQUE,
        "building" TEXT NOT NULL,
        "floor" TEXT NOT NULL DEFAULT '1st Floor',
        "roomType" TEXT NOT NULL DEFAULT 'LECTURE_HALL',
        "benchColumns" INTEGER NOT NULL DEFAULT 3,
        "benchesPerColumn" INTEGER NOT NULL DEFAULT 5,
        "totalBenches" INTEGER NOT NULL DEFAULT 15,
        "seatsPerBench" INTEGER NOT NULL DEFAULT 4,
        "totalCapacity" INTEGER NOT NULL DEFAULT 60,
        "notes" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. InstitutionProfile table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "InstitutionProfile" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "universityName" TEXT NOT NULL DEFAULT 'C.V. Raman Global University',
        "shortCode" TEXT NOT NULL DEFAULT 'CGU',
        "academicYear" TEXT NOT NULL DEFAULT '2026-27',
        "activeTerm" TEXT NOT NULL DEFAULT 'Odd Semester 2026-27',
        "cityState" TEXT NOT NULL DEFAULT 'Bhubaneswar, Odisha',
        "defaultGroupSize" INTEGER NOT NULL DEFAULT 60,
        "defaultGroupsPerSem" INTEGER NOT NULL DEFAULT 10,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. InstitutionCourse table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "InstitutionCourse" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "code" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "degree" TEXT NOT NULL DEFAULT 'B.Tech',
        "schoolName" TEXT NOT NULL DEFAULT 'School of Engineering',
        "totalSemesters" INTEGER NOT NULL DEFAULT 8,
        "groupsPerSemester" INTEGER NOT NULL DEFAULT 10,
        "defaultBuilding" TEXT NOT NULL DEFAULT 'New Academic Block',
        "homeRoomPrefix" TEXT NOT NULL DEFAULT 'NB-1',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. InstitutionSubject table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "InstitutionSubject" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "courseCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 1,
        "subjectCode" TEXT NOT NULL,
        "subjectName" TEXT NOT NULL,
        "facultyName" TEXT NOT NULL DEFAULT 'Department Faculty',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 5. GroupTimetableConfig table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "GroupTimetableConfig" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "courseCode" TEXT NOT NULL,
        "courseName" TEXT NOT NULL DEFAULT 'B.Tech - CSE',
        "semester" INTEGER NOT NULL,
        "groupNo" INTEGER NOT NULL,
        "homeRoomNo" TEXT NOT NULL DEFAULT 'NB-101',
        "daysJson" JSONB NOT NULL,
        "periodsJson" JSONB NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
        "updatedBy" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE("courseCode", "semester", "groupNo")
      );
    `);

    // 6. GroupTimetableSlot table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "GroupTimetableSlot" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "courseCode" TEXT NOT NULL,
        "courseName" TEXT NOT NULL,
        "semester" INTEGER NOT NULL,
        "groupNo" INTEGER NOT NULL,
        "studentCount" INTEGER NOT NULL DEFAULT 60,
        "dayOfWeek" TEXT NOT NULL,
        "timeSlot" TEXT NOT NULL,
        "subjectCode" TEXT NOT NULL,
        "subjectName" TEXT NOT NULL,
        "facultyName" TEXT NOT NULL,
        "homeRoomNo" TEXT NOT NULL,
        "building" TEXT NOT NULL DEFAULT 'New Academic Block',
        "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
        "confirmedBy" TEXT,
        "confirmedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7a. InvigilationDuty table (Engine 1)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "InvigilationDuty" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "requisitionId" TEXT NOT NULL,
        "pnrNo" TEXT NOT NULL,
        "examDate" TEXT NOT NULL,
        "dayOfWeek" TEXT NOT NULL,
        "timeSlot" TEXT NOT NULL,
        "roomNo" TEXT NOT NULL,
        "building" TEXT NOT NULL,
        "chiefFacultyName" TEXT NOT NULL,
        "chiefDept" TEXT NOT NULL DEFAULT 'CSE',
        "coFacultyName" TEXT NOT NULL,
        "coDept" TEXT NOT NULL DEFAULT 'ECE',
        "clashCheckNote" TEXT NOT NULL DEFAULT 'Verified 0 regular classes in slot',
        "status" TEXT NOT NULL DEFAULT 'ASSIGNED',
        "swapRequestedBy" TEXT,
        "swappedWith" TEXT,
        "attendanceMarked" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7b. FacultyLeaveSubstitute table (Engine 2)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "FacultyLeaveSubstitute" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "leaveDate" TEXT NOT NULL,
        "dayOfWeek" TEXT NOT NULL,
        "timeSlot" TEXT NOT NULL,
        "absentFacultyName" TEXT NOT NULL,
        "leaveReason" TEXT NOT NULL,
        "courseCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 1,
        "groupNo" INTEGER NOT NULL DEFAULT 1,
        "roomNo" TEXT NOT NULL,
        "subjectCode" TEXT NOT NULL,
        "subjectName" TEXT NOT NULL,
        "substituteFacultyName" TEXT NOT NULL,
        "substituteReason" TEXT NOT NULL DEFAULT 'Free in ChronoGrid during this slot (Same Dept)',
        "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7c. ExamHallBundleChallan table (Engine 3)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ExamHallBundleChallan" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "challanNo" TEXT NOT NULL UNIQUE,
        "requisitionId" TEXT NOT NULL,
        "roomNo" TEXT NOT NULL,
        "examDate" TEXT NOT NULL,
        "timeSlot" TEXT NOT NULL,
        "totalAllotted" INTEGER NOT NULL DEFAULT 60,
        "presentCount" INTEGER NOT NULL DEFAULT 58,
        "absentRollNos" JSONB NOT NULL,
        "ufmRollNos" JSONB NOT NULL,
        "invigilatorName" TEXT NOT NULL,
        "bundleStatus" TEXT NOT NULL DEFAULT 'SUBMITTED_TO_COE',
        "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7d. CourseFileDossier table (Engine 4)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CourseFileDossier" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "dossierNo" TEXT NOT NULL UNIQUE,
        "courseCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 1,
        "subjectCode" TEXT NOT NULL,
        "subjectName" TEXT NOT NULL,
        "facultyName" TEXT NOT NULL,
        "weeklyLectures" INTEGER NOT NULL DEFAULT 4,
        "allottedRooms" TEXT NOT NULL DEFAULT 'NB-101, NB-102',
        "avgAttendancePct" DOUBLE PRECISION NOT NULL DEFAULT 86.4,
        "rectaStudentCount" INTEGER NOT NULL DEFAULT 1,
        "assignmentsCount" INTEGER NOT NULL DEFAULT 3,
        "coPoAttainment" TEXT NOT NULL DEFAULT 'Level 2.8 / 3.0 (NBA/NAAC Compliant)',
        "remedialActionTaken" TEXT NOT NULL,
        "iqacStatus" TEXT NOT NULL DEFAULT 'VERIFIED_BY_IQAC',
        "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7e. FeeUtrVerification table (Engine 5)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "FeeUtrVerification" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "utrNumber" TEXT NOT NULL UNIQUE,
        "receiptNo" TEXT,
        "rollNo" TEXT NOT NULL,
        "studentName" TEXT NOT NULL,
        "branchCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 5,
        "amountPaid" DOUBLE PRECISION NOT NULL,
        "paymentMode" TEXT NOT NULL DEFAULT 'UPI / NEFT',
        "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
        "verifiedBy" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7f. AssetIssueLog table (Engine 6)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AssetIssueLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "issueCode" TEXT NOT NULL UNIQUE,
        "unitCode" TEXT NOT NULL,
        "assetType" TEXT NOT NULL,
        "itemTitle" TEXT NOT NULL,
        "rollNo" TEXT NOT NULL,
        "studentName" TEXT NOT NULL,
        "branchCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 5,
        "fineAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'HOLD_ACTIVE',
        "issuedBy" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 8a. ExamScriptEvaluation table (Anonymous Barcode Evaluation & OBE Marks)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ExamScriptEvaluation" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "barcodeNo" TEXT NOT NULL UNIQUE,
        "challanNo" TEXT NOT NULL,
        "rollNo" TEXT NOT NULL,
        "studentName" TEXT NOT NULL,
        "courseCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 1,
        "subjectCode" TEXT NOT NULL,
        "subjectName" TEXT NOT NULL,
        "credits" INTEGER NOT NULL DEFAULT 4,
        "internalMarks" DOUBLE PRECISION NOT NULL DEFAULT 26,
        "externalMarks" DOUBLE PRECISION NOT NULL DEFAULT 58,
        "totalMarks" DOUBLE PRECISION NOT NULL DEFAULT 84,
        "letterGrade" TEXT NOT NULL DEFAULT 'A+',
        "gradePoints" INTEGER NOT NULL DEFAULT 9,
        "co1Pct" DOUBLE PRECISION NOT NULL DEFAULT 85,
        "co2Pct" DOUBLE PRECISION NOT NULL DEFAULT 82,
        "co3Pct" DOUBLE PRECISION NOT NULL DEFAULT 88,
        "poAttainmentLevel" DOUBLE PRECISION NOT NULL DEFAULT 2.7,
        "evaluatorName" TEXT NOT NULL DEFAULT 'Prof. S. K. Nayak',
        "status" TEXT NOT NULL DEFAULT 'EVALUATED',
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 8b. StudentSemesterTranscript table (SGPA/CGPA Grade Card & ABC Ledger)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "StudentSemesterTranscript" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "transcriptNo" TEXT NOT NULL UNIQUE,
        "rollNo" TEXT NOT NULL,
        "studentName" TEXT NOT NULL,
        "courseCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 1,
        "sgpa" DOUBLE PRECISION NOT NULL DEFAULT 8.65,
        "cgpa" DOUBLE PRECISION NOT NULL DEFAULT 8.52,
        "creditsEarned" INTEGER NOT NULL DEFAULT 22,
        "activeBacklogs" INTEGER NOT NULL DEFAULT 0,
        "abcAccountId" TEXT NOT NULL,
        "resultStatus" TEXT NOT NULL DEFAULT 'PASS_FIRST_CLASS_DISTINCTION',
        "publishedStatus" TEXT NOT NULL DEFAULT 'PUBLISHED',
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 8c. PlacementDriveHub table (T&P Cell Drive & Eligibility Criteria)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PlacementDriveHub" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "driveCode" TEXT NOT NULL UNIQUE,
        "companyName" TEXT NOT NULL,
        "roleTitle" TEXT NOT NULL,
        "packageLpa" DOUBLE PRECISION NOT NULL DEFAULT 12.0,
        "driveDate" TEXT NOT NULL,
        "venueRoom" TEXT NOT NULL DEFAULT 'CS-101',
        "minCgpa" DOUBLE PRECISION NOT NULL DEFAULT 7.5,
        "maxBacklogs" INTEGER NOT NULL DEFAULT 0,
        "minAttendancePct" DOUBLE PRECISION NOT NULL DEFAULT 75.0,
        "requireNoDuesClear" BOOLEAN NOT NULL DEFAULT true,
        "eligibleCourses" TEXT NOT NULL DEFAULT 'CSE,AIML,ECE,IT',
        "shortlistedCount" INTEGER NOT NULL DEFAULT 0,
        "offeredCount" INTEGER NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'OPEN_FOR_SHORTLIST',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 8d. PlacementShortlistRecord table (1-Click Auto-Shortlisted Candidates & Offer Tracking)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PlacementShortlistRecord" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "driveCode" TEXT NOT NULL,
        "companyName" TEXT NOT NULL,
        "roleTitle" TEXT NOT NULL,
        "packageLpa" DOUBLE PRECISION NOT NULL DEFAULT 12.0,
        "rollNo" TEXT NOT NULL,
        "studentName" TEXT NOT NULL,
        "courseCode" TEXT NOT NULL,
        "semester" INTEGER NOT NULL DEFAULT 5,
        "cgpa" DOUBLE PRECISION NOT NULL DEFAULT 8.5,
        "backlogs" INTEGER NOT NULL DEFAULT 0,
        "attendancePct" DOUBLE PRECISION NOT NULL DEFAULT 88.0,
        "noDuesClear" BOOLEAN NOT NULL DEFAULT true,
        "roundStatus" TEXT NOT NULL DEFAULT 'SHORTLISTED',
        "offerRefNo" TEXT,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7. ExamRoomRequisition table
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ExamRoomRequisition" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "pnrNo" TEXT NOT NULL UNIQUE,
        "eventTitle" TEXT NOT NULL,
        "eventType" TEXT NOT NULL DEFAULT 'EXAM',
        "examDate" TEXT NOT NULL,
        "dayOfWeek" TEXT NOT NULL,
        "timeSlot" TEXT NOT NULL,
        "roomNo" TEXT NOT NULL,
        "building" TEXT NOT NULL DEFAULT 'New Academic Block',
        "roomCapacity" INTEGER NOT NULL DEFAULT 60,
        "bookedCourseA" TEXT NOT NULL,
        "bookedSubjectA" TEXT NOT NULL,
        "bookedRollStartA" TEXT NOT NULL,
        "bookedRollEndA" TEXT NOT NULL,
        "bookedCountA" INTEGER NOT NULL DEFAULT 30,
        "bookedCourseB" TEXT,
        "bookedSubjectB" TEXT,
        "bookedRollStartB" TEXT,
        "bookedRollEndB" TEXT,
        "bookedCountB" INTEGER NOT NULL DEFAULT 0,
        "displacedCourse" TEXT,
        "displacedSubject" TEXT,
        "displacedAction" TEXT NOT NULL DEFAULT 'SHIFTED_TO_VACANT',
        "shiftedToRoomNo" TEXT,
        "seatMapJson" JSONB,
        "bookedBy" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed InstitutionProfile if empty
    const profiles = await prisma.$queryRawUnsafe<InstitutionProfileRecord[]>(
      `SELECT * FROM "InstitutionProfile" LIMIT 1`
    );
    if (!profiles || profiles.length === 0) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "InstitutionProfile" ("id", "universityName", "shortCode", "academicYear", "activeTerm", "cityState", "defaultGroupSize", "defaultGroupsPerSem")
         VALUES ('inst-default', 'C.V. Raman Global University', 'CGU', '2026-27', 'Odd Semester 2026-27', 'Bhubaneswar, Odisha', 60, 10)
         ON CONFLICT ("id") DO NOTHING`
      );
    }

    // Seed CampusRoomBlueprint if empty
    const existingRooms = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT COUNT(*)::bigint as count FROM "CampusRoomBlueprint"`
    );
    if (!existingRooms || Number(existingRooms[0]?.count || 0) === 0) {
      for (const r of INITIAL_ROOMS) {
        const id = `bp-${r.roomNo.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO "CampusRoomBlueprint" ("id", "roomNo", "building", "floor", "roomType", "benchColumns", "benchesPerColumn", "totalBenches", "seatsPerBench", "totalCapacity", "notes")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT ("roomNo") DO NOTHING`,
          id,
          r.roomNo,
          r.building,
          r.floor,
          r.roomType,
          r.benchColumns,
          r.benchesPerColumn,
          r.totalBenches,
          r.seatsPerBench,
          r.totalCapacity,
          r.notes
        );
      }
    }

    // Seed InstitutionCourse if empty (and sync with Unit table!)
    const existingCourses = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT COUNT(*)::bigint as count FROM "InstitutionCourse"`
    );
    if (!existingCourses || Number(existingCourses[0]?.count || 0) === 0) {
      for (const c of INITIAL_COURSES) {
        const id = `crs-${c.code.toLowerCase()}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO "InstitutionCourse" ("id", "code", "name", "degree", "schoolName", "totalSemesters", "groupsPerSemester", "defaultBuilding", "homeRoomPrefix")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT ("code") DO NOTHING`,
          id,
          c.code,
          c.name,
          c.degree,
          c.schoolName,
          c.totalSemesters,
          c.groupsPerSemester,
          c.defaultBuilding,
          c.homeRoomPrefix
        );
        // Ensure every course also exists as an ACADEMIC Unit in the main Unit table so Notice targeting, Classrooms, and StudentProfiles stay 100% synced!
        await prisma.unit
          .upsert({
            where: { code: c.code },
            update: { name: c.name },
            create: {
              code: c.code,
              name: c.name,
              type: "ACADEMIC",
              description: `${c.degree} Program (${c.schoolName})`,
              location: c.defaultBuilding,
            },
          })
          .catch(() => {});
      }
    }

    // Seed InstitutionSubject if empty
    const existingSubjs = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT COUNT(*)::bigint as count FROM "InstitutionSubject"`
    );
    if (!existingSubjs || Number(existingSubjs[0]?.count || 0) === 0) {
      for (let i = 0; i < INITIAL_SUBJECTS.length; i++) {
        const s = INITIAL_SUBJECTS[i];
        await prisma.$executeRawUnsafe(
          `INSERT INTO "InstitutionSubject" ("id", "courseCode", "semester", "subjectCode", "subjectName", "facultyName")
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT ("id") DO NOTHING`,
          `subj-${i + 1}`,
          s.courseCode,
          s.semester,
          s.subjectCode,
          s.subjectName,
          s.facultyName
        );
      }
    }

    schemaBootstrapped = true;
  } catch (err) {
    console.warn("ensureMasterTablesExist warning:", err);
  }
}

export async function getAllRoomBlueprints(): Promise<RoomBlueprintRecord[]> {
  await ensureMasterTablesExist();
  return prisma.$queryRawUnsafe<RoomBlueprintRecord[]>(
    `SELECT "id", "roomNo", "building", "floor", "roomType", "benchColumns", "benchesPerColumn", "totalBenches", "seatsPerBench", "totalCapacity", "notes"
     FROM "CampusRoomBlueprint"
     ORDER BY "building" ASC, "roomNo" ASC`
  );
}

export async function upsertRoomBlueprintRecord(input: {
  roomNo: string;
  building: string;
  floor: string;
  roomType: string;
  benchColumns: number;
  benchesPerColumn: number;
  seatsPerBench: number;
  notes?: string | null;
}): Promise<RoomBlueprintRecord> {
  await ensureMasterTablesExist();
  const roomNo = input.roomNo.trim().toUpperCase();
  const building = input.building.trim() || "Main Academic Block";
  const floor = input.floor.trim() || "1st Floor";
  const roomType = input.roomType.trim() || "LECTURE_HALL";
  const benchColumns = Math.min(10, Math.max(1, Number(input.benchColumns || 3)));
  const benchesPerColumn = Math.min(
    25,
    Math.max(1, Number(input.benchesPerColumn || 5))
  );
  const seatsPerBench = Math.min(
    8,
    Math.max(1, Number(input.seatsPerBench || 4))
  );
  const totalBenches = benchColumns * benchesPerColumn;
  const totalCapacity = totalBenches * seatsPerBench;
  const notes =
    input.notes !== undefined && input.notes !== null && input.notes !== ""
      ? String(input.notes).trim()
      : `${building} (${totalBenches} Benches × ${seatsPerBench} Seats)`;
  const id = `bp-${roomNo.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36)}`;

  await prisma.$executeRawUnsafe(
    `INSERT INTO "CampusRoomBlueprint" ("id", "roomNo", "building", "floor", "roomType", "benchColumns", "benchesPerColumn", "totalBenches", "seatsPerBench", "totalCapacity", "notes", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CURRENT_TIMESTAMP)
     ON CONFLICT ("roomNo") DO UPDATE SET
       "building" = EXCLUDED."building",
       "floor" = EXCLUDED."floor",
       "roomType" = EXCLUDED."roomType",
       "benchColumns" = EXCLUDED."benchColumns",
       "benchesPerColumn" = EXCLUDED."benchesPerColumn",
       "totalBenches" = EXCLUDED."totalBenches",
       "seatsPerBench" = EXCLUDED."seatsPerBench",
       "totalCapacity" = EXCLUDED."totalCapacity",
       "notes" = EXCLUDED."notes",
       "updatedAt" = CURRENT_TIMESTAMP`,
    id,
    roomNo,
    building,
    floor,
    roomType,
    benchColumns,
    benchesPerColumn,
    totalBenches,
    seatsPerBench,
    totalCapacity,
    notes
  );

  const rows = await prisma.$queryRawUnsafe<RoomBlueprintRecord[]>(
    `SELECT "id", "roomNo", "building", "floor", "roomType", "benchColumns", "benchesPerColumn", "totalBenches", "seatsPerBench", "totalCapacity", "notes"
     FROM "CampusRoomBlueprint" WHERE "roomNo" = $1 LIMIT 1`,
    roomNo
  );
  return rows[0];
}

export async function deleteRoomBlueprintRecord(roomNo: string): Promise<void> {
  await ensureMasterTablesExist();
  await prisma.$executeRawUnsafe(
    `DELETE FROM "CampusRoomBlueprint" WHERE "roomNo" = $1`,
    roomNo.trim().toUpperCase()
  );
}

export async function getAllInstitutionCourses(): Promise<
  InstitutionCourseRecord[]
> {
  await ensureMasterTablesExist();
  return prisma.$queryRawUnsafe<InstitutionCourseRecord[]>(
    `SELECT "id", "code", "name", "degree", "schoolName", "totalSemesters", "groupsPerSemester", "defaultBuilding", "homeRoomPrefix"
     FROM "InstitutionCourse"
     ORDER BY "degree" ASC, "code" ASC`
  );
}

export async function upsertInstitutionCourseRecord(input: {
  code: string;
  name: string;
  degree?: string;
  schoolName?: string;
  totalSemesters?: number;
  groupsPerSemester?: number;
  defaultBuilding?: string;
  homeRoomPrefix?: string;
}): Promise<InstitutionCourseRecord> {
  await ensureMasterTablesExist();
  const code = input.code.trim().toUpperCase().replace(/\s+/g, "_");
  const name = input.name.trim() || `Program - ${code}`;
  const degree = (input.degree || "B.Tech").trim();
  const schoolName = (input.schoolName || "School of Engineering").trim();
  const totalSemesters = Math.min(12, Math.max(1, Number(input.totalSemesters || 8)));
  const groupsPerSemester = Math.min(
    20,
    Math.max(1, Number(input.groupsPerSemester || 4))
  );
  const defaultBuilding = (input.defaultBuilding || "New Academic Block").trim();
  const homeRoomPrefix = (
    input.homeRoomPrefix || `${code.slice(0, 2)}-1`
  ).trim();
  const id = `crs-${code.toLowerCase()}-${Date.now().toString(36)}`;

  await prisma.$executeRawUnsafe(
    `INSERT INTO "InstitutionCourse" ("id", "code", "name", "degree", "schoolName", "totalSemesters", "groupsPerSemester", "defaultBuilding", "homeRoomPrefix")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT ("code") DO UPDATE SET
       "name" = EXCLUDED."name",
       "degree" = EXCLUDED."degree",
       "schoolName" = EXCLUDED."schoolName",
       "totalSemesters" = EXCLUDED."totalSemesters",
       "groupsPerSemester" = EXCLUDED."groupsPerSemester",
       "defaultBuilding" = EXCLUDED."defaultBuilding",
       "homeRoomPrefix" = EXCLUDED."homeRoomPrefix"`,
    id,
    code,
    name,
    degree,
    schoolName,
    totalSemesters,
    groupsPerSemester,
    defaultBuilding,
    homeRoomPrefix
  );

  // Sync directly with the main `Unit` table so every feature in CampusSync sees this course immediately!
  await prisma.unit
    .upsert({
      where: { code },
      update: {
        name,
        location: defaultBuilding,
        description: `${degree} Program · ${schoolName} (${totalSemesters} Semesters, ${groupsPerSemester} Groups/Sem)`,
      },
      create: {
        code,
        name,
        type: "ACADEMIC",
        location: defaultBuilding,
        description: `${degree} Program · ${schoolName} (${totalSemesters} Semesters, ${groupsPerSemester} Groups/Sem)`,
      },
    })
    .catch(() => {});

  const rows = await prisma.$queryRawUnsafe<InstitutionCourseRecord[]>(
    `SELECT * FROM "InstitutionCourse" WHERE "code" = $1 LIMIT 1`,
    code
  );
  return rows[0];
}

export async function getAllInstitutionSubjects(): Promise<
  InstitutionSubjectRecord[]
> {
  await ensureMasterTablesExist();
  return prisma.$queryRawUnsafe<InstitutionSubjectRecord[]>(
    `SELECT "id", "courseCode", "semester", "subjectCode", "subjectName", "facultyName"
     FROM "InstitutionSubject"
     ORDER BY "courseCode" ASC, "semester" ASC, "subjectCode" ASC`
  );
}

export async function addInstitutionSubjectRecord(input: {
  courseCode: string;
  semester: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
}): Promise<InstitutionSubjectRecord> {
  await ensureMasterTablesExist();
  const id = `subj-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`;
  const courseCode = input.courseCode.trim().toUpperCase();
  const semester = Number(input.semester || 1);
  const subjectCode = input.subjectCode.trim().toUpperCase();
  const subjectName = input.subjectName.trim();
  const facultyName = input.facultyName.trim() || "Department Faculty";

  await prisma.$executeRawUnsafe(
    `INSERT INTO "InstitutionSubject" ("id", "courseCode", "semester", "subjectCode", "subjectName", "facultyName")
     VALUES ($1, $2, $3, $4, $5, $6)`,
    id,
    courseCode,
    semester,
    subjectCode,
    subjectName,
    facultyName
  );
  return { id, courseCode, semester, subjectCode, subjectName, facultyName };
}

export async function getInstitutionProfile(): Promise<InstitutionProfileRecord> {
  await ensureMasterTablesExist();
  const rows = await prisma.$queryRawUnsafe<InstitutionProfileRecord[]>(
    `SELECT * FROM "InstitutionProfile" LIMIT 1`
  );
  return (
    rows[0] || {
      id: "inst-default",
      universityName: "C.V. Raman Global University",
      shortCode: "CGU",
      academicYear: "2026-27",
      activeTerm: "Odd Semester 2026-27",
      cityState: "Bhubaneswar, Odisha",
      defaultGroupSize: 60,
      defaultGroupsPerSem: 10,
    }
  );
}
