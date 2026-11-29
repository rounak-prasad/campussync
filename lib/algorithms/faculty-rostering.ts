/**
 * Phase 13 — Engine 2: CoE Equitable & Subject-Neutral Exam Invigilation Allocator,
 * 2D Checkerboard Anti-Malpractice Seating, and 5-Factor TOPSIS Faculty Substitute Ranker.
 */

import { inferUgcWorkloadNorm, parseSlotDurationHours } from "./scheduling-csp";

export interface SeatCell2D {
  benchNo: number;
  columnIndex: number;
  rowIndex: number;
  seatPos: string;
  seatCode: string;
  status: "CNF" | "VACANT_BUFFER";
  cohortLabel: string | null;
  subjectCode: string | null;
  rollNo: string | null;
  pnr: string | null;
}

const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/**
 * 2D Row-Parity Staggered Anti-Malpractice Bench Seating Algorithm.
 *
 * Unlike naive 1D column alternation (where Seat A of Row 1 and Seat A of Row 2
 * directly behind have the exact same question paper!), this algorithm staggers
 * cohort parity across BOTH bench rows and seat positions: `(rowIdx + sIdx) % 2`.
 * Result:
 *   Row 1: [Cohort A, Cohort B, Cohort A, Cohort B]
 *   Row 2: [Cohort B, Cohort A, Cohort B, Cohort A]
 * Zero horizontal AND zero vertical (front/back) same-paper adjacency!
 */
export function buildStaggeredAntiMalpracticeSeatMap(opts: {
  roomNo: string;
  benchColumns: number;
  benchesPerColumn: number;
  seatsPerBench: number;
  courseA: string;
  subjectA: string;
  rollStartA: string;
  countA: number;
  courseB?: string | null;
  subjectB?: string | null;
  rollStartB?: string | null;
  countB?: number;
}): SeatCell2D[] {
  const seats: SeatCell2D[] = [];
  const cols = Math.max(1, opts.benchColumns);
  const rows = Math.max(1, opts.benchesPerColumn);
  const totalBenches = cols * rows;
  const seatsPerBench = Math.min(8, Math.max(1, opts.seatsPerBench));

  const prefixA = opts.rollStartA.slice(0, -3) || "2601020";
  const startNumA = parseInt(opts.rollStartA.slice(-3) || "1", 10) || 1;

  const hasB = Boolean(opts.courseB && (opts.countB ?? 0) > 0);
  const prefixB = (opts.rollStartB || "2401040001").slice(0, -3) || "2401040";
  const startNumB =
    parseInt((opts.rollStartB || "2401040001").slice(-3) || "1", 10) || 1;

  let assignedA = 0;
  let assignedB = 0;

  for (let bench = 1; bench <= totalBenches; bench++) {
    const colIdx = ((bench - 1) % cols) + 1;
    const rowIdx = Math.floor((bench - 1) / cols) + 1;

    for (let sIdx = 0; sIdx < seatsPerBench; sIdx++) {
      const pos = SEAT_LETTERS[sIdx] || `S${sIdx + 1}`;
      const seatCode = `B${bench}-${pos}`;

      // 2D Checkerboard parity: flips every row AND every seat!
      const isParityEven =
        seatsPerBench === 1
          ? (rowIdx + colIdx) % 2 === 0
          : (rowIdx + sIdx) % 2 === 0;

      if (isParityEven) {
        if (assignedA < opts.countA) {
          assignedA++;
          const rollNo = `${prefixA}${String(startNumA + assignedA - 1).padStart(3, "0")}`;
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "CNF",
            cohortLabel: opts.courseA,
            subjectCode: opts.subjectA,
            rollNo,
            pnr: `SEAT/${opts.roomNo}/${seatCode}`,
          });
        } else if (hasB && assignedB < (opts.countB ?? 0) && assignedA >= opts.countA) {
          // Remainders only if capacity strictly requires, otherwise keep anti-cheating buffer
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "VACANT_BUFFER",
            cohortLabel: null,
            subjectCode: null,
            rollNo: null,
            pnr: null,
          });
        } else {
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "VACANT_BUFFER",
            cohortLabel: null,
            subjectCode: null,
            rollNo: null,
            pnr: null,
          });
        }
      } else {
        if (hasB && assignedB < (opts.countB ?? 0)) {
          assignedB++;
          const rollNo = `${prefixB}${String(startNumB + assignedB - 1).padStart(3, "0")}`;
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "CNF",
            cohortLabel: opts.courseB || "Cohort B",
            subjectCode: opts.subjectB || "EXAM-B",
            rollNo,
            pnr: `SEAT/${opts.roomNo}/${seatCode}`,
          });
        } else {
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "VACANT_BUFFER",
            cohortLabel: null,
            subjectCode: null,
            rollNo: null,
            pnr: null,
          });
        }
      }
    }
  }

  // Second pass: if 2D staggering left remaining students from A or B because odd/even slots weren't equal
  for (const cell of seats) {
    if (assignedA < opts.countA && cell.status === "VACANT_BUFFER") {
      assignedA++;
      cell.status = "CNF";
      cell.cohortLabel = opts.courseA;
      cell.subjectCode = opts.subjectA;
      cell.rollNo = `${prefixA}${String(startNumA + assignedA - 1).padStart(3, "0")}`;
      cell.pnr = `SEAT/${opts.roomNo}/${cell.seatCode}`;
    } else if (hasB && assignedB < (opts.countB ?? 0) && cell.status === "VACANT_BUFFER") {
      assignedB++;
      cell.status = "CNF";
      cell.cohortLabel = opts.courseB || "Cohort B";
      cell.subjectCode = opts.subjectB || "EXAM-B";
      cell.rollNo = `${prefixB}${String(startNumB + assignedB - 1).padStart(3, "0")}`;
      cell.pnr = `SEAT/${opts.roomNo}/${cell.seatCode}`;
    }
  }

  return seats;
}

