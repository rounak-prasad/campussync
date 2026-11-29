"use client";

import * as React from "react";
import Link from "next/link";
import {
  Filter,
  GraduationCap,
  Tag,
  ScrollText,
  Sparkles,
  Loader2,
  Clock,
  BellRing,
  Wallet,
  CalendarCheck,
  ShieldCheck,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  UserCheck,
  Briefcase,
  Award,
  Scale,
  Printer,
  Send,
  Ticket,
  X,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { PriorityBadge } from "@/components/PriorityBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { Markdown } from "@/components/Markdown";
import {
  UnitReadinessBoard,
  type StudentUnitCard,
} from "@/components/UnitReadinessBoard";
import {
  AttachmentList,
  type AttachmentMeta,
} from "@/components/AttachmentList";
import { ComplianceReportButton } from "@/components/ComplianceReportButton";
import { NotificationSettingsDialog } from "@/components/NotificationSettingsDialog";
import type { Priority, ApplicableRule, RelevantRule } from "@/types";

const ALL = "ALL";

export interface NoticeCohort {
  branchUnitId: string | null;
  branchCode: string | null;
  semester: number | null;
  section: string | null;
  batchYear: number | null;
}

export interface ActiveNotice {
  id: string;
  title: string;
  content: string;
  priority: Priority;
  deadline: string | null;
  units: { id: string; name: string }[];
  cohorts: NoticeCohort[];
  attachments: AttachmentMeta[];
  audienceTags: string[];
  latestUpdate: string | null;
}

export interface BranchOption {
  id: string;
  name: string;
  code: string;
}

export interface ViewerCohort {
  branchUnitId: string | null;
  semester: number | null;
  section: string | null;
}

export interface StudentFeeItem {
  id: string;
  term: string;
  amountDue: number;
  amountPaid: number;
  dueDate: string | null;
  status: string;
  syncedAt: string;
}

export interface StudentAttendanceItem {
  id: string;
  term: string;
  percentage: number;
  syncedAt: string;
}

interface StudentClearanceRecord {
  id: string;
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  section: string;
  term: string;
  accountsStatus: string;
  accountsNote: string | null;
  libraryStatus: string;
  libraryNote: string | null;
  hostelStatus: string;
  labStatus: string;
  proctorStatus: string;
  proctorNote: string | null;
  examHall: string;
  examSeat: string;
  examDate: string;
  examSitting: string;
  admitCardStatus: string;
  reviewRequested: boolean;
  cgpa: number;
  activeBacklogs: number;
  proctorName: string;
  proctorEmail: string;
  hostelName: string;
  hostelRoom: string;
  attendancePct: number;
  feeBalance: number;
}

interface StudentGatePass {
  id: string;
  passNo: string;
  rollNo: string;
  studentName: string;
  passType: string;
  reason: string;
  destination: string;
  fromDate: string;
  toDate: string;
  proctorStatus: string;
  wardenStatus: string;
  securityQrCode: string | null;
}

interface StudentPlacementDrive {
  id: string;
  companyName: string;
  roleTitle: string;
  packageCtc: string;
  driveDate: string;
  venueRoom: string;
  minCgpa: number;
  maxBacklogs: number;
  minAttendance: number;
  eligibleBranches: string[];
  appliedRollNos: string[];
}

interface StudentCertificate {
  id: string;
  certNo: string;
  rollNo: string;
  studentName: string;
  certType: string;
  purpose: string;
  status: string;
  verifyCode: string;
  issuedAt: string;
}

function matchesCohort(
  n: ActiveNotice,
  branch: string,
  semester: string,
  section: string
): boolean {
  if (n.cohorts.length === 0) return true;
  return n.cohorts.some((c) => {
    if (branch !== ALL && c.branchUnitId && c.branchUnitId !== branch)
      return false;
    if (semester !== ALL && c.semester && String(c.semester) !== semester)
      return false;
    if (
      section !== ALL &&
      c.section &&
      c.section.toUpperCase() !== section.toUpperCase()
    )
      return false;
    return true;
  });
}

export function StudentPortal({
  notices,
  cards,
  branches,
  viewerCohort,
  isSignedInStudent = false,
  studentFees = [],
  studentAttendance = [],
}: {
  notices: ActiveNotice[];
  cards: StudentUnitCard[];
  branches: BranchOption[];
  viewerCohort?: ViewerCohort | null;
  isSignedInStudent?: boolean;
  studentFees?: StudentFeeItem[];
  studentAttendance?: StudentAttendanceItem[];
}) {
  const [unit, setUnit] = React.useState<string>(ALL);
  const [tag, setTag] = React.useState<string>(ALL);
  const [branch, setBranch] = React.useState<string>(
    viewerCohort?.branchUnitId ?? ALL
  );
  const [semester, setSemester] = React.useState<string>(
    viewerCohort?.semester ? String(viewerCohort.semester) : ALL
  );
  const [section, setSection] = React.useState<string>(
    viewerCohort?.section ?? ALL
  );
  const [prefsOpen, setPrefsOpen] = React.useState(false);
  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => setHydrated(true), []);

  const { toast } = useToast();

  // ----- Phase 10: Unified Student Self-Service Operations State ------------
  const [selectedRollNo, setSelectedRollNo] = React.useState<string>("2601020001");
  const [stuGroupNo, setStuGroupNo] = React.useState<number>(1);
  const [stuActiveDays, setStuActiveDays] = React.useState<string[]>([
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
  ]);
  const [stuActivePeriods, setStuActivePeriods] = React.useState<string[]>([
    "09:00 AM - 10:00 AM",
    "10:00 AM - 12:00 Noon",
    "02:00 PM - 04:00 PM",
  ]);
  const [stuGroupTimetable, setStuGroupTimetable] = React.useState<
    {
      id: string;
      courseCode: string;
      courseName: string;
      semester: number;
      groupNo: number;
      dayOfWeek: string;
      timeSlot: string;
      subjectCode: string;
      subjectName: string;
      facultyName: string;
      homeRoomNo: string;
      liveOverride: {
        pnrNo: string;
        eventTitle: string;
        examDate: string;
        action: string;
        shiftedToRoomNo: string | null;
        examOccupant: string;
      } | null;
    }[]
  >([]);
  const [stuSeatTicket, setStuSeatTicket] = React.useState<{
    rollNo: string;
    pnr: string;
    eventTitle: string;
    examDate: string;
    dayOfWeek: string;
    timeSlot: string;
    roomNo: string;
    building: string;
    benchNo: number;
    seatPos: string;
    seatCode: string;
    cohortLabel: string;
    subjectCode: string;
  } | null>(null);
  const [allStudentClearances, setAllStudentClearances] = React.useState<
    StudentClearanceRecord[]
  >([]);
  const [myClearance, setMyClearance] =
    React.useState<StudentClearanceRecord | null>(null);
  const [myGatePasses, setMyGatePasses] = React.useState<StudentGatePass[]>([]);
  const [placementDrives, setPlacementDrives] = React.useState<
    StudentPlacementDrive[]
  >([]);
  const [myCertificates, setMyCertificates] = React.useState<
    StudentCertificate[]
  >([]);
  const [serviceTab, setServiceTab] = React.useState<
    "RAILWAY" | "ADMIT" | "RESULTS" | "PROCTOR" | "PLACEMENT" | "UGC" | "TOKEN"
  >("RAILWAY");
  const [myQueueTokens, setMyQueueTokens] = React.useState<
    {
      id: string;
      tokenNo: string;
      unitCode: string;
      unitName: string;
      purpose: string;
      slotWindow: string;
      status: string;
      deskCounter: string;
    }[]
  >([]);
  const [tokUnit, setTokUnit] = React.useState("REG");
  const [tokPurpose, setTokPurpose] = React.useState(
    "Original Document Attestation / Scholarship Stamp"
  );
  const [tokSlot, setTokSlot] = React.useState("11:00 AM - 11:30 AM");
  const [stuTranscript, setStuTranscript] = React.useState<any | null>(null);
  const [stuEvaluations, setStuEvaluations] = React.useState<any[]>([]);
  const [stuTnpShortlists, setStuTnpShortlists] = React.useState<any[]>([]);
  const [showAdmitCardModal, setShowAdmitCardModal] = React.useState(false);
  const [opsBusy, setOpsBusy] = React.useState(false);

  // Leave / Gate-Pass Form
  const [gpType, setGpType] = React.useState("OVERNIGHT_HOSTEL");
  const [gpReason, setGpReason] = React.useState("");
  const [gpDest, setGpDest] = React.useState("");
  const [gpFrom, setGpFrom] = React.useState("2026-11-18");
  const [gpTo, setGpTo] = React.useState("2026-11-20");
  const [gpPhone, setGpPhone] = React.useState("+91-9864011223");

  // Certificate Request Form
  const [reqCertType, setReqCertType] = React.useState("BONAFIDE");
  const [reqCertPurpose, setReqCertPurpose] = React.useState(
    "Summer Internship NOC / Scholarship Verification"
  );

  // UGC e-Samadhaan Anonymous / Grievance Form
  const [ugcCategory, setUgcCategory] = React.useState("GRIEVANCE");
  const [ugcTitle, setUgcTitle] = React.useState("");
  const [ugcBody, setUgcBody] = React.useState("");
  const [ugcAnonymous, setUgcAnonymous] = React.useState(false);

  const fetchStudentOperations = React.useCallback(async (roll: string) => {
    try {
      const res = await fetch(
        `/api/operations/overview?rollNo=${encodeURIComponent(roll)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setAllStudentClearances(data.clearances || []);
      if (data.myStudentClearance) {
        setMyClearance(data.myStudentClearance);
        setSelectedRollNo(data.myStudentClearance.rollNo);
      }
      setMyGatePasses(data.myGatePasses || []);
      setPlacementDrives(data.placementDrives || []);
      setMyCertificates(data.myCertificates || []);

      const c = data.myStudentClearance;
      const course = c?.branchCode || "CSE";
      const sem = c?.semester || 1;
      const grp = stuGroupNo || 1;
      const railRes = await fetch(
        `/api/operations/railway-rooms?courseCode=${encodeURIComponent(
          course
        )}&semester=${sem}&groupNo=${grp}&rollNo=${encodeURIComponent(roll)}`
      );
      if (railRes.ok) {
        const railData = await railRes.json();
        setStuGroupTimetable(railData.groupTimetable || []);
        setStuSeatTicket(railData.studentSeatTicket || null);
      }
      const [evalRes, tokRes] = await Promise.all([
        fetch(
          `/api/operations/evaluation-placement?rollNo=${encodeURIComponent(roll)}`
        ),
        fetch("/api/tokens"),
      ]);
      if (evalRes.ok) {
        const evalData = await evalRes.json();
        setStuTranscript((evalData.transcripts || [])[0] || null);
        setStuEvaluations(evalData.evaluations || []);
        setStuTnpShortlists(evalData.shortlists || []);
      }
      if (tokRes.ok) {
        const tokData = await tokRes.json();
        setMyQueueTokens(tokData.tokens || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, [stuGroupNo]);

  React.useEffect(() => {
    if (!isSignedInStudent) return;
    fetchStudentOperations(selectedRollNo);
  }, [fetchStudentOperations, isSignedInStudent, selectedRollNo, stuGroupNo]);

  const handleRequestClearanceReview = async () => {
    if (!myClearance) return;
    setOpsBusy(true);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "requestClearanceReview",
          rollNo: myClearance.rollNo,
          note: "Paid pending dues / returned book — requesting Admit Card unlock.",
        }),
      });
      if (res.ok) {
        toast({
          title: "Clearance Review Requested",
          description:
            "Accounts, Library, and your Proctor have been notified to unlock your Admit Card.",
        });
        await fetchStudentOperations(myClearance.rollNo);
      }
    } finally {
      setOpsBusy(false);
    }
  };

  const handleCreateGatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClearance || !gpReason.trim()) return;
    setOpsBusy(true);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createGatePass",
          rollNo: myClearance.rollNo,
          studentName: myClearance.studentName,
          hostelName: myClearance.hostelName,
          hostelRoom: myClearance.hostelRoom,
          passType: gpType,
          reason: gpReason,
          destination: gpDest || "Home / Medical",
          fromDate: gpFrom,
          toDate: gpTo,
          parentPhone: gpPhone,
        }),
      });
      if (res.ok) {
        setGpReason("");
        setGpDest("");
        toast({
          title: "Gate-Pass / Leave Request Submitted",
          description: `Routed to your Faculty Proctor (${myClearance.proctorName}) and Hostel Warden.`,
        });
        await fetchStudentOperations(myClearance.rollNo);
      }
    } finally {
      setOpsBusy(false);
    }
  };

  const handleApplyDrive = async (driveId: string, company: string) => {
    if (!myClearance) return;
    setOpsBusy(true);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "applyPlacementDrive",
          driveId,
          rollNo: myClearance.rollNo,
        }),
      });
      if (res.ok) {
        toast({
          title: `Applied to ${company}!`,
          description: `Your verified CGPA (${myClearance.cgpa}) and profile have been sent to TNP.`,
        });
        await fetchStudentOperations(myClearance.rollNo);
      }
    } finally {
      setOpsBusy(false);
    }
  };

  const handleRequestCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClearance) return;
    setOpsBusy(true);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "requestCertificate",
          rollNo: myClearance.rollNo,
          certType: reqCertType,
          purpose: reqCertPurpose,
        }),
      });
      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        toast({
          title: d.autoIssued
            ? "Official Certificate Issued!"
            : "Certificate Queued for Registrar Sign-Off",
          description:
            d.reason ||
            "Your certificate status is updated below.",
        });
        await fetchStudentOperations(myClearance.rollNo);
      }
    } finally {
      setOpsBusy(false);
    }
  };

  const handleSubmitUgcGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClearance || !ugcTitle.trim() || !ugcBody.trim()) return;
    setOpsBusy(true);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submitUgcGrievance",
          rollNo: myClearance.rollNo,
          categoryCode: ugcCategory,
          title: ugcTitle,
          body: ugcBody,
          isAnonymous: ugcAnonymous,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setUgcTitle("");
        setUgcBody("");
        toast({
          title: `Docket ${data.ticket?.ticketNo || ""} Registered`,
          description: ugcAnonymous
            ? "Filed under UGC Anonymous Whistleblower Shield (identity masked from department clerks)."
            : "Filed under UGC e-Samadhaan Statutory SLA tracking.",
        });
      }
    } finally {
      setOpsBusy(false);
    }
  };

  // ----- Phase 6 §4.1 Tier 1: rules that apply to you (deterministic) -------
  const [rules, setRules] = React.useState<ApplicableRule[]>([]);
  const [rulesLoading, setRulesLoading] = React.useState(true);
  const [rulesError, setRulesError] = React.useState(false);

  React.useEffect(() => {
    if (!isSignedInStudent) {
      setRulesLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/my/rules");
        if (!res.ok) throw new Error("Could not load rules");
        const data = await res.json();
        if (active) setRules(Array.isArray(data.rules) ? data.rules : []);
      } catch {
        if (active) setRulesError(true);
      } finally {
        if (active) setRulesLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isSignedInStudent]);

  // ----- Phase 6 §4.2/§4.3 Tier 2: your situation (AI, advisory) ------------
  const [situation, setSituation] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [situationBusy, setSituationBusy] = React.useState(false);
  const [relevance, setRelevance] = React.useState<{
    applicable: RelevantRule[];
    degraded: boolean;
  } | null>(null);

  const submitSituation = async () => {
    if (situation.trim().length < 10) {
      toast({
        title: "A little more detail, please",
        description: "Describe your situation in a sentence or two.",
        variant: "destructive",
      });
      return;
    }
    setSituationBusy(true);
    try {
      const saveRes = await fetch("/api/my/situation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: situation.trim(),
          sharedAsHardship: consent,
        }),
      });
      if (!saveRes.ok) {
        const e = await saveRes.json().catch(() => ({}));
        throw new Error(e.error || "Could not save your note");
      }
      const saved = await saveRes.json().catch(() => ({}));

      const relRes = await fetch("/api/my/rules/relevance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ situation: situation.trim() }),
      });
      if (!relRes.ok) {
        const e = await relRes.json().catch(() => ({}));
        throw new Error(e.error || "Could not check relevance");
      }
      const result = await relRes.json();
      setRelevance({
        applicable: Array.isArray(result.applicable) ? result.applicable : [],
        degraded: Boolean(result.degraded),
      });

      toast({
        title: "Saved",
        description: consent
          ? saved?.contributed
            ? "Noted privately, and shared anonymously as a hardship signal."
            : "Noted privately. Sharing as a hardship signal is queued."
          : "Your note is saved privately.",
      });
    } catch (err) {
      toast({
        title: "Something went wrong",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSituationBusy(false);
    }
  };

  const allTags = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const n of notices) {
      for (const t of n.audienceTags) {
        const key = t.toLowerCase();
        if (!seen.has(key)) seen.set(key, t);
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [notices]);

  const allSections = React.useMemo(() => {
    const seen = new Set<string>();
    for (const n of notices)
      for (const c of n.cohorts)
        if (c.section) seen.add(c.section.toUpperCase());
    if (viewerCohort?.section) seen.add(viewerCohort.section.toUpperCase());
    return Array.from(seen).sort();
  }, [notices, viewerCohort]);

  const filteredNotices = notices.filter((n) => {
    const unitOk = unit === ALL || n.units.some((u) => u.id === unit);
    const tagOk =
      tag === ALL ||
      n.audienceTags.some((t) => t.toLowerCase() === tag.toLowerCase());
    const cohortOk = matchesCohort(n, branch, semester, section);
    return unitOk && tagOk && cohortOk;
  });

  const cohortLabel = (c: NoticeCohort) => {
    const parts: string[] = [];
    parts.push(c.branchCode ?? "All branches");
    if (c.semester) parts.push(`Sem ${c.semester}`);
    if (c.section) parts.push(`Sec ${c.section}`);
    if (c.batchYear) parts.push(`Batch ${c.batchYear}`);
    return parts.join(" · ");
  };

  const anyFilter =
    unit !== ALL ||
    tag !== ALL ||
    branch !== ALL ||
    semester !== ALL ||
    section !== ALL;

  const fmtDate = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" })
      : null;

  const renderApplicableRule = (r: ApplicableRule) => {
    const eff = fmtDate(r.effectiveFrom);
    return (
      <Card key={r.id}>
        <CardContent className="space-y-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="font-semibold">{r.title}</span>
            <div className="flex items-center gap-1.5">
              {r.newlyEffective && (
                <Badge className="border-transparent bg-emerald-600 text-white hover:bg-emerald-600">
                  NEW
                </Badge>
              )}
              {r.soonEffective && (
                <Badge
                  variant="outline"
                  className="gap-1 border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
                >
                  <Clock className="h-3 w-3" />
                  Effective soon
                </Badge>
              )}
            </div>
          </div>
          {eff && (
            <div className="text-sm text-muted-foreground">
              {r.lifecycle === "EFFECTIVE" ? "In effect since " : "Takes effect "}
              {eff}
            </div>
          )}
          {r.summary && (
            <Markdown
              content={r.summary}
              className="rounded-md border bg-muted/30 p-3 text-sm"
            />
          )}
          <div className="text-xs text-muted-foreground">
            Reference: {r.ruleRef}
          </div>
        </CardContent>
      </Card>
    );
  };

  if (!hydrated) return <div suppressHydrationWarning className="space-y-8 min-h-[50vh]" />;

  return (
    <div suppressHydrationWarning className="space-y-8">
      {/* ===================================================================== */}
      {/* PHASE 10: PERSONAL STUDENT UNIVERSITY SERVICES & EXAM SEAT HUB        */}
      {/* ===================================================================== */}
      {!isSignedInStudent && !myClearance && (
        <Card className="border-indigo-300 bg-gradient-to-r from-indigo-50/80 via-background to-emerald-50/50 dark:border-indigo-900 dark:from-indigo-950/30 dark:to-emerald-950/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Personal Student Self-Service Workspace
              </div>
              <h3 className="text-base font-bold sm:text-lg">
                Sign in to access your SmartSeat Exam Pass, Official QR Hall Ticket, Grade Card, Gate-Pass &amp; Office Queue Token
              </h3>
              <p className="text-xs text-muted-foreground">
                Public notices and live unit readiness are open below without signing in. Sign in with your campus student account (e.g. <code>s1@campus.edu</code>) for personal academic &amp; clearance services.
              </p>
            </div>
            <Button asChild className="bg-indigo-600 font-bold text-white hover:bg-indigo-700">
              <Link href="/login?callbackUrl=/student">Sign in as Student →</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {myClearance && (
        <section className="space-y-4">
          {/* Student Profile Selector + Notification Settings */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-950 p-4 text-white shadow-md">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 font-bold">
                {myClearance.studentName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{myClearance.studentName}</span>
                  <span className="rounded bg-indigo-500/30 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-200">
                    Roll No: {myClearance.rollNo}
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-xs">
                    {myClearance.branchCode} · Sem {myClearance.semester} · Sec{" "}
                    {myClearance.section}
                  </span>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                    CGPA: {myClearance.cgpa}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-slate-300">
                  Faculty Proctor: <strong>{myClearance.proctorName}</strong> (
                  {myClearance.proctorEmail}) · {myClearance.hostelName} (
                  {myClearance.hostelRoom})
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {allStudentClearances.length > 1 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400">Preview Roll No:</span>
                  <select
                    value={selectedRollNo}
                    onChange={(e) => setSelectedRollNo(e.target.value)}
                    className="h-8 rounded border border-slate-700 bg-slate-900 px-2 text-xs text-white"
                  >
                    {allStudentClearances.map((s) => (
                      <option key={s.rollNo} value={s.rollNo}>
                        {s.rollNo} — {s.studentName} (
                        {s.admitCardStatus === "UNLOCKED"
                          ? "Admit Ready"
                          : "Dues/Recta Hold"}
                        )
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {isSignedInStudent && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs"
                  onClick={() => setPrefsOpen(true)}
                >
                  <BellRing className="mr-1.5 h-3.5 w-3.5" />
                  SMS / WhatsApp Alerts
                </Button>
              )}
            </div>
          </div>

          {/* 7-Tab Student Self-Service Bar */}
          <div className="flex flex-wrap gap-2 border-b pb-2">
            {(
              [
                {
                  id: "RAILWAY",
                  label: `1. Timetable & SmartSeat (G${stuGroupNo})`,
                  icon: CalendarCheck,
                },
                {
                  id: "ADMIT",
                  label: "2. No-Dues & Hall Ticket",
                  icon: ShieldCheck,
                },
                {
                  id: "RESULTS",
                  label: "3. Grade Card & ABC Credits",
                  icon: Award,
                },
                {
                  id: "PROCTOR",
                  label: `4. Proctor & Gate-Pass (${myGatePasses.length})`,
                  icon: QrCode,
                },
                {
                  id: "PLACEMENT",
                  label: "5. Placements & Certificates",
                  icon: Briefcase,
                },
                {
                  id: "TOKEN",
                  label: `6. Book Office Queue Token (${myQueueTokens.length})`,
                  icon: Ticket,
                },
                {
                  id: "UGC",
                  label: "7. UGC e-Samadhaan & Anti-Ragging",
                  icon: Scale,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setServiceTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    serviceTab === t.id
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "border bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* STUDENT SERVICE TAB 0: GROUP (1..10) TIMETABLE & IRCTC SEAT PNR */}
          {serviceTab === "RAILWAY" && (
            <Card className="overflow-hidden border-indigo-300">
              <div className="bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-amber-400 px-2.5 py-0.5 font-mono text-xs font-extrabold text-slate-950">
                        {stuSeatTicket
                          ? `SEAT PASS: ${stuSeatTicket.pnr}`
                          : `HOME ROOM NB-${100 + stuGroupNo}`}
                      </span>
                      <span className="rounded bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                        STATUS: CNF (CONFIRMED)
                      </span>
                      <span className="text-xs text-slate-300">
                        B.Tech {myClearance.branchCode} · Semester{" "}
                        {myClearance.semester} · Group {stuGroupNo}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold sm:text-xl">
                      {stuSeatTicket
                        ? `Exam Seat Reserved: Room ${stuSeatTicket.roomNo} · Bench ${stuSeatTicket.benchNo} · Seat ${stuSeatTicket.seatCode} (${stuSeatTicket.subjectCode})`
                        : `Regular Group ${stuGroupNo} Home Room: NB-${100 + stuGroupNo}`}
                    </h3>
                    <p className="text-xs text-slate-300">
                      When an examination requisitions your regular classroom, SmartSeat & ChronoGrid automatically shifts your regular class to a verified <strong>Vacant Room (`BS-001`)</strong> or marks it cancelled so there is zero confusion.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-300">My Group:</span>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setStuGroupNo(g)}
                        className={`rounded px-2 py-1 text-xs font-bold transition-colors ${
                          stuGroupNo === g
                            ? "bg-amber-400 text-slate-950"
                            : "bg-white/10 text-white hover:bg-white/20"
                        }`}
                      >
                        G{g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                      <th className="w-28 border-r p-2.5">Day</th>
                      {stuActivePeriods.map((p) => (
                        <th key={p} className="border-r p-2.5">
                          {p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {stuActiveDays.map((day) => (
                      <tr key={day}>
                        <td className="border-r bg-muted/20 p-2.5 font-bold">
                          {day}
                        </td>
                        {stuActivePeriods.map((slot) => {
                          const item = stuGroupTimetable.find(
                            (s) => s.dayOfWeek === day && s.timeSlot === slot
                          );
                          if (!item) {
                            return (
                              <td
                                key={slot}
                                className="border-r p-2.5 text-muted-foreground"
                              >
                                —
                              </td>
                            );
                          }
                          const ov = item.liveOverride;
                          return (
                            <td
                              key={slot}
                              className={`border-r p-2.5 align-top ${
                                ov
                                  ? ov.action === "SHIFTED_TO_VACANT"
                                    ? "bg-amber-50/80 dark:bg-amber-950/30"
                                    : "bg-rose-50/80 dark:bg-rose-950/30"
                                  : ""
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono font-bold text-indigo-600">
                                  {item.subjectCode}
                                </span>
                                <span
                                  className={`font-mono text-[11px] font-bold ${
                                    ov
                                      ? "line-through text-muted-foreground"
                                      : "text-emerald-700"
                                  }`}
                                >
                                  Room {item.homeRoomNo}
                                </span>
                              </div>
                              <div className="font-semibold">
                                {item.subjectName}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {item.facultyName}
                              </div>
                              {ov && (
                                <div className="mt-1.5 rounded border border-amber-300 bg-amber-100/80 p-1.5 text-[10px] font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-200">
                                  {ov.action === "SHIFTED_TO_VACANT" ? (
                                    <span>
                                      🔄 Exam in {item.homeRoomNo} ({ov.examDate}) → Regular class shifted to{" "}
                                      <strong className="underline text-emerald-800 dark:text-emerald-300">
                                        Vacant Room {ov.shiftedToRoomNo}
                                      </strong>
                                    </span>
                                  ) : (
                                    <span className="text-rose-700">
                                      ✕ Regular class cancelled for University Exam ({ov.examDate})
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {/* STUDENT SERVICE TAB 1: EXAM SEAT, NO-DUES & HALL TICKET */}
          {serviceTab === "ADMIT" && (
            <Card className="overflow-hidden border-indigo-200 dark:border-indigo-900">
              <div className="bg-gradient-to-r from-indigo-600/10 via-emerald-500/5 to-transparent p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
                        Personal Exam Hall &amp; Seat Lookup
                      </span>
                      <span className="text-xs font-semibold text-muted-foreground">
                        Auto-matched from CoE Sitting Arrangement (`FM-EX-02`)
                      </span>
                    </div>
                    <h3 className="text-xl font-bold">
                      Room {myClearance.examHall} · {myClearance.examSeat}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Exam Date: <strong>{myClearance.examDate}</strong> ·{" "}
                      <strong>{myClearance.examSitting}</strong> · Live Attendance:{" "}
                      <strong
                        className={
                          myClearance.attendancePct < 75
                            ? "text-rose-600"
                            : "text-emerald-600"
                        }
                      >
                        {myClearance.attendancePct}%
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {myClearance.admitCardStatus === "UNLOCKED" ||
                    myClearance.admitCardStatus === "PROVISIONAL" ? (
                      <Button
                        onClick={() => setShowAdmitCardModal(true)}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Printer className="mr-1.5 h-4 w-4" />
                        View &amp; Print Official QR Admit Card
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                          <Lock className="h-4 w-4" />
                          Admit Card Locked (Clear Pending Dues Below)
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={opsBusy || myClearance.reviewRequested}
                          onClick={handleRequestClearanceReview}
                        >
                          {myClearance.reviewRequested
                            ? "✓ Review Requested"
                            : "Request Clearance Review"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 6-Stage No-Dues Clearance Progress Bar */}
                <div className="mt-5 grid gap-2.5 sm:grid-cols-6">
                  {[
                    {
                      label: "1. Accounts (ACCT)",
                      status: myClearance.accountsStatus,
                      note:
                        myClearance.accountsNote ||
                        (myClearance.feeBalance > 0
                          ? `Due ₹${myClearance.feeBalance}`
                          : "Zero fee balance"),
                    },
                    {
                      label: "2. Library (LIB)",
                      status: myClearance.libraryStatus,
                      note: myClearance.libraryNote || "No overdue books",
                    },
                    {
                      label: "3. Hostel Warden",
                      status: myClearance.hostelStatus,
                      note: myClearance.hostelName,
                    },
                    {
                      label: "4. Dept Labs",
                      status: myClearance.labStatus,
                      note: `${myClearance.branchCode} Lab Equipment`,
                    },
                    {
                      label: "5. Faculty Proctor",
                      status: myClearance.proctorStatus,
                      note:
                        myClearance.proctorNote ||
                        `Att: ${myClearance.attendancePct}% (${myClearance.proctorName})`,
                    },
                    {
                      label: "6. Exam Cell (CoE)",
                      status:
                        myClearance.admitCardStatus === "UNLOCKED"
                          ? "CLEARED"
                          : "HOLD",
                      note: `${myClearance.examHall} (${myClearance.examSeat})`,
                    },
                  ].map((step) => {
                    const ok = step.status === "CLEARED";
                    return (
                      <div
                        key={step.label}
                        className={`rounded-xl border p-3 text-xs ${
                          ok
                            ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30"
                            : "border-rose-300 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30"
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span>{step.label}</span>
                          {ok ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-rose-600" />
                          )}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold">
                          {step.status}
                        </div>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">
                          {step.note}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}

          {/* STUDENT SERVICE TAB 2: PROCTOR & DIGITAL HOSTEL GATE-PASS */}
          {serviceTab === "PROCTOR" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base">
                    Apply for Leave / Hostel Out-Pass / Medical Condonation
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <form
                    onSubmit={handleCreateGatePass}
                    className="space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs">Application Type</Label>
                        <select
                          value={gpType}
                          onChange={(e) => setGpType(e.target.value)}
                          className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                        >
                          <option value="OVERNIGHT_HOSTEL">
                            Overnight Hostel Out-Pass
                          </option>
                          <option value="MEDICAL_CONDONATION">
                            Medical Leave &amp; Attendance Condonation
                          </option>
                          <option value="DAY_OUTPASS">Day Gate-Pass</option>
                          <option value="HOME_VISIT">Home / Festival Visit</option>
                        </select>
                      </div>
                      <div>
                        <Label className="text-xs">Destination *</Label>
                        <Input
                          required
                          placeholder="e.g. Bhubaneswar / Home"
                          value={gpDest}
                          onChange={(e) => setGpDest(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <Label className="text-xs">From Date</Label>
                        <Input
                          type="date"
                          value={gpFrom}
                          onChange={(e) => setGpFrom(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">To Date</Label>
                        <Input
                          type="date"
                          value={gpTo}
                          onChange={(e) => setGpTo(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Parent Emergency Phone</Label>
                        <Input
                          value={gpPhone}
                          onChange={(e) => setGpPhone(e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">
                        Reason for Leave / Medical Details *
                      </Label>
                      <Input
                        required
                        placeholder="Describe reason for your Proctor and Hostel Warden…"
                        value={gpReason}
                        onChange={(e) => setGpReason(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={opsBusy}
                      className="w-full bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                      Submit to Proctor ({myClearance.proctorName}) &amp; Warden
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base">
                    My Digital Gate-Passes &amp; Leave Approvals ({myGatePasses.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y p-0">
                  {myGatePasses.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      No leave or hostel gate-pass requests submitted yet.
                    </div>
                  ) : (
                    myGatePasses.map((gp) => (
                      <div key={gp.id} className="space-y-2 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-indigo-600">
                            {gp.passNo} · {gp.passType.replace("_", " ")}
                          </span>
                          <span className="text-muted-foreground">
                            {gp.fromDate} → {gp.toDate}
                          </span>
                        </div>
                        <div>{gp.reason}</div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Badge variant="outline">
                            1. Proctor: {gp.proctorStatus}
                          </Badge>
                          <Badge variant="outline">
                            2. Warden: {gp.wardenStatus}
                          </Badge>
                          {gp.securityQrCode && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                              <QrCode className="h-3 w-3" />
                              Gate QR: {gp.securityQrCode}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* STUDENT SERVICE TAB 3: PLACEMENT DRIVES & CERTIFICATES */}
          {serviceTab === "PLACEMENT" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base">
                    Campus Placement Drives (`TNP` Auto-Matched for Your CGPA{" "}
                    {myClearance.cgpa})
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y p-0">
                  {placementDrives.map((d) => {
                    const isEligible =
                      myClearance.cgpa >= d.minCgpa &&
                      myClearance.activeBacklogs <= d.maxBacklogs &&
                      myClearance.attendancePct >= d.minAttendance;
                    const hasApplied = d.appliedRollNos.includes(
                      myClearance.rollNo
                    );
                    return (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold">
                              {d.companyName}
                            </span>
                            <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                              {d.packageCtc}
                            </span>
                          </div>
                          <div className="text-muted-foreground">
                            {d.roleTitle} · Date: {d.driveDate} · {d.venueRoom}
                          </div>
                          <div className="mt-1 text-[11px] text-muted-foreground">
                            Criteria: CGPA ≥ {d.minCgpa}, Backlogs ≤{" "}
                            {d.maxBacklogs}, Att ≥ {d.minAttendance}%
                          </div>
                        </div>

                        <div>
                          {hasApplied ? (
                            <span className="rounded-full bg-indigo-100 px-3 py-1 font-bold text-indigo-800">
                              ✓ Applied
                            </span>
                          ) : isEligible ? (
                            <Button
                              size="sm"
                              disabled={opsBusy}
                              onClick={() =>
                                handleApplyDrive(d.id, d.companyName)
                              }
                              className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                            >
                              1-Click Apply
                            </Button>
                          ) : (
                            <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-800">
                              Ineligible (Backlogs/CGPA)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base">
                    Instant Bonafide, NOC &amp; Official Certificates (`REG`)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  <form
                    onSubmit={handleRequestCertificate}
                    className="flex flex-wrap items-end gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <Label className="text-xs">Certificate Type</Label>
                      <select
                        value={reqCertType}
                        onChange={(e) => setReqCertType(e.target.value)}
                        className="h-9 rounded-md border bg-background px-2 text-xs"
                      >
                        <option value="BONAFIDE">Bonafide Certificate</option>
                        <option value="INTERNSHIP_NOC">
                          Summer Internship NOC
                        </option>
                        <option value="CHARACTER">Character Certificate</option>
                      </select>
                    </div>
                    <div className="flex-1 space-y-1">
                      <Label className="text-xs">Purpose</Label>
                      <Input
                        value={reqCertPurpose}
                        onChange={(e) => setReqCertPurpose(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={opsBusy}
                      className="h-9 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                    >
                      Generate Certificate
                    </Button>
                  </form>

                  <div className="divide-y border-t pt-2">
                    {myCertificates.map((c) => (
                      <div key={c.id} className="space-y-1 py-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-indigo-600">
                            {c.certNo} ({c.certType})
                          </span>
                          {c.status === "ISSUED" ? (
                            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              ISSUED · QR: {c.verifyCode}
                            </span>
                          ) : c.status === "REJECTED" ? (
                            <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                              DECLINED
                            </span>
                          ) : (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              PENDING REGISTRAR SIGN-OFF
                            </span>
                          )}
                        </div>
                        <div className="text-muted-foreground">{c.purpose}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* STUDENT SERVICE TAB 6: DIGITAL OFFICE COUNTER QUEUE TOKEN */}
          {serviceTab === "TOKEN" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base">
                    Book Digital Office Window Token (Skip Physical Queues)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!myClearance) return;
                      setOpsBusy(true);
                      try {
                        const r = await fetch("/api/tokens", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "bookToken",
                            unitCode: tokUnit,
                            purpose: tokPurpose,
                            slotWindow: tokSlot,
                            rollNo: myClearance.rollNo,
                          }),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (r.ok && d.token) {
                          toast({
                            title: `Token ${d.token.tokenNo} Booked!`,
                            description: `We will alert you when ${d.token.deskCounter} calls your token.`,
                          });
                          await fetchStudentOperations(myClearance.rollNo);
                        }
                      } finally {
                        setOpsBusy(false);
                      }
                    }}
                    className="space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs">Select Office Counter</Label>
                        <select
                          value={tokUnit}
                          onChange={(e) => setTokUnit(e.target.value)}
                          className="h-9 w-full rounded-md border bg-background px-2 text-xs font-semibold"
                        >
                          <option value="REG">Registrar / Certificates (REG)</option>
                          <option value="ACCT">Accounts &amp; Finance (ACCT)</option>
                          <option value="EXAM">Examination Cell (EXAM)</option>
                          <option value="LIB">Central Library (LIB)</option>
                          <option value="HOSTB">Hostel Office (HOSTB)</option>
                        </select>
                      </div>
                      <div>
                        <Label className="text-xs">Preferred Time Slot</Label>
                        <select
                          value={tokSlot}
                          onChange={(e) => setTokSlot(e.target.value)}
                          className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                        >
                          <option value="10:30 AM - 11:00 AM">10:30 AM - 11:00 AM</option>
                          <option value="11:00 AM - 11:30 AM">11:00 AM - 11:30 AM</option>
                          <option value="02:30 PM - 03:00 PM">02:30 PM - 03:00 PM</option>
                          <option value="03:30 PM - 04:00 PM">03:30 PM - 04:00 PM</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">Reason for Counter Visit *</Label>
                      <Input
                        required
                        value={tokPurpose}
                        onChange={(e) => setTokPurpose(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={opsBusy}
                      className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                    >
                      Book Live Window Token
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base">
                    My Active Counter Queue Tokens
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y pt-2 text-xs">
                  {myQueueTokens.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">
                      No counter tokens booked yet.
                    </div>
                  ) : (
                    myQueueTokens.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono font-extrabold text-white dark:bg-slate-100 dark:text-slate-900">
                              {t.tokenNo}
                            </span>
                            <span className="font-bold">{t.unitName}</span>
                          </div>
                          <div className="mt-1 text-muted-foreground">
                            {t.purpose} · {t.deskCounter} ({t.slotWindow})
                          </div>
                        </div>
                        <Badge
                          className={
                            t.status === "SERVING"
                              ? "bg-amber-500 text-slate-950"
                              : t.status === "COMPLETED"
                              ? "bg-emerald-600 text-white"
                              : "bg-indigo-600 text-white"
                          }
                        >
                          {t.status === "SERVING" ? "🔔 GO TO WINDOW!" : t.status}
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* STUDENT SERVICE TAB 7: UGC E-SAMADHAAN & ANONYMOUS WHISTLEBLOWER */}
          {serviceTab === "UGC" && (
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  UGC e-Samadhaan Statutory Grievance &amp; Anonymous Anti-Ragging / ICC Desk
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={handleSubmitUgcGrievance}
                  className="space-y-3 text-xs"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label className="text-xs">Statutory Category</Label>
                      <select
                        value={ugcCategory}
                        onChange={(e) => setUgcCategory(e.target.value)}
                        className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                      >
                        <option value="GRIEVANCE">
                          Academic / Exam / Hostel Grievance (20-Working-Day UGC SLA)
                        </option>
                        <option value="RAGGING">
                          Anti-Ragging Emergency Complaint (24-Hour 24x7 UGC Mandate)
                        </option>
                        <option value="HARASSMENT">
                          Internal Complaints Committee / ICC (24-Hour Confidential)
                        </option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Subject / Incident Summary *</Label>
                      <Input
                        required
                        placeholder="Brief subject of your complaint or appeal…"
                        value={ugcTitle}
                        onChange={(e) => setUgcTitle(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Detailed Description *</Label>
                    <Textarea
                      required
                      placeholder="Provide details. If you enable Anonymous Whistleblower Shield below, your name and Roll No are masked from department clerks."
                      value={ugcBody}
                      onChange={(e) => setUgcBody(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 dark:bg-amber-950/30 dark:text-amber-200">
                      <input
                        type="checkbox"
                        checked={ugcAnonymous}
                        onChange={(e) => setUgcAnonymous(e.target.checked)}
                      />
                      <span>
                        🛡️ Enable <strong>Anonymous Whistleblower Shield</strong>{" "}
                        (Masks my name &amp; Roll No from department staff; visible only to Statutory Ombudsperson)
                      </span>
                    </label>
                    <Button
                      type="submit"
                      disabled={opsBusy}
                      className="bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      Register Statutory Docket
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
        </section>
      )}

      {/* PRINTABLE OFFICIAL QR ADMIT CARD / HALL TICKET MODAL */}
      {showAdmitCardModal && myClearance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-2xl border-2 border-indigo-900 bg-white text-slate-900 shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b-2 border-slate-900 bg-slate-50 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-indigo-800">
                  C.V. Raman Global University · Office of the Controller of Examinations
                </div>
                <CardTitle className="text-lg font-extrabold text-slate-900">
                  OFFICIAL EXAMINATION ADMIT CARD &amp; HALL TICKET ({myClearance.term})
                </CardTitle>
              </div>
              <button
                type="button"
                onClick={() => setShowAdmitCardModal(false)}
                className="rounded p-1 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4 p-6 text-xs">
              <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-300 bg-slate-50 p-4">
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Candidate Name:</span>{" "}
                    <strong className="text-sm">{myClearance.studentName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">University Roll No:</span>{" "}
                    <strong className="font-mono text-sm text-indigo-700">
                      {myClearance.rollNo}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Program / Branch:</span>{" "}
                    <strong>
                      B.Tech {myClearance.branchCode} · Semester{" "}
                      {myClearance.semester} (Sec {myClearance.section})
                    </strong>
                  </div>
                </div>
                <div className="space-y-1 border-l border-slate-300 pl-4">
                  <div>
                    <span className="text-slate-500">Allocated Exam Hall:</span>{" "}
                    <strong className="text-sm text-emerald-800">
                      {myClearance.examHall}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Seat Number:</span>{" "}
                    <strong className="text-sm text-emerald-800">
                      {myClearance.examSeat}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Sitting Time:</span>{" "}
                    <strong>
                      {myClearance.examDate} · {myClearance.examSitting}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-[11px] text-emerald-950">
                <strong>✓ Multi-Department No-Dues Verification:</strong> Cleared by{" "}
                <strong>Accounts (ACCT)</strong>, <strong>Central Library (LIB)</strong>,{" "}
                <strong>Hostel Warden</strong>, <strong>{myClearance.branchCode} Labs</strong>, and{" "}
                <strong>Faculty Proctor ({myClearance.proctorName})</strong>. Digital QR Hash:{" "}
                <span className="font-mono font-bold">
                  CGU-ADMIT-{myClearance.rollNo}-VERIFIED
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setShowAdmitCardModal(false)}
                >
                  Close
                </Button>
                <Button
                  onClick={() => window.print()}
                  className="bg-indigo-700 text-white hover:bg-indigo-800"
                >
                  <Printer className="mr-1.5 h-4 w-4" />
                  Print / Save Admit Card as PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Signed-in student: synced ERP records (Phase 7a) + notification preferences (Phase 7b/7c) */}
      {isSignedInStudent && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              My Synced Campus Status &amp; Alerts
            </h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPrefsOpen(true)}
            >
              <BellRing className="mr-1.5 h-4 w-4" />
              SMS / WhatsApp / Push Preferences
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <CalendarCheck className="h-4 w-4" />
                  Synced Attendance (ERP Read-Only)
                </CardTitle>
              </CardHeader>
              <CardContent>
                {studentAttendance.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No attendance summary synced from ERP yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {studentAttendance.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="font-medium">{a.term}</span>
                        <Badge
                          variant={
                            a.percentage < 75 ? "destructive" : "secondary"
                          }
                        >
                          {a.percentage}%
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Wallet className="h-4 w-4" />
                  Synced Fee Status (ERP Read-Only)
                </CardTitle>
              </CardHeader>
              <CardContent>
                {studentFees.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No fee records synced from ERP yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {studentFees.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between text-sm"
                      >
                        <div>
                          <span className="font-medium">{f.term}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            Paid ₹{f.amountPaid.toLocaleString()} / ₹
                            {f.amountDue.toLocaleString()}
                          </span>
                        </div>
                        <Badge
                          variant={
                            f.status === "PAID" ? "secondary" : "destructive"
                          }
                        >
                          {f.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          <NotificationSettingsDialog
            open={prefsOpen}
            onOpenChange={setPrefsOpen}
          />
        </section>
      )}

      {/* Filter bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <GraduationCap className="h-4 w-4" />
            My cohort
          </span>
          <Select value={branch} onValueChange={setBranch}>
            <SelectTrigger className="w-[230px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All branches</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={semester} onValueChange={setSemester}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All semesters</SelectItem>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => (
                <SelectItem key={s} value={String(s)}>
                  Semester {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {allSections.length > 0 && (
            <Select value={section} onValueChange={setSection}>
              <SelectTrigger className="w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All sections</SelectItem>
                {allSections.map((s) => (
                  <SelectItem key={s} value={s}>
                    Section {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Filter className="h-4 w-4" />
            Filter by unit
          </span>
          <Select value={unit} onValueChange={setUnit}>
            <SelectTrigger className="w-[240px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All units</SelectItem>
              {cards.map((c) => (
                <SelectItem key={c.unitId} value={c.unitId}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {allTags.length > 0 && (
            <>
              <span className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Tag className="h-4 w-4" />
                Audience
              </span>
              <Select value={tag} onValueChange={setTag}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All audiences</SelectItem>
                  {allTags.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}

          {anyFilter && (
            <button
              type="button"
              onClick={() => {
                setUnit(ALL);
                setTag(ALL);
                setBranch(ALL);
                setSemester(ALL);
                setSection(ALL);
              }}
              className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Active notices */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">Active Notices</h2>
        {filteredNotices.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No active public notices for this cohort right now.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {filteredNotices.map((n) => (
              <Card key={n.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="font-semibold">{n.title}</span>
                    <PriorityBadge priority={n.priority} />
                  </div>
                  <DeadlineCountdown
                    deadline={n.deadline}
                    showIcon
                    className="text-sm"
                  />
                  {n.latestUpdate && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      <span className="font-semibold">🔔 Update:</span>{" "}
                      {n.latestUpdate}
                    </div>
                  )}
                  {n.content && (
                    <Markdown
                      content={n.content}
                      className="rounded-md border bg-muted/30 p-3"
                    />
                  )}
                  <div className="text-sm text-muted-foreground">
                    <span className="font-medium">Units involved: </span>
                    {n.units.map((u) => u.name).join(", ") || "—"}
                  </div>
                  {n.cohorts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        For:
                      </span>
                      {n.cohorts.map((c, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium"
                        >
                          <GraduationCap className="h-3 w-3" />
                          {cohortLabel(c)}
                        </span>
                      ))}
                    </div>
                  )}
                  {n.audienceTags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {n.audienceTags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTag(t)}
                          className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                        >
                          <Tag className="h-3 w-3" />
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                  {n.attachments.length > 0 && (
                    <AttachmentList
                      attachments={n.attachments}
                      className="pt-1"
                    />
                  )}
                  <div className="border-t pt-2">
                    <ComplianceReportButton
                      noticeId={n.id}
                      noticeTitle={n.title}
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Readiness board */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">Unit Readiness Board</h2>
        <UnitReadinessBoard
          initial={cards}
          filterUnitId={unit === ALL ? undefined : unit}
        />
      </section>

      {/* Rules that apply to you (Phase 6 §4.1, Tier 1 — deterministic) */}
      <section>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
          <ScrollText className="h-5 w-5" />
          Rules that apply to you
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          The rules currently binding your cohort. New and upcoming ones are
          highlighted.
        </p>
        {rulesLoading ? (
          <Card>
            <CardContent className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading your rules…
            </CardContent>
          </Card>
        ) : rulesError ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Couldn&apos;t load your rules right now. Please refresh to try
              again.
            </CardContent>
          </Card>
        ) : rules.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No rules currently apply to you.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">{rules.map(renderApplicableRule)}</div>
        )}
      </section>

      {/* Your situation (Phase 6 §4.2/§4.3, Tier 2 — AI, advisory) */}
      <section>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
          <Sparkles className="h-5 w-5" />
          Your situation
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Describe what&apos;s going on and we&apos;ll surface the rules most
          relevant to you.
        </p>
        <Card>
          <CardContent className="space-y-3 p-4">
            <Textarea
              value={situation}
              onChange={(e) => setSituation(e.target.value)}
              placeholder="e.g. I'm a hosteller travelling home next week and might miss the fee deadline."
              className="min-h-[100px]"
              disabled={situationBusy}
            />
            <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                disabled={situationBusy}
                className="mt-0.5 h-4 w-4 rounded border-input"
              />
              <span>
                Share this as a hardship signal (optional). Your note stays
                private; if shared, it is anonymised and only ever counted in
                aggregate.
              </span>
            </label>
            <div className="flex justify-end">
              <Button onClick={submitSituation} disabled={situationBusy}>
                {situationBusy && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Find relevant rules
              </Button>
            </div>
          </CardContent>
        </Card>

        {relevance &&
          (() => {
            const fallback =
              relevance.degraded || relevance.applicable.length === 0;
            if (!fallback) {
              return (
                <div className="mt-3 grid gap-3">
                  {relevance.applicable.map((r) => (
                    <Card key={r.ruleRef}>
                      <CardContent className="space-y-2 p-4">
                        <span className="font-semibold">{r.title}</span>
                        <p className="text-sm text-muted-foreground">
                          {r.whyRelevant}
                        </p>
                        <div className="text-xs text-muted-foreground">
                          Reference: {r.ruleRef}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              );
            }
            return (
              <div className="mt-3 space-y-3">
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  {relevance.degraded
                    ? "Smart relevance is unavailable right now — here are all the rules that currently apply to you."
                    : "No rule specifically matched your situation — here are all the rules that currently apply to you."}
                </div>
                {rules.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No rules currently apply to you.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-3">
                    {rules.map(renderApplicableRule)}
                  </div>
                )}
              </div>
            );
          })()}
      </section>
    </div>
  );
}
