"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  UserCheck,
  ArrowRightLeft,
  ClipboardCheck,
  FileCheck2,
  Wallet,
  BookOpen,
  CheckCircle2,
  RefreshCw,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Plus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface InvigilationDutyItem {
  id: string;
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
  status: string;
  swapRequestedBy: string | null;
  swappedWith: string | null;
  attendanceMarked: boolean;
}

interface FacultySubstituteItem {
  id: string;
  leaveDate: string;
  dayOfWeek: string;
  timeSlot: string;
  absentFacultyName: string;
  leaveReason: string;
  courseCode: string;
  semester: number;
  groupNo: number;
  roomNo: string;
  subjectCode: string;
  subjectName: string;
  substituteFacultyName: string;
  substituteReason: string;
  status: string;
}

interface ExamChallanItem {
  id: string;
  challanNo: string;
  requisitionId: string;
  roomNo: string;
  examDate: string;
  timeSlot: string;
  totalAllotted: number;
  presentCount: number;
  absentRollNos: string[];
  ufmRollNos: string[];
  invigilatorName: string;
  bundleStatus: string;
  submittedAt: string;
}

interface CourseFileDossierItem {
  id: string;
  dossierNo: string;
  courseCode: string;
  semester: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  weeklyLectures: number;
  allottedRooms: string;
  avgAttendancePct: number;
  rectaStudentCount: number;
  assignmentsCount: number;
  coPoAttainment: string;
  remedialActionTaken: string;
  iqacStatus: string;
  generatedAt: string;
}

interface FeeUtrItem {
  id: string;
  utrNumber: string;
  receiptNo: string | null;
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  amountPaid: number;
  paymentMode: string;
  status: string;
  verifiedBy: string | null;
}

interface AssetIssueItem {
  id: string;
  issueCode: string;
  unitCode: string;
  assetType: string;
  itemTitle: string;
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  fineAmount: number;
  status: string;
  issuedBy: string;
}

interface SeatCell {
  benchNo: number;
  seatPos: string;
  seatCode: string;
  status: "CNF" | "VACANT_BUFFER";
  cohortLabel: string | null;
  subjectCode: string | null;
  rollNo: string | null;
}

interface ExamRequisitionSummary {
  id: string;
  pnrNo: string;
  eventTitle: string;
  examDate: string;
  dayOfWeek: string;
  timeSlot: string;
  roomNo: string;
  building: string;
  roomCapacity: number;
  bookedCourseA: string;
  bookedSubjectA: string;
  bookedCourseB: string | null;
  seatMapJson: SeatCell[];
}