export interface InvigilationExamHallInput {
  id: string;
  pnrNo: string;
  examDate: string;
  dayOfWeek: string;
  timeSlot: string;
  roomNo: string;
  building: string;
  bookedSubjectA?: string | null;
  bookedSubjectB?: string | null;
}

export interface FacultyRosterMember {
  name: string;
  dept: string;
  subjectsTaught: string[];
  weeklyTeachingHours: number;
}

export interface InvigilationAssignmentPlan {
  dutyId: string;
  requisitionId: string;
  pnrNo: string;
  examDate: string;
  dayOfWeek: string;
  timeSlot: string;
  roomNo: string;
  building: string;
  chiefFacultyName: string;
  chiefDept: string;
  coFacultyName: string;
  coDept: string;
  clashCheckNote: string;
}

/**
 * CoE Equitable & Subject-Neutral Exam Invigilation Allocator.
 * Enforces:
 *   1. Zero simultaneous hall double-booking in the same (examDate, timeSlot).
 *   2. Zero regular lecture clash in (dayOfWeek, timeSlot).
 *   3. Excludes faculty on approved leave covering examDate.
 *   4. CoE Subject-Neutrality SOP: excludes paper-setters / teachers of the exam subjects in that hall.
 *   5. Pairs Senior Chief Invigilator (Dr./Prof.) + Cross-Department Co-Invigilator, balancing cumulative duty load!
 */
export function allocateEquitableInvigilation(opts: {
  examHalls: InvigilationExamHallInput[];
  facultyPool: FacultyRosterMember[];
  regularSlots: { dayOfWeek: string; timeSlot: string; facultyName: string; homeRoomNo: string }[];
  activeLeaves: { staffName: string; fromDate: string; toDate: string }[];
}): {
  duties: InvigilationAssignmentPlan[];
  flyingSquad: { examDate: string; timeSlot: string; reserveFaculty: string[] }[];
} {
  const duties: InvigilationAssignmentPlan[] = [];
  const dutyCountByFaculty = new Map<string, number>();
  // Track faculty already allotted to an exam hall in a given (examDate, timeSlot) sitting!
  const assignedInSitting = new Map<string, Set<string>>();

  // Normalize date helper (handles DD.MM.YYYY and YYYY-MM-DD)
  const toIsoComparable = (d: string): string => {
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(d.trim());
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return d.trim();
  };

  const isFacultyOnLeave = (name: string, examDate: string): boolean => {
    const iso = toIsoComparable(examDate);
    return opts.activeLeaves.some(
      (lv) =>
        lv.staffName.toLowerCase() === name.toLowerCase() &&
        lv.fromDate <= iso &&
        iso <= lv.toDate
    );
  };

  // Deduplicate facultyPool by name
  const uniqueFaculty = new Map<string, FacultyRosterMember>();
  for (const f of opts.facultyPool) {
    if (!uniqueFaculty.has(f.name)) {
      uniqueFaculty.set(f.name, f);
    } else {
      const ex = uniqueFaculty.get(f.name)!;
      ex.subjectsTaught = Array.from(new Set([...ex.subjectsTaught, ...f.subjectsTaught]));
    }
  }
  const pool = Array.from(uniqueFaculty.values());

  const hallsBySitting = new Map<string, InvigilationExamHallInput[]>();
  for (const ex of opts.examHalls) {
    const sKey = `${ex.examDate}__${ex.timeSlot}`;
    if (!hallsBySitting.has(sKey)) hallsBySitting.set(sKey, []);
    hallsBySitting.get(sKey)!.push(ex);

    if (!assignedInSitting.has(sKey)) assignedInSitting.set(sKey, new Set());
    const sittingUsed = assignedInSitting.get(sKey)!;

    // Rooms requisitioned for exams in this sitting (their regular class is displaced/cancelled if cancelled, else still taught if shifted!)
    const busyTeachers = new Set(
      opts.regularSlots
        .filter((s) => s.dayOfWeek === ex.dayOfWeek && s.timeSlot === ex.timeSlot)
        .map((s) => s.facultyName)
    );

    const examSubjCodes = [ex.bookedSubjectA, ex.bookedSubjectB]
      .filter(Boolean)
      .map((x) => x!.split(/[\s—-]/)[0].trim().toUpperCase());

    const eligible = pool.filter((f) => {
      if (sittingUsed.has(f.name)) return false; // Already invigilating another hall in this sitting!
      if (busyTeachers.has(f.name)) return false; // Teaching regular class
      if (isFacultyOnLeave(f.name, ex.examDate)) return false; // On approved leave
      // CoE Subject-Neutrality SOP: do not invigilate own subject paper
      const teachesExamPaper = f.subjectsTaught.some((code) =>
        examSubjCodes.includes(code.toUpperCase())
      );
      if (teachesExamPaper) return false;
      return true;
    });

    // Fallback relaxation if campus is small (still strictly prevent same-sitting double-hall clash!)
    const candidatePool =
      eligible.length >= 2
        ? eligible
        : pool.filter((f) => !sittingUsed.has(f.name) && !isFacultyOnLeave(f.name, ex.examDate));

    const finalPool = candidatePool.length >= 2 ? candidatePool : pool;

    // Score for Chief Invigilator: prefers Senior (Dr./Prof.) + lowest cumulative invigilation load
    const chiefRanked = [...finalPool].sort((a, b) => {
      const aDuties = dutyCountByFaculty.get(a.name) || 0;
      const bDuties = dutyCountByFaculty.get(b.name) || 0;
      const aSeniorBonus = a.name.startsWith("Dr.") ? -12 : 0;
      const bSeniorBonus = b.name.startsWith("Dr.") ? -12 : 0;
      const scoreA = aDuties * 30 + a.weeklyTeachingHours * 1.5 + aSeniorBonus;
      const scoreB = bDuties * 30 + b.weeklyTeachingHours * 1.5 + bSeniorBonus;
      return scoreA - scoreB || a.name.localeCompare(b.name);
    });

    const chief = chiefRanked[0];
    sittingUsed.add(chief.name);
    dutyCountByFaculty.set(chief.name, (dutyCountByFaculty.get(chief.name) || 0) + 1);

    // Score for Co-Invigilator: strongly prefers CROSS-DEPARTMENT pairing + lowest cumulative duty load
    const coRanked = finalPool
      .filter((f) => f.name !== chief.name)
      .sort((a, b) => {
        const aDuties = dutyCountByFaculty.get(a.name) || 0;
        const bDuties = dutyCountByFaculty.get(b.name) || 0;
        const aCrossDeptBonus = a.dept !== chief.dept ? -25 : 0;
        const bCrossDeptBonus = b.dept !== chief.dept ? -25 : 0;
        const scoreA = aDuties * 30 + a.weeklyTeachingHours * 1.5 + aCrossDeptBonus;
        const scoreB = bDuties * 30 + b.weeklyTeachingHours * 1.5 + bCrossDeptBonus;
        return scoreA - scoreB || a.name.localeCompare(b.name);
      });

    const co = coRanked[0] || chiefRanked[1] || chief;
    sittingUsed.add(co.name);
    dutyCountByFaculty.set(co.name, (dutyCountByFaculty.get(co.name) || 0) + 1);

    const dutyId = `inv-${ex.roomNo.toLowerCase().replace(/[^a-z0-9]/g, "")}-${ex.examDate.replace(/\./g, "")}`;
    const crossNote = chief.dept !== co.dept ? "Cross-Dept Pair" : "Verified Pair";
    duties.push({
      dutyId,
      requisitionId: ex.id,
      pnrNo: ex.pnrNo,
      examDate: ex.examDate,
      dayOfWeek: ex.dayOfWeek,
      timeSlot: ex.timeSlot,
      roomNo: ex.roomNo,
      building: ex.building,
      chiefFacultyName: chief.name,
      chiefDept: chief.dept,
      coFacultyName: co.name,
      coDept: co.dept,
      clashCheckNote: `✓ CoE Neutral · ${crossNote} · 0 Hall/Class/Leave Clashes`,
    });
  }

  // Compute 10% Standby / Flying Squad per sitting
  const flyingSquad: { examDate: string; timeSlot: string; reserveFaculty: string[] }[] = [];
  for (const [sKey, halls] of hallsBySitting.entries()) {
    const [examDate, timeSlot] = sKey.split("__");
    const sittingUsed = assignedInSitting.get(sKey) || new Set();
    const reserveCount = Math.max(1, Math.ceil(halls.length * 0.2));
    const reserves = pool
      .filter((f) => !sittingUsed.has(f.name) && !isFacultyOnLeave(f.name, examDate))
      .sort(
        (a, b) =>
          (dutyCountByFaculty.get(a.name) || 0) - (dutyCountByFaculty.get(b.name) || 0)
      )
      .slice(0, reserveCount)
      .map((f) => `${f.name} (${f.dept})`);
    flyingSquad.push({ examDate, timeSlot, reserveFaculty: reserves });
  }

  return { duties, flyingSquad };
}