export function EmployeeAutomationHub() {
  const [activeTab, setActiveTab] = useState<
    | "AUTOPILOT"
    | "INVIGILATION"
    | "SUBSTITUTE"
    | "CHALLAN"
    | "DOSSIER"
    | "FEE_UTR"
    | "ASSETS"
    | "EWS_RADAR"
    | "WORKLOAD_AUDIT"
  >("AUTOPILOT");

  const [autopilotRules, setAutopilotRules] = useState<
    {
      id: string;
      code: string;
      name: string;
      description: string;
      scheduleCron: string;
      ownerUnitCode: string;
      isEnabled: boolean;
      lastRunAt: string | null;
      lastSummary: string | null;
      totalRuns: number;
    }[]
  >([]);
  const [autopilotLogs, setAutopilotLogs] = useState<
    {
      id: string;
      ruleCode: string;
      ruleName: string;
      triggeredBy: string;
      itemsAffected: number;
      summary: string;
      createdAt: string;
    }[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [courses, setCourses] = useState<{ code: string; name: string }[]>([]);
  const [subjects, setSubjects] = useState<
    {
      courseCode: string;
      semester: number;
      subjectCode: string;
      subjectName: string;
      facultyName: string;
    }[]
  >([]);
  const [facultyList, setFacultyList] = useState<string[]>([]);
  const [invigilationDuties, setInvigilationDuties] = useState<
    InvigilationDutyItem[]
  >([]);
  const [substitutions, setSubstitutions] = useState<FacultySubstituteItem[]>(
    []
  );
  const [bundleChallans, setBundleChallans] = useState<ExamChallanItem[]>([]);
  const [dossiers, setDossiers] = useState<CourseFileDossierItem[]>([]);
  const [feeUtrs, setFeeUtrs] = useState<FeeUtrItem[]>([]);
  const [assetLogs, setAssetLogs] = useState<AssetIssueItem[]>([]);
  const [examRequisitions, setExamRequisitions] = useState<
    ExamRequisitionSummary[]
  >([]);
  const [rankedSubs, setRankedSubs] = useState<
    {
      facultyName: string;
      department: string;
      totalScore: number;
      domainScore: number;
      workloadHeadroomScore: number;
      equityScore: number;
      restScore: number;
      weeklyHours: number;
      ugcCapHours: number;
      pastSubstitutions: number;
      rationale: string;
    }[]
  >([]);
  const [ewsRadar, setEwsRadar] = useState<
    {
      rollNo: string;
      studentName: string;
      branchCode: string;
      semester: number;
      attendancePct: number;
      cgpa: number;
      activeBacklogs: number;
      riskScore: number;
      riskBand: string;
      riskFactors: string[];
      recommendedAction: string;
      ownerUnitCode: string;
      assignedToName: string;
      interventionStatus: string;
      resolutionNote: string | null;
    }[]
  >([]);
  const [workloadAudit, setWorkloadAudit] = useState<{
    totalSlots: number;
    clashFreeIntegrityPct: number;
    facultyClashes: { dayOfWeek: string; timeSlot: string; facultyName: string; cohorts: string[] }[];
    roomClashes: { dayOfWeek: string; timeSlot: string; roomNo: string; cohorts: string[] }[];
    facultyWorkloads: {
      facultyName: string;
      designationTier: string;
      ugcNormHours: number;
      assignedHours: number;
      assignedSlots: number;
      utilizationPct: number;
      status: string;
    }[];
  } | null>(null);

  // Engine 1 State: Swap selector
  const [swapTargetByDuty, setSwapTargetByDuty] = useState<
    Record<string, string>
  >({});

  // Engine 2 State: Leave & Substitute Matcher
  const [absentFaculty, setAbsentFaculty] = useState("Prof. R. K. Sharma");
  const [leaveDate, setLeaveDate] = useState("2026-11-16");
  const [leaveDay, setLeaveDay] = useState("MONDAY");
  const [leaveSlot, setLeaveSlot] = useState("09:00 AM - 10:00 AM");
  const [leaveReason, setLeaveReason] = useState(
    "Academic Conference / Medical Leave"
  );

  // Engine 3 State: Digital Exam Hall Invigilator Pad
  const [selectedReqId, setSelectedReqId] = useState<string>("");
  const [seatStatusMap, setSeatStatusMap] = useState<
    Record<string, "PRESENT" | "ABSENT" | "UFM">
  >({});

  // Engine 4 State: Course File Dossier Generator
  const [dosCourse, setDosCourse] = useState("CSE");
  const [dosSem, setDosSem] = useState("5");
  const [dosSubj, setDosSubj] = useState("CS30101");

  // Engine 5 State: Submit New UTR
  const [utrRoll, setUtrRoll] = useState("2301020003");
  const [utrName, setUtrName] = useState("Rohan Verma");
  const [utrBranch, setUtrBranch] = useState("CSE");
  const [utrAmount, setUtrAmount] = useState("18500");
  const [utrCode, setUtrCode] = useState("");

  // Engine 6 State: Issue Asset Hold
  const [assetUnit, setAssetUnit] = useState("LIB");
  const [assetRoll, setAssetRoll] = useState("2301020001");
  const [assetStudent, setAssetStudent] = useState("Aarav Sharma");
  const [assetBranch, setAssetBranch] = useState("CSE");
  const [assetTitle, setAssetTitle] = useState("");
  const [assetFine, setAssetFine] = useState("0");

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const fetchAutomationData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, autoRes] = await Promise.all([
        fetch("/api/operations/employee-automation"),
        fetch("/api/autopilot"),
      ]);
      if (autoRes.ok) {
        const autoData = await autoRes.json();
        setAutopilotRules(autoData.rules || []);
        setAutopilotLogs(autoData.logs || []);
      }
      if (!res.ok) throw new Error("Failed to load employee automation hub");
      const data = await res.json();
      setCourses(data.courses || []);
      setSubjects(data.subjects || []);
      setFacultyList(data.facultyList || []);
      setInvigilationDuties(data.invigilationDuties || []);
      setSubstitutions(data.substitutions || []);
      setBundleChallans(data.bundleChallans || []);
      setDossiers(data.dossiers || []);
      setFeeUtrs(data.feeUtrs || []);
      setAssetLogs(data.assetLogs || []);
      const reqs: ExamRequisitionSummary[] = data.examRequisitions || [];
      setExamRequisitions(reqs);
      setEwsRadar(data.ewsRadar || []);
      setWorkloadAudit(data.workloadAudit || null);
      if (reqs.length > 0 && !selectedReqId) {
        setSelectedReqId(reqs[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedReqId]);

  useEffect(() => {
    fetchAutomationData();
  }, [fetchAutomationData]);

  const postAction = async (
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/employee-automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "Action failed");
        return null;
      }
      showToast(successMsg);
      await fetchAutomationData();
      return data;
    } finally {
      setBusy(false);
    }
  };

  const activeExamReq =
    examRequisitions.find((r) => r.id === selectedReqId) ||
    examRequisitions[0] ||
    null;

  const occupiedExamSeats = (activeExamReq?.seatMapJson || []).filter(
    (s) => s.status === "CNF" && s.rollNo
  );

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-2xl border bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                University Employee Task Automation Suite (6 Engines Active)
              </span>
              <span className="rounded-md bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                Connected to SmartSeat, ChronoGrid, No-Dues &amp; IQAC
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Zero-Paperwork Automation for Faculty, Exam Cell, Accounts, Library &amp; IQAC
            </h1>
            <p className="max-w-3xl text-xs text-slate-300 sm:text-sm">
              Automates the 6 most time-consuming daily university employee tasks: Clash-Free Exam Invigilation Roster, Faculty Leave Substitute Matcher, Digital Invigilator Booklet Challan, 1-Click NAAC/IQAC Course File Dossier, Instant Fee UTR Unblock, and Live Library/Lab Hold &amp; Release.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={fetchAutomationData}
              disabled={loading}
            >
              <RefreshCw
                className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
            >
              <Link href="/dashboard/smartseat">
                Open Smart Sitting &amp; Timetable →
              </Link>
            </Button>
          </div>
        </div>

        {/* 6 Engine KPI Summary */}
        <div className="mt-5 grid gap-2.5 sm:grid-cols-6">
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-[10px] uppercase text-slate-300">
              1. Invigilation Roster
            </div>
            <div className="mt-0.5 text-lg font-bold text-amber-300">
              {invigilationDuties.length} Halls Assigned
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-[10px] uppercase text-slate-300">
              2. Class Substitutes
            </div>
            <div className="mt-0.5 text-lg font-bold text-emerald-400">
              {substitutions.length} Auto-Matched
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-[10px] uppercase text-slate-300">
              3. Booklet Challans
            </div>
            <div className="mt-0.5 text-lg font-bold text-sky-300">
              {bundleChallans.length} CoE Bundles
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-[10px] uppercase text-slate-300">
              4. NAAC Course Files
            </div>
            <div className="mt-0.5 text-lg font-bold text-indigo-300">
              {dossiers.length} SSR Dossiers
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-[10px] uppercase text-slate-300">
              5. Fee UTR Queue
            </div>
            <div className="mt-0.5 text-lg font-bold text-emerald-300">
              {feeUtrs.filter((u) => u.status !== "VERIFIED").length} Pending UTR
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-[10px] uppercase text-slate-300">
              6. Library / Lab Holds
            </div>
            <div className="mt-0.5 text-lg font-bold text-rose-300">
              {assetLogs.filter((a) => a.status === "HOLD_ACTIVE").length} Active Holds
            </div>
          </div>
        </div>
      </div>

      {/* 7-Tab Navigation Bar */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {(
          [
            {
              id: "AUTOPILOT",
              label: "⚡ Daily Scheduled Autopilot",
              icon: Sparkles,
            },
            {
              id: "INVIGILATION",
              label: "1. Auto-Invigilation Duty & Swap",
              icon: UserCheck,
            },
            {
              id: "SUBSTITUTE",
              label: "2. Faculty Leave & Substitute Matcher",
              icon: ArrowRightLeft,
            },
            {
              id: "CHALLAN",
              label: "3. Digital Exam Invigilator Pad & Challan",
              icon: ClipboardCheck,
            },
            {
              id: "DOSSIER",
              label: "4. 1-Click NAAC / IQAC Course File",
              icon: FileCheck2,
            },
            {
              id: "FEE_UTR",
              label: "5. Fee UTR Verify & Auto-Unblock",
              icon: Wallet,
            },
            {
              id: "ASSETS",
              label: "6. Library & Lab Instant Hold / Release",
              icon: BookOpen,
            },
            {
              id: "EWS_RADAR",
              label: "7. Student EWS Risk Radar",
              icon: AlertTriangle,
            },
            {
              id: "WORKLOAD_AUDIT",
              label: "8. UGC Workload & Clash Audit",
              icon: ShieldCheck,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* ENGINE 0: DAILY SCHEDULED AUTOPILOT RULES & LIVE EXECUTION LOG      */}
      {/* =================================================================== */}
      {activeTab === "AUTOPILOT" && (
        <div className="space-y-5">
          <Card className="border-amber-300 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <h3 className="text-base font-bold">
                  CampusSync Daily Autopilot — Background Repetitive Task Runner
                </h3>
                <p className="text-xs text-muted-foreground">
                  Runs automatically via <code>scheduler.py</code> / Vercel Cron (<code>/api/cron/run?task=all</code>) or in 1 click below — delivering 9 AM Morning Desk briefs, flagging &lt;75% attendance, chasing unacknowledged notices, and auto-unlocking cleared Hall Tickets.
                </p>
              </div>
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await fetch("/api/autopilot", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "runAutopilot" }),
                    });
                    if (res.ok) {
                      showToast("Executed all enabled Daily Autopilot rules & updated live logs!");
                      await fetchAutomationData();
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                ▶ Run All Daily Autopilot Sweeps Now
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {autopilotRules.map((rule) => (
              <Card key={rule.id} className="border-indigo-200/70 dark:border-indigo-900/50">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {rule.scheduleCron}
                        </Badge>
                        <Badge className="bg-indigo-600 text-[10px] text-white">
                          {rule.ownerUnitCode}
                        </Badge>
                        <Badge
                          className={
                            rule.isEnabled
                              ? "bg-emerald-600 text-[10px] text-white"
                              : "bg-slate-400 text-[10px] text-white"
                          }
                        >
                          {rule.isEnabled ? "ACTIVE" : "PAUSED"}
                        </Badge>
                      </div>
                      <h4 className="mt-1.5 text-sm font-bold">{rule.name}</h4>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{rule.description}</p>
                  {rule.lastSummary && (
                    <div className="rounded-lg bg-muted/50 p-2 text-[11px]">
                      <strong>Last Run ({rule.totalRuns}x):</strong> {rule.lastSummary}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await fetch("/api/autopilot", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "toggleRule",
                              id: rule.id,
                              isEnabled: !rule.isEnabled,
                            }),
                          });
                          await fetchAutomationData();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="h-7 text-xs"
                    >
                      {rule.isEnabled ? "Pause Schedule" : "Enable Schedule"}
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const res = await fetch("/api/autopilot", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "runAutopilot",
                              ruleCode: rule.code,
                            }),
                          });
                          if (res.ok) {
                            showToast(`Executed ${rule.name}!`);
                            await fetchAutomationData();
                          }
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="h-7 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                    >
                      Run Rule Now
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {autopilotLogs.length > 0 && (
            <Card>
              <CardHeader className="border-b py-3">
                <CardTitle className="text-sm">
                  Recent Autopilot Execution Audit Trail
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                      <th className="p-2.5">Rule</th>
                      <th className="p-2.5">Triggered By</th>
                      <th className="p-2.5">Summary</th>
                      <th className="p-2.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {autopilotLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="p-2.5 font-semibold">{l.ruleName}</td>
                        <td className="p-2.5">{l.triggeredBy}</td>
                        <td className="p-2.5 text-muted-foreground">{l.summary}</td>
                        <td className="p-2.5 whitespace-nowrap text-[11px] text-muted-foreground">
                          {new Date(l.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 1: 1-CLICK AUTO-INVIGILATION DUTY ALLOCATOR & PEER SWAP      */}
      {/* =================================================================== */}
      {activeTab === "INVIGILATION" && (
        <div className="space-y-4">
          <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <h3 className="text-base font-bold text-indigo-950 dark:text-indigo-200">
                  Engine 1: Clash-Free Exam Invigilation Duty Allocator &amp; 1-Click Peer Swap
                </h3>
                <p className="text-xs text-muted-foreground">
                  Automatically scans every SmartSeat Exam Room and cross-checks the ChronoGrid Timetable so only teachers with <strong>zero regular classes</strong> in that time slot are assigned invigilation duty.
                </p>
              </div>
              <Button
                onClick={() =>
                  postAction(
                    { action: "autoAllocateInvigilation" },
                    "Auto-allocated clash-free Chief & Co-Invigilators across all Exam Halls!"
                  )
                }
                disabled={busy}
                className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                1-Click Auto-Allot Invigilators for All Exam Halls
              </Button>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                  <th className="p-3">Exam Hall &amp; Ref</th>
                  <th className="p-3">Date &amp; Sitting</th>
                  <th className="p-3">Chief Invigilator</th>
                  <th className="p-3">Co-Invigilator</th>
                  <th className="p-3">Timetable Clash Check</th>
                  <th className="p-3">1-Click Peer Duty Swap</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invigilationDuties.map((d) => (
                  <tr key={d.id} className="hover:bg-accent/20">
                    <td className="p-3">
                      <div className="font-mono text-sm font-bold text-indigo-600">
                        Room {d.roomNo}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.building} · {d.pnrNo}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold">
                        {d.examDate} ({d.dayOfWeek})
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.timeSlot}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-bold">{d.chiefFacultyName}</div>
                      <Badge variant="outline">{d.chiefDept}</Badge>
                    </td>
                    <td className="p-3">
                      <div className="font-bold">{d.coFacultyName}</div>
                      <Badge variant="outline">{d.coDept}</Badge>
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                        {d.clashCheckNote}
                      </span>
                      {d.swappedWith && (
                        <div className="mt-1 text-[10px] font-semibold text-indigo-600">
                          🔄 Swapped: {d.swapRequestedBy} → {d.swappedWith}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={
                            swapTargetByDuty[d.id] ||
                            facultyList.find(
                              (f) =>
                                f !== d.chiefFacultyName && f !== d.coFacultyName
                            ) ||
                            "Dr. M. Chatterjee"
                          }
                          onChange={(e) =>
                            setSwapTargetByDuty((prev) => ({
                              ...prev,
                              [d.id]: e.target.value,
                            }))
                          }
                          className="h-8 rounded border bg-background px-2 text-xs"
                        >
                          {facultyList.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs font-semibold"
                          disabled={busy}
                          onClick={() =>
                            postAction(
                              {
                                action: "swapInvigilationDuty",
                                id: d.id,
                                roleToSwap: "CHIEF",
                                newFacultyName:
                                  swapTargetByDuty[d.id] || "Dr. M. Chatterjee",
                              },
                              `Approved Invigilation Duty Swap in Room ${d.roomNo}!`
                            )
                          }
                        >
                          Swap Duty
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 2: AUTOMATED FACULTY LEAVE & SUBSTITUTE TEACHER MATCHER      */}
      {/* =================================================================== */}
      {activeTab === "SUBSTITUTE" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="h-fit lg:col-span-1">
            <CardHeader className="border-b bg-slate-950 text-white rounded-t-xl pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowRightLeft className="h-5 w-5 text-amber-400" />
                Log Faculty Leave &amp; Auto-Find Substitute
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postAction(
                    {
                      action: "autoMatchSubstitute",
                      absentFacultyName: absentFaculty,
                      leaveDate,
                      dayOfWeek: leaveDay,
                      timeSlot: leaveSlot,
                      leaveReason,
                    },
                    `Matched clash-free substitute teacher for ${absentFaculty} on ${leaveDay} (${leaveSlot})!`
                  );
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <Label className="text-xs">Faculty Taking Leave *</Label>
                  <select
                    value={absentFaculty}
                    onChange={(e) => setAbsentFaculty(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-xs font-bold"
                  >
                    {facultyList.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Leave Date</Label>
                    <Input
                      type="date"
                      value={leaveDate}
                      onChange={(e) => setLeaveDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Day of Week</Label>
                    <select
                      value={leaveDay}
                      onChange={(e) => setLeaveDay(e.target.value)}
                      className="h-10 w-full rounded-md border bg-background px-2 text-xs font-semibold"
                    >
                      {[
                        "MONDAY",
                        "TUESDAY",
                        "WEDNESDAY",
                        "THURSDAY",
                        "FRIDAY",
                        "SATURDAY",
                      ].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Period / Time Slot</Label>
                  <select
                    value={leaveSlot}
                    onChange={(e) => setLeaveSlot(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-2 text-xs font-semibold"
                  >
                    <option value="09:00 AM - 10:00 AM">
                      09:00 AM - 10:00 AM
                    </option>
                    <option value="10:00 AM - 12:00 Noon">
                      10:00 AM - 12:00 Noon
                    </option>
                    <option value="02:00 PM - 04:00 PM">
                      02:00 PM - 04:00 PM
                    </option>
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Reason for Leave</Label>
                  <Input
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                  />
                </div>
                <div className="space-y-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await fetch(
                          "/api/operations/employee-automation",
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "rankSubstituteCandidates",
                              absentFacultyName: absentFaculty,
                              leaveDate,
                              dayOfWeek: leaveDay,
                              timeSlot: leaveSlot,
                              leaveReason,
                            }),
                          }
                        );
                        const d = await res.json().catch(() => ({}));
                        if (res.ok) {
                          setRankedSubs(d.candidates || []);
                          showToast(
                            `Ranked ${(d.candidates || []).length} clash-free colleagues via 5-Factor TOPSIS!`
                          );
                        }
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="w-full text-xs font-bold"
                  >
                    🔍 Rank Top-5 Candidates (TOPSIS Score)
                  </Button>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                  >
                    <Sparkles className="mr-1.5 h-4 w-4" />
                    Auto-Match Best Colleague &amp; Assign
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto lg:col-span-2">
            {rankedSubs.length > 0 && (
              <div className="border-b bg-indigo-50/50 p-4 dark:bg-indigo-950/20">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                    TOPSIS 5-Factor Substitute Suitability Ranking (Excludes Teaching, Invigilation &amp; Leave)
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {rankedSubs.map((cand, idx) => (
                    <div
                      key={cand.facultyName}
                      className="flex items-center justify-between gap-2 rounded-lg border bg-background p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold">
                          <Badge className="bg-indigo-600 text-[10px] text-white">
                            #{idx + 1} · {cand.totalScore}/100
                          </Badge>
                          <span className="truncate">{cand.facultyName}</span>
                        </div>
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          Domain {cand.domainScore}/35 · UGC Headroom{" "}
                          {cand.workloadHeadroomScore}/25 · Equity{" "}
                          {cand.equityScore}/20 · Rest {cand.restScore}/20
                        </div>
                      </div>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          postAction(
                            {
                              action: "autoMatchSubstitute",
                              absentFacultyName: absentFaculty,
                              leaveDate,
                              dayOfWeek: leaveDay,
                              timeSlot: leaveSlot,
                              leaveReason,
                              chosenFacultyName: cand.facultyName,
                            },
                            `Assigned ${cand.facultyName} (TOPSIS ${cand.totalScore}/100)!`
                          )
                        }
                        className="h-7 shrink-0 bg-emerald-600 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        Assign
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Active Faculty Leave &amp; Auto-Matched Substitute Lectures (
                {substitutions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {substitutions.map((sub) => (
                <div key={sub.id} className="space-y-2 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono font-bold text-indigo-900">
                        {sub.courseCode} · Sem {sub.semester} · Group{" "}
                        {sub.groupNo} (Room {sub.roomNo})
                      </span>
                      <span className="font-semibold">
                        {sub.subjectCode} — {sub.subjectName}
                      </span>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                      {sub.status}
                    </span>
                  </div>
                  <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        On Leave ({sub.leaveDate} · {sub.dayOfWeek} ·{" "}
                        {sub.timeSlot}):
                      </div>
                      <div className="font-bold text-rose-700 dark:text-rose-400">
                        {sub.absentFacultyName} ({sub.leaveReason})
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        Auto-Assigned Substitute Faculty:
                      </div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        ✓ {sub.substituteFacultyName}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {sub.substituteReason}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 3: DIGITAL EXAM HALL INVIGILATOR PAD & BOOKLET CHALLAN       */}
      {/* =================================================================== */}
      {activeTab === "CHALLAN" && (
        <div className="space-y-5">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Left 2 Cols: Interactive Seat Attendance Tap Pad */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div>
                  <CardTitle className="text-base">
                    Digital Exam Hall Invigilator Pad — Tap Any Seat to Mark{" "}
                    <span className="text-rose-600">ABSENT</span> or{" "}
                    <span className="text-purple-600">UFM</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Connected live to the SmartSeat Bench Map. Eliminates paper attendance sheets in the exam room.
                  </p>
                </div>
                <select
                  value={selectedReqId}
                  onChange={(e) => {
                    setSelectedReqId(e.target.value);
                    setSeatStatusMap({});
                  }}
                  className="h-9 rounded-md border bg-background px-3 font-mono text-xs font-bold"
                >
                  {examRequisitions.map((r) => (
                    <option key={r.id} value={r.id}>
                      Room {r.roomNo} ({r.examDate} · {r.timeSlot})
                    </option>
                  ))}
                </select>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {activeExamReq && (
                  <>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {occupiedExamSeats.map((s) => {
                        const roll = s.rollNo!;
                        const st = seatStatusMap[roll] || "PRESENT";
                        return (
                          <button
                            key={s.seatCode}
                            type="button"
                            onClick={() => {
                              setSeatStatusMap((prev) => {
                                const cur = prev[roll] || "PRESENT";
                                const next =
                                  cur === "PRESENT"
                                    ? "ABSENT"
                                    : cur === "ABSENT"
                                    ? "UFM"
                                    : "PRESENT";
                                return { ...prev, [roll]: next };
                              });
                            }}
                            className={`rounded-lg border p-2 text-center text-[10px] transition-all ${
                              st === "PRESENT"
                                ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200"
                                : st === "ABSENT"
                                ? "border-rose-400 bg-rose-100 font-bold text-rose-900 dark:bg-rose-950 dark:text-rose-200"
                                : "border-purple-400 bg-purple-100 font-bold text-purple-900 dark:bg-purple-950 dark:text-purple-200"
                            }`}
                          >
                            <div className="font-mono font-extrabold">
                              {s.seatCode}
                            </div>
                            <div className="truncate font-mono">{roll}</div>
                            <div className="mt-0.5 text-[9px] uppercase">
                              {st}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3.5 text-xs">
                      <div className="flex flex-wrap gap-4">
                        <span>
                          Total Seated:{" "}
                          <strong>{occupiedExamSeats.length}</strong>
                        </span>
                        <span className="text-emerald-700 font-bold">
                          Present (Booklets):{" "}
                          {
                            occupiedExamSeats.filter(
                              (s) =>
                                (seatStatusMap[s.rollNo!] || "PRESENT") ===
                                "PRESENT"
                            ).length
                          }
                        </span>
                        <span className="text-rose-700 font-bold">
                          Absent:{" "}
                          {
                            occupiedExamSeats.filter(
                              (s) => seatStatusMap[s.rollNo!] === "ABSENT"
                            ).length
                          }
                        </span>
                        <span className="text-purple-700 font-bold">
                          UFM Cases:{" "}
                          {
                            occupiedExamSeats.filter(
                              (s) => seatStatusMap[s.rollNo!] === "UFM"
                            ).length
                          }
                        </span>
                      </div>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          const absents = occupiedExamSeats
                            .filter((s) => seatStatusMap[s.rollNo!] === "ABSENT")
                            .map((s) => s.rollNo!);
                          const ufms = occupiedExamSeats
                            .filter((s) => seatStatusMap[s.rollNo!] === "UFM")
                            .map((s) => s.rollNo!);
                          postAction(
                            {
                              action: "submitExamBundleChallan",
                              requisitionId: activeExamReq.id,
                              roomNo: activeExamReq.roomNo,
                              examDate: activeExamReq.examDate,
                              timeSlot: activeExamReq.timeSlot,
                              totalAllotted: occupiedExamSeats.length,
                              absentRollNos: absents,
                              ufmRollNos: ufms,
                            },
                            `Generated & Submitted Answer-Script Bundle Challan for Room ${activeExamReq.roomNo} to CoE!`
                          );
                        }}
                        className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                      >
                        Sign &amp; Submit Answer-Script Bundle Challan to CoE
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Right Col: Submitted Answer-Script Bundle Challans */}
            <Card className="lg:col-span-1">
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  CoE Answer-Script Bundle Challans ({bundleChallans.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y p-0">
                {bundleChallans.map((ch) => (
                  <div key={ch.id} className="space-y-2 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-indigo-600">
                        {ch.challanNo}
                      </span>
                      <Badge className="bg-emerald-600 text-white">
                        {ch.bundleStatus}
                      </Badge>
                    </div>
                    <div className="font-semibold">
                      Room {ch.roomNo} · {ch.examDate} ({ch.timeSlot})
                    </div>
                    <div className="rounded border bg-muted/30 p-2 text-[11px]">
                      <div>
                        Booklets Collected:{" "}
                        <strong className="text-emerald-700">
                          {ch.presentCount} / {ch.totalAllotted}
                        </strong>
                      </div>
                      <div>
                        Absent Roll Nos:{" "}
                        <span className="font-mono text-rose-700">
                          {Array.isArray(ch.absentRollNos) &&
                          ch.absentRollNos.length > 0
                            ? ch.absentRollNos.join(", ")
                            : "None (100% Present)"}
                        </span>
                      </div>
                      {Array.isArray(ch.ufmRollNos) &&
                        ch.ufmRollNos.length > 0 && (
                          <div>
                            UFM Cases:{" "}
                            <span className="font-mono text-purple-700">
                              {ch.ufmRollNos.join(", ")}
                            </span>
                          </div>
                        )}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Signed by: {ch.invigilatorName}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 4: 1-CLICK AUTOMATED FACULTY COURSE FILE & NAAC DOSSIER      */}
      {/* =================================================================== */}
      {activeTab === "DOSSIER" && (
        <div className="space-y-5">
          <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
            <CardContent className="flex flex-wrap items-end justify-between gap-4 p-4 text-xs">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <Label className="text-xs">Course / Branch</Label>
                  <select
                    value={dosCourse}
                    onChange={(e) => setDosCourse(e.target.value)}
                    className="mt-1 h-9 rounded-md border bg-background px-3 text-xs font-bold"
                  >
                    {courses.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Semester</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={dosSem}
                    onChange={(e) => setDosSem(e.target.value)}
                    className="mt-1 h-9 w-24 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Subject Code</Label>
                  <select
                    value={dosSubj}
                    onChange={(e) => setDosSubj(e.target.value)}
                    className="mt-1 h-9 rounded-md border bg-background px-3 font-mono text-xs font-bold"
                  >
                    {subjects.map((s) => (
                      <option key={s.subjectCode} value={s.subjectCode}>
                        {s.subjectCode} — {s.subjectName} ({s.facultyName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button
                onClick={() =>
                  postAction(
                    {
                      action: "generateCourseFileDossier",
                      courseCode: dosCourse,
                      semester: Number(dosSem),
                      subjectCode: dosSubj,
                    },
                    `Auto-compiled NAAC/IQAC Course Audit Dossier for ${dosSubj} with zero manual re-typing!`
                  )
                }
                disabled={busy}
                className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                1-Click Auto-Compile NAAC / IQAC Course File Dossier
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            {dossiers.map((dos) => (
              <Card key={dos.id} className="border-emerald-200">
                <CardHeader className="border-b bg-slate-950 text-white pb-3 rounded-t-xl">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-amber-300">
                      {dos.dossierNo}
                    </span>
                    <Badge className="bg-emerald-600 text-white">
                      {dos.iqacStatus}
                    </Badge>
                  </div>
                  <CardTitle className="mt-1 text-base">
                    {dos.subjectCode} — {dos.subjectName} ({dos.courseCode} Sem{" "}
                    {dos.semester})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-4 text-xs">
                  <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3">
                    <div>
                      <span className="text-muted-foreground">Instructor:</span>{" "}
                      <strong>{dos.facultyName}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        ChronoGrid Slots:
                      </span>{" "}
                      <strong>{dos.weeklyLectures} Lectures/Wk</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Rooms Used:</span>{" "}
                      <strong className="font-mono">{dos.allottedRooms}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        Avg Attendance:
                      </span>{" "}
                      <strong className="text-emerald-700">
                        {dos.avgAttendancePct}%
                      </strong>
                    </div>
                  </div>
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2.5 text-[11px] dark:bg-indigo-950/20">
                    <div className="font-bold text-indigo-900 dark:text-indigo-200">
                      {dos.coPoAttainment}
                    </div>
                    <div className="mt-1 text-muted-foreground">
                      <strong>Slow-Learner / Recta Action:</strong>{" "}
                      {dos.remedialActionTaken}
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => window.print()}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print / Save NAAC SSR Dossier PDF
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 5: 1-CLICK FEE UTR VERIFICATION & INSTANT ADMIT UNBLOCK      */}
      {/* =================================================================== */}
      {activeTab === "FEE_UTR" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="h-fit lg:col-span-1">
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-base">
                + Log Student NEFT / UPI Fee UTR Payment
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: "submitFeeUtr",
                      rollNo: utrRoll,
                      studentName: utrName,
                      branchCode: utrBranch,
                      amountPaid: Number(utrAmount || 18500),
                      utrNumber: utrCode,
                    },
                    `Logged UTR payment for ${utrName} (${utrRoll})!`
                  );
                  if (ok) setUtrCode("");
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Student Roll No *</Label>
                    <Input
                      required
                      value={utrRoll}
                      onChange={(e) => setUtrRoll(e.target.value)}
                      className="font-mono font-bold"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Course / Branch</Label>
                    <Input
                      value={utrBranch}
                      onChange={(e) => setUtrBranch(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Student Name *</Label>
                  <Input
                    required
                    value={utrName}
                    onChange={(e) => setUtrName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Amount Paid (₹)</Label>
                    <Input
                      type="number"
                      value={utrAmount}
                      onChange={(e) => setUtrAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Bank / UPI UTR No *</Label>
                    <Input
                      required
                      placeholder="e.g. HDFCN20261110882"
                      value={utrCode}
                      onChange={(e) => setUtrCode(e.target.value.toUpperCase())}
                      className="font-mono font-bold"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                >
                  Submit UTR to Accounts Queue
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Accounts (`ACCT`) UTR Verification Queue — 1-Click Auto-Receipt &amp; No-Dues Unblock
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">UTR Number &amp; Mode</th>
                    <th className="p-3">Student &amp; Roll No</th>
                    <th className="p-3">Amount Paid</th>
                    <th className="p-3">Status &amp; Official Receipt</th>
                    <th className="p-3">1-Click Automation</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {feeUtrs.map((u) => (
                    <tr key={u.id} className="hover:bg-accent/20">
                      <td className="p-3">
                        <div className="font-mono font-bold text-indigo-600">
                          {u.utrNumber}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {u.paymentMode}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{u.studentName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {u.rollNo} ({u.branchCode})
                        </div>
                      </td>
                      <td className="p-3 font-bold text-emerald-700">
                        ₹{Number(u.amountPaid).toLocaleString()}
                      </td>
                      <td className="p-3">
                        {u.status === "VERIFIED" ? (
                          <div>
                            <Badge className="bg-emerald-600 text-white">
                              VERIFIED
                            </Badge>
                            <div className="mt-1 font-mono text-[10px] font-bold text-emerald-800">
                              {u.receiptNo}
                            </div>
                          </div>
                        ) : (
                          <Badge variant="outline" className="border-amber-400 text-amber-800">
                            PENDING VERIFICATION
                          </Badge>
                        )}
                      </td>
                      <td className="p-3">
                        {u.status !== "VERIFIED" ? (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              postAction(
                                { action: "verifyFeeUtr", id: u.id },
                                `Verified UTR ${u.utrNumber}, generated Receipt, and auto-cleared Accounts No-Dues for ${u.rollNo}!`
                              )
                            }
                            className="h-8 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            ✓ Verify UTR &amp; Auto-Clear No-Dues
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Cleared by {u.verifiedBy}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 6: LIVE LIBRARY & LAB ASSET HOLD & 1-CLICK RELEASE           */}
      {/* =================================================================== */}
      {activeTab === "ASSETS" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="h-fit lg:col-span-1">
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-base">
                + Issue Library Book / Lab Equipment Hold
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: "issueAssetHold",
                      unitCode: assetUnit,
                      rollNo: assetRoll,
                      studentName: assetStudent,
                      branchCode: assetBranch,
                      itemTitle: assetTitle,
                      fineAmount: Number(assetFine || 0),
                    },
                    `Logged ${assetUnit} hold on Roll ${assetRoll} & automatically locked their No-Dues Admit Card!`
                  );
                  if (ok) setAssetTitle("");
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Issuing Section</Label>
                    <select
                      value={assetUnit}
                      onChange={(e) => setAssetUnit(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs font-bold"
                    >
                      <option value="LIB">Central Library (LIB)</option>
                      <option value="CSE">CSE Department Labs</option>
                      <option value="ECE">ECE Department Labs</option>
                      <option value="ME">Mechanical Workshop</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Student Roll No *</Label>
                    <Input
                      required
                      value={assetRoll}
                      onChange={(e) => setAssetRoll(e.target.value)}
                      className="font-mono font-bold"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Student Name *</Label>
                  <Input
                    required
                    value={assetStudent}
                    onChange={(e) => setAssetStudent(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">
                    Book Title / Lab Equipment Details *
                  </Label>
                  <Input
                    required
                    placeholder="e.g. Digital Oscilloscope Probe / Compiler Design Book"
                    value={assetTitle}
                    onChange={(e) => setAssetTitle(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Late Fine / Recovery Amount (₹)</Label>
                  <Input
                    type="number"
                    value={assetFine}
                    onChange={(e) => setAssetFine(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-rose-600 font-bold text-white hover:bg-rose-700"
                >
                  Place Live Hold &amp; Lock No-Dues
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Live Library (`LIB`) &amp; Lab Asset Register — 1-Click Return &amp; Instant Admit Card Unblock
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Issue Code &amp; Unit</th>
                    <th className="p-3">Student &amp; Roll No</th>
                    <th className="p-3">Book / Lab Asset</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">1-Click Return &amp; Unblock</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {assetLogs.map((a) => (
                    <tr key={a.id} className="hover:bg-accent/20">
                      <td className="p-3">
                        <div className="font-mono font-bold text-indigo-600">
                          {a.issueCode}
                        </div>
                        <Badge variant="outline">{a.unitCode}</Badge>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{a.studentName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {a.rollNo} ({a.branchCode})
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{a.itemTitle}</div>
                        {a.fineAmount > 0 && (
                          <div className="text-[11px] text-rose-600 font-semibold">
                            Fine / Recovery: ₹{a.fineAmount}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        {a.status === "HOLD_ACTIVE" ? (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-bold text-rose-800">
                            HOLD ACTIVE (ADMIT LOCKED)
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                            RETURNED &amp; CLEARED
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {a.status === "HOLD_ACTIVE" ? (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              postAction(
                                { action: "releaseAssetHold", id: a.id },
                                `Marked "${a.itemTitle}" returned & auto-cleared ${a.unitCode} No-Dues for ${a.rollNo}!`
                              )
                            }
                            className="h-8 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            ✓ Mark Returned &amp; Auto-Unblock
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            No-Dues Synced
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* ENGINE 7: PREDICTIVE MULTI-SIGNAL STUDENT EWS RISK RADAR            */}
      {/* =================================================================== */}
      {activeTab === "EWS_RADAR" && (
        <Card className="overflow-x-auto">
          <CardHeader className="border-b">
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <div>
                <span>Predictive Multi-Signal Student Early-Warning System (EWS)</span>
                <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                  Synthesizes Attendance (&lt;75% / &lt;65% condonation), Active Backlogs, CGPA, Fee Arrears &amp; Library Holds into a composite 0–100 Risk Index for proactive Proctor intervention.
                </p>
              </div>
              <Badge className="bg-rose-600 text-white">
                {
                  ewsRadar.filter(
                    (s) =>
                      s.riskBand === "CRITICAL_INTERVENTION" ||
                      s.riskBand === "CONDONATION_WATCH"
                  ).length
                }{" "}
                Flagged At-Risk
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                  <th className="p-3">Student &amp; Cohort</th>
                  <th className="p-3">EWS Risk Index</th>
                  <th className="p-3">Compounding Risk Signals</th>
                  <th className="p-3">Recommended Intervention</th>
                  <th className="p-3">1-Click Proctor Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ewsRadar.map((stu) => (
                  <tr key={stu.rollNo} className="hover:bg-accent/20">
                    <td className="p-3">
                      <div className="font-bold">{stu.studentName}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {stu.rollNo} · {stu.branchCode} Sem {stu.semester} · Att{" "}
                        {stu.attendancePct}% · CGPA {Number(stu.cgpa).toFixed(2)}
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge
                        className={
                          stu.riskBand === "CRITICAL_INTERVENTION"
                            ? "bg-rose-600 text-white"
                            : stu.riskBand === "CONDONATION_WATCH"
                            ? "bg-amber-500 text-slate-950"
                            : stu.riskBand === "MODERATE_WATCH"
                            ? "bg-indigo-600 text-white"
                            : "bg-emerald-600 text-white"
                        }
                      >
                        {stu.riskScore}/100 · {stu.riskBand.replace(/_/g, " ")}
                      </Badge>
                      {stu.interventionStatus !== "OPEN" && (
                        <div className="mt-1 text-[10px] font-semibold text-emerald-600">
                          ✓ {stu.interventionStatus.replace(/_/g, " ")}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {stu.riskFactors.length === 0 ? (
                        <span className="text-emerald-600 font-semibold">
                          All indicators healthy
                        </span>
                      ) : (
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                          {stu.riskFactors.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="p-3 max-w-xs">
                      <div className="font-medium">{stu.recommendedAction}</div>
                      <div className="text-[10px] text-muted-foreground">
                        Owner: {stu.assignedToName} ({stu.ownerUnitCode})
                      </div>
                    </td>
                    <td className="p-3">
                      {stu.riskScore >= 15 && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            postAction(
                              {
                                action: "logEwsIntervention",
                                rollNo: stu.rollNo,
                                studentName: stu.studentName,
                                branchCode: stu.branchCode,
                                semester: stu.semester,
                                riskScore: stu.riskScore,
                                riskBand: stu.riskBand,
                                riskFactors: stu.riskFactors,
                                recommendedAction: stu.recommendedAction,
                                status: "COUNSELING_SCHEDULED",
                              },
                              `Logged Proctor Counseling & Remedial Plan for ${stu.studentName} (${stu.rollNo})!`
                            )
                          }
                          className="h-8 bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700"
                        >
                          Log Counseling Plan
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* =================================================================== */}
      {/* ENGINE 8: UGC FACULTY WORKLOAD NORM & CAMPUS CLASH VERIFIER         */}
      {/* =================================================================== */}
      {activeTab === "WORKLOAD_AUDIT" && workloadAudit && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">
                Campus Timetable Clash Integrity
              </div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-600">
                {workloadAudit.clashFreeIntegrityPct}%
              </div>
              <div className="text-[11px] text-muted-foreground">
                {workloadAudit.facultyClashes.length} Teacher Clashes ·{" "}
                {workloadAudit.roomClashes.length} Room Clashes across{" "}
                {workloadAudit.totalSlots} slots
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">
                UGC Workload Norms Monitored
              </div>
              <div className="mt-1 text-2xl font-extrabold text-indigo-600">
                {workloadAudit.facultyWorkloads.length} Faculty
              </div>
              <div className="text-[11px] text-muted-foreground">
                Prof/HoD &amp; Assoc: 14h/wk · Asst Prof: 16h/wk
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">
                Overload Alerts (&gt;UGC Norm)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-amber-600">
                {
                  workloadAudit.facultyWorkloads.filter(
                    (f) => f.status === "OVERLOADED"
                  ).length
                }
              </div>
              <div className="text-[11px] text-muted-foreground">
                Re-run CSP Generator in SmartSeat to rebalance
              </div>
            </Card>
          </div>

          <Card className="overflow-x-auto">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-sm">
                Faculty Direct Teaching Contact Hours vs. Statutory UGC Norms
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Faculty Member</th>
                    <th className="p-3">UGC Designation Tier</th>
                    <th className="p-3">Assigned Hours / Cap</th>
                    <th className="p-3">Utilization</th>
                    <th className="p-3">Compliance Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {workloadAudit.facultyWorkloads.map((fw) => (
                    <tr key={fw.facultyName}>
                      <td className="p-3 font-bold">{fw.facultyName}</td>
                      <td className="p-3 font-mono text-[11px]">
                        {fw.designationTier.replace(/_/g, " ")}
                      </td>
                      <td className="p-3 font-semibold">
                        {fw.assignedHours}h / {fw.ugcNormHours}h ({fw.assignedSlots}{" "}
                        slots)
                      </td>
                      <td className="p-3 w-48">
                        <div className="h-2 w-full rounded-full bg-muted">
                          <div
                            className={`h-2 rounded-full ${
                              fw.status === "OVERLOADED"
                                ? "bg-rose-600"
                                : fw.status === "OPTIMAL" || fw.status === "NEAR_CAP"
                                ? "bg-emerald-600"
                                : "bg-indigo-500"
                            }`}
                            style={{
                              width: `${Math.min(100, fw.utilizationPct)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge
                          className={
                            fw.status === "OVERLOADED"
                              ? "bg-rose-600 text-white"
                              : fw.status === "OPTIMAL" || fw.status === "NEAR_CAP"
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-600 text-white"
                          }
                        >
                          {fw.status} ({fw.utilizationPct}%)
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