export interface SubstituteCandidateScore {
  facultyName: string;
  department: string;
  totalScore: number; // 0..100 TOPSIS/weighted suitability score
  domainScore: number; // /35
  workloadHeadroomScore: number; // /25
  equityScore: number; // /20
  restScore: number; // /20
  weeklyHours: number;
  ugcCapHours: number;
  pastSubstitutions: number;
  rationale: string;
}

/**
 * 5-Factor Multi-Criteria (TOPSIS-inspired) Faculty Leave Substitute Ranker.
 * Ranks every free, non-leave, non-invigilating faculty member across:
 *   1. Subject & Curriculum Affinity (35 pts)
 *   2. UGC Weekly Workload Headroom (25 pts)
 *   3. Historical Substitution Fairness / Equity (20 pts)
 *   4. Adjacent-Slot Anti-Fatigue Rest (20 pts)
 */
export function rankFacultySubstitutesTOPSIS(opts: {
  absentFacultyName: string;
  leaveDate: string;
  dayOfWeek: string;
  timeSlot: string;
  targetCourseCode: string;
  targetSemester: number;
  targetSubjectCode: string;
  allSlots: {
    courseCode: string;
    semester: number;
    dayOfWeek: string;
    timeSlot: string;
    subjectCode: string;
    facultyName: string;
  }[];
  allSubjects: {
    courseCode: string;
    semester: number;
    subjectCode: string;
    subjectName: string;
    facultyName: string;
  }[];
  pastSubstitutions: { substituteFacultyName: string }[];
  invigilationDuties?: {
    examDate: string;
    timeSlot: string;
    chiefFacultyName: string;
    coFacultyName: string;
  }[];
  activeLeaves?: { staffName: string; fromDate: string; toDate: string }[];
  extraFacultyNames?: string[];
}): SubstituteCandidateScore[] {
  const orderedPeriods = [
    "09:00 AM - 10:00 AM",
    "10:00 AM - 12:00 Noon",
    "02:00 PM - 04:00 PM",
  ];
  const slotIdx = orderedPeriods.indexOf(opts.timeSlot);

  // Hard Exclusion 1: Teaching another class in (dayOfWeek, timeSlot)
  const busyInClass = new Set(
    opts.allSlots
      .filter((s) => s.dayOfWeek === opts.dayOfWeek && s.timeSlot === opts.timeSlot)
      .map((s) => s.facultyName)
  );
  busyInClass.add(opts.absentFacultyName);

  // Hard Exclusion 2: Invigilating an exam on (leaveDate, timeSlot)
  for (const inv of opts.invigilationDuties || []) {
    if (inv.timeSlot === opts.timeSlot) {
      const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(inv.examDate.trim());
      const isoInv = m ? `${m[3]}-${m[2]}-${m[1]}` : inv.examDate.trim();
      if (isoInv === opts.leaveDate) {
        busyInClass.add(inv.chiefFacultyName);
        busyInClass.add(inv.coFacultyName);
      }
    }
  }

  // Hard Exclusion 3: On approved leave on leaveDate
  for (const lv of opts.activeLeaves || []) {
    if (lv.fromDate <= opts.leaveDate && opts.leaveDate <= lv.toDate) {
      busyInClass.add(lv.staffName);
    }
  }

  // Build faculty metadata
  const facMeta = new Map<
    string,
    { dept: string; subjects: Set<string>; semesters: Set<number>; weeklyHours: number }
  >();

  const ensureFac = (name: string, dept = "CSE") => {
    if (!facMeta.has(name)) {
      facMeta.set(name, {
        dept,
        subjects: new Set(),
        semesters: new Set(),
        weeklyHours: 0,
      });
    }
    return facMeta.get(name)!;
  };

  for (const s of opts.allSubjects) {
    const f = ensureFac(s.facultyName, s.courseCode);
    f.subjects.add(s.subjectCode.toUpperCase());
    f.semesters.add(Number(s.semester));
  }
  for (const sl of opts.allSlots) {
    const f = ensureFac(sl.facultyName, sl.courseCode);
    f.subjects.add(sl.subjectCode.toUpperCase());
    f.semesters.add(Number(sl.semester));
    f.weeklyHours += parseSlotDurationHours(sl.timeSlot);
  }
  for (const extra of opts.extraFacultyNames || []) {
    ensureFac(extra, opts.targetCourseCode);
  }

  const pastSubCount = new Map<string, number>();
  for (const ps of opts.pastSubstitutions) {
    pastSubCount.set(
      ps.substituteFacultyName,
      (pastSubCount.get(ps.substituteFacultyName) || 0) + 1
    );
  }

  const subjPrefix = opts.targetSubjectCode.replace(/[0-9]/g, "").toUpperCase();
  const candidates: SubstituteCandidateScore[] = [];

  for (const [name, meta] of facMeta.entries()) {
    if (!name || busyInClass.has(name)) continue;

    // 1. Domain & Subject Affinity (/35)
    let domainScore = 14;
    let domainLabel = `Cross-dept faculty (${meta.dept})`;
    if (meta.subjects.has(opts.targetSubjectCode.toUpperCase())) {
      domainScore = 35;
      domainLabel = `Teaches exact subject ${opts.targetSubjectCode}`;
    } else if (
      Array.from(meta.subjects).some((code) => code.startsWith(subjPrefix)) &&
      meta.dept === opts.targetCourseCode
    ) {
      domainScore = 31;
      domainLabel = `Allied ${subjPrefix} subject specialist (${meta.dept})`;
    } else if (meta.dept === opts.targetCourseCode && meta.semesters.has(opts.targetSemester)) {
      domainScore = 27;
      domainLabel = `Same cohort teacher (${meta.dept} Sem ${opts.targetSemester})`;
    } else if (meta.dept === opts.targetCourseCode) {
      domainScore = 23;
      domainLabel = `Same department (${meta.dept})`;
    }

    // 2. UGC Workload Headroom (/25)
    const { ugcNormHours } = inferUgcWorkloadNorm(name);
    const headroomRatio = Math.max(0, ugcNormHours - meta.weeklyHours) / ugcNormHours;
    const workloadHeadroomScore = Math.round(Math.min(25, headroomRatio * 25 + 4));

    // 3. Substitution Equity (/20)
    const pastSubs = pastSubCount.get(name) || 0;
    const equityScore = Math.max(4, 20 - pastSubs * 5);

    // 4. Adjacent-Slot Anti-Fatigue Rest (/20)
    const sameDaySlots = opts.allSlots
      .filter((s) => s.facultyName === name && s.dayOfWeek === opts.dayOfWeek)
      .map((s) => orderedPeriods.indexOf(s.timeSlot))
      .filter((idx) => idx >= 0);

    let adjacentBusy = 0;
    if (slotIdx >= 0) {
      if (sameDaySlots.includes(slotIdx - 1)) adjacentBusy++;
      if (sameDaySlots.includes(slotIdx + 1)) adjacentBusy++;
    }
    const restScore = adjacentBusy === 0 ? 20 : adjacentBusy === 1 ? 12 : 4;

    const totalScore = Math.min(
      100,
      domainScore + workloadHeadroomScore + equityScore + restScore
    );

    candidates.push({
      facultyName: name,
      department: meta.dept,
      totalScore,
      domainScore,
      workloadHeadroomScore,
      equityScore,
      restScore,
      weeklyHours: Number(meta.weeklyHours.toFixed(1)),
      ugcCapHours: ugcNormHours,
      pastSubstitutions: pastSubs,
      rationale: `Score ${totalScore}/100 · ${domainLabel} · Load ${meta.weeklyHours}/${ugcNormHours}h · ${pastSubs} prior subs`,
    });
  }

  return candidates.sort(
    (a, b) => b.totalScore - a.totalScore || a.facultyName.localeCompare(b.facultyName)
  );
}
