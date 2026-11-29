"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Award,
  Barcode,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  TrendingUp,
  UserCheck,
  Building2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface ScriptEvaluation {
  id: string;
  barcodeNo: string;
  challanNo: string;
  rollNo: string;
  studentName: string;
  courseCode: string;
  semester: number;
  subjectCode: string;
  subjectName: string;
  credits: number;
  internalMarks: number;
  externalMarks: number;
  totalMarks: number;
  letterGrade: string;
  gradePoints: number;
  co1Pct: number;
  co2Pct: number;
  co3Pct: number;
  poAttainmentLevel: number;
  evaluatorName: string;
  status: string;
}

interface ObeSummaryItem {
  subjectCode: string;
  subjectName: string;
  courseCode: string;
  semester: number;
  scriptsEvaluated: number;
  avgTotalMarks: number;
  co1Avg: number;
  co2Avg: number;
  co3Avg: number;
  poLevelAvg: number;
  passRatePct?: number;
  stdDevMarks?: number;
  borderlineFailCount?: number;
  moderationAlert?: string;
  moderationRecommendation?: string;
  nbaThresholdPct?: number;
}

interface SemesterTranscript {
  id: string;
  transcriptNo: string;
  rollNo: string;
  studentName: string;
  courseCode: string;
  semester: number;
  sgpa: number;
  cgpa: number;
  creditsEarned: number;
  activeBacklogs: number;
  abcAccountId: string;
  resultStatus: string;
  publishedStatus: string;
}

interface PlacementDrive {
  id: string;
  driveCode: string;
  companyName: string;
  roleTitle: string;
  packageLpa: number;
  driveDate: string;
  venueRoom: string;
  minCgpa: number;
  maxBacklogs: number;
  minAttendancePct: number;
  requireNoDuesClear: boolean;
  eligibleCourses: string;
  shortlistedCount: number;
  offeredCount: number;
  status: string;
}

interface ShortlistCandidate {
  id: string;
  driveCode: string;
  companyName: string;
  roleTitle: string;
  packageLpa: number;
  rollNo: string;
  studentName: string;
  courseCode: string;
  semester: number;
  cgpa: number;
  backlogs: number;
  attendancePct: number;
  noDuesClear: boolean;
  roundStatus: string;
  offerRefNo: string | null;
}

export function EvaluationPlacementHub() {
  const [activeTab, setActiveTab] = useState<
    "BARCODE_EVAL" | "OBE_MATRIX" | "TRANSCRIPTS" | "PLACEMENT_TNP"
  >("BARCODE_EVAL");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [evaluations, setEvaluations] = useState<ScriptEvaluation[]>([]);
  const [obeSummary, setObeSummary] = useState<ObeSummaryItem[]>([]);
  const [transcripts, setTranscripts] = useState<SemesterTranscript[]>([]);
  const [placementDrives, setPlacementDrives] = useState<PlacementDrive[]>([]);
  const [shortlists, setShortlists] = useState<ShortlistCandidate[]>([]);
  const [courses, setCourses] = useState<{ code: string; name: string }[]>([]);
  const [rooms, setRooms] = useState<{ roomNo: string; building: string }[]>([]);

  // Tab 1: Anonymous Barcode Grading Controls
  const [blindMode, setBlindMode] = useState(true);
  const [syncChallanNo, setSyncChallanNo] = useState("CHALLAN-COE-2026-101");
  const [syncCourse, setSyncCourse] = useState("CSE");
  const [syncSubjCode, setSyncSubjCode] = useState("CS102");
  const [syncSubjName, setSyncSubjName] = useState("Data Structures & Algorithms");
  const [editedMarks, setEditedMarks] = useState<
    Record<string, { internal: number; external: number }>
  >({});

  // Tab 3: Printable Transcript Modal
  const [selectedTranscript, setSelectedTranscript] =
    useState<SemesterTranscript | null>(null);

  // Tab 4: Placement Drive Creation Form
  const [companyName, setCompanyName] = useState("Amazon Development Centre");
  const [roleTitle, setRoleTitle] = useState("Software Development Engineer - I");
  const [packageLpa, setPackageLpa] = useState("18.5");
  const [driveDate, setDriveDate] = useState("2026-12-10");
  const [venueRoom, setVenueRoom] = useState("CS-101");
  const [minCgpa, setMinCgpa] = useState("7.5");
  const [maxBacklogs, setMaxBacklogs] = useState("0");
  const [minAttendancePct, setMinAttendancePct] = useState("75");
  const [requireNoDues] = useState(true);
  const [eligibleCourses, setEligibleCourses] = useState("CSE,AIML,ECE,IT");
  const [selectedDriveFilter, setSelectedDriveFilter] = useState<string>("ALL");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 5000);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement");
      if (res.ok) {
        const data = await res.json();
        setEvaluations(data.evaluations || []);
        setObeSummary(data.obeSummary || []);
        setTranscripts(data.transcripts || []);
        setPlacementDrives(data.placementDrives || []);
        setShortlists(data.shortlists || []);
        setCourses(data.courses || []);
        setRooms(data.rooms || []);

        const initEdits: Record<string, { internal: number; external: number }> = {};
        for (const ev of data.evaluations || []) {
          initEdits[ev.barcodeNo] = {
            internal: Number(ev.internalMarks),
            external: Number(ev.externalMarks),
          };
        }
        setEditedMarks(initEdits);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleSyncBarcodes = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SYNC_BARCODES_FROM_CHALLAN",
          challanNo: syncChallanNo,
          courseCode: syncCourse,
          subjectCode: syncSubjCode,
          subjectName: syncSubjName,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Synced barcode scripts from bundle challan.");
        await fetchAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRunOrdinanceModeration = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RUN_ORDINANCE_MODERATION",
          maxGraceBudget: 5,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(data.message || "Completed Ordinance §12.4 Moderation Pass.");
        await fetchAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMarks = async (barcodeNo: string) => {
    const marks = editedMarks[barcodeNo];
    if (!marks) return;
    setBusy(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_SCRIPT_MARKS",
          barcodeNo,
          internalMarks: marks.internal,
          externalMarks: marks.external,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Saved marks & recalculated SGPA/CGPA.");
        await fetchAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDriveAndShortlist = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_PLACEMENT_DRIVE_AND_SHORTLIST",
          companyName,
          roleTitle,
          packageLpa: Number(packageLpa),
          driveDate,
          venueRoom,
          minCgpa: Number(minCgpa),
          maxBacklogs: Number(maxBacklogs),
          minAttendancePct: Number(minAttendancePct),
          requireNoDuesClear: requireNoDues,
          eligibleCourses,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Created drive & auto-shortlisted students.");
        await fetchAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReRunShortlist = async (driveCode: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RUN_AUTO_SHORTLIST",
          driveCode,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Refreshed shortlist.");
        await fetchAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceRound = async (id: string, roundStatus: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/evaluation-placement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_PLACEMENT_ROUND",
          id,
          roundStatus,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Updated candidate status.");
        await fetchAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const filteredShortlists =
    selectedDriveFilter === "ALL"
      ? shortlists
      : shortlists.filter((s) => s.driveCode === selectedDriveFilter);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-xl border bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-emerald-500 text-white hover:bg-emerald-600">
                POST-EXAM TO PLACEMENT LOOP
              </Badge>
              <Badge
                variant="outline"
                className="border-indigo-300 text-indigo-200"
              >
                NBA / NAAC OBE + ABC CREDITS + T&amp;P CELL
              </Badge>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Exam Evaluation, OBE Transcripts &amp; T&amp;P Placement Engine
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-300">
              Closes the complete university loop: Sealed Exam Hall Bundle Challans
              feed anonymous barcode script grading, auto-calculate SGPA/CGPA &amp;
              NBA CO-PO attainment, generate Academic Bank of Credits (ABC) grade
              cards, and power 1-click Placement (T&amp;P) eligibility shortlisting.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard/automation">
              <Button
                variant="outline"
                size="sm"
                className="border-slate-600 bg-slate-800/70 text-white hover:bg-slate-700"
              >
                <Sparkles className="mr-1.5 h-4 w-4 text-amber-400" />
                6 Staff Automations
              </Button>
            </Link>
            <Link href="/dashboard/smartseat">
              <Button
                variant="outline"
                size="sm"
                className="border-slate-600 bg-slate-800/70 text-white hover:bg-slate-700"
              >
                <Building2 className="mr-1.5 h-4 w-4 text-sky-400" />
                SmartSeat &amp; Timetable
              </Button>
            </Link>
            <Button
              size="sm"
              onClick={fetchAll}
              disabled={loading || busy}
              className="bg-emerald-600 text-white hover:bg-emerald-500"
            >
              <RefreshCw
                className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Sync Live Records
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <div className="text-xs text-slate-300">
              Barcode Scripts Evaluated
            </div>
            <div className="mt-1 text-2xl font-bold text-white">
              {evaluations.length}
            </div>
            <div className="text-[11px] text-emerald-300">
              100% Blind Barcode Linked to Challans
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <div className="text-xs text-slate-300">
              OBE CO-PO Avg Attainment
            </div>
            <div className="mt-1 text-2xl font-bold text-white">
              {obeSummary[0]?.poLevelAvg || 2.8} / 3.0
            </div>
            <div className="text-[11px] text-indigo-300">
              NBA &amp; NAAC Criterion 2.6 Ready
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <div className="text-xs text-slate-300">
              Published ABC Grade Cards
            </div>
            <div className="mt-1 text-2xl font-bold text-white">
              {transcripts.length}
            </div>
            <div className="text-[11px] text-amber-300">
              Auto-Synced with National ABC ID
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <div className="text-xs text-slate-300">
              T&amp;P Drives &amp; Shortlisted
            </div>
            <div className="mt-1 text-2xl font-bold text-white">
              {placementDrives.length} Drives · {shortlists.length} Shortlisted
            </div>
            <div className="text-[11px] text-sky-300">
              {shortlists.filter((s) => s.roundStatus === "OFFERED").length} Offers
              Issued
            </div>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 4 Module Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          variant={activeTab === "BARCODE_EVAL" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("BARCODE_EVAL")}
        >
          <Barcode className="mr-1.5 h-4 w-4" />
          1. Barcode Script Evaluation &amp; Marks
        </Button>
        <Button
          variant={activeTab === "OBE_MATRIX" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("OBE_MATRIX")}
        >
          <TrendingUp className="mr-1.5 h-4 w-4" />
          2. OBE CO-PO Attainment Matrix
        </Button>
        <Button
          variant={activeTab === "TRANSCRIPTS" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("TRANSCRIPTS")}
        >
          <GraduationCap className="mr-1.5 h-4 w-4" />
          3. Semester Grade Cards &amp; ABC Credits
        </Button>
        <Button
          variant={activeTab === "PLACEMENT_TNP" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("PLACEMENT_TNP")}
        >
          <Briefcase className="mr-1.5 h-4 w-4" />
          4. T&amp;P Placement Auto-Shortlist Hub
        </Button>
      </div>

      {/* TAB 1: ANONYMOUS BARCODE SCRIPT EVALUATION */}
      {activeTab === "BARCODE_EVAL" && (
        <div className="space-y-6">
          <Card className="border-indigo-300 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
                  ⚖️ CoE Moderation Board &amp; Examination Ordinance §12.4 Grace-Marks Optimizer
                </div>
                <p className="text-xs text-muted-foreground">
                  Scans all evaluated scripts for borderline fails (35–39 → 40 Pass) and 1–2 mark division boundaries (58/59→60, 78/79→80) within a 5-mark semester grace budget, updating cumulative credit-weighted CGPA automatically.
                </p>
              </div>
              <Button
                onClick={handleRunOrdinanceModeration}
                disabled={busy}
                className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                Run Ordinance §12.4 Grace &amp; Moderation Pass
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-semibold">
                  Pull Sealed Exam Bundle Challan &amp; Generate Anonymous Barcodes
                </CardTitle>
                <Button
                  variant={blindMode ? "default" : "outline"}
                  size="sm"
                  onClick={() => setBlindMode(!blindMode)}
                >
                  {blindMode ? (
                    <>
                      <EyeOff className="mr-1.5 h-4 w-4" />
                      Blind Evaluator Mode: ON (Student Identity Hidden)
                    </>
                  ) : (
                    <>
                      <Eye className="mr-1.5 h-4 w-4" />
                      COE De-Anonymized View: ON (Roll No Visible)
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <div>
                  <Label className="text-xs">Sealed Bundle Challan</Label>
                  <Input
                    value={syncChallanNo}
                    onChange={(e) => setSyncChallanNo(e.target.value)}
                    placeholder="CHALLAN-COE-2026-101"
                  />
                </div>
                <div>
                  <Label className="text-xs">Course / Branch</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    value={syncCourse}
                    onChange={(e) => setSyncCourse(e.target.value)}
                  >
                    {courses.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Subject Code</Label>
                  <Input
                    value={syncSubjCode}
                    onChange={(e) => setSyncSubjCode(e.target.value)}
                    placeholder="CS102"
                  />
                </div>
                <div>
                  <Label className="text-xs">Subject Title</Label>
                  <Input
                    value={syncSubjName}
                    onChange={(e) => setSyncSubjName(e.target.value)}
                    placeholder="Data Structures & Algorithms"
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={handleSyncBarcodes}
                    disabled={busy}
                    className="w-full"
                  >
                    <Barcode className="mr-1.5 h-4 w-4" />
                    1-Click Generate Barcodes
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">
                Digital Answer-Script Evaluation Ledger (Edit Marks &amp; Auto-Compute
                SGPA/CGPA)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                      <th className="p-2.5">Anonymous Barcode</th>
                      <th className="p-2.5">Bundle Challan</th>
                      <th className="p-2.5">Candidate Identity</th>
                      <th className="p-2.5">Subject</th>
                      <th className="p-2.5">Internal (/30)</th>
                      <th className="p-2.5">External (/70)</th>
                      <th className="p-2.5">Total &amp; Grade</th>
                      <th className="p-2.5">CO1 / CO2 / CO3</th>
                      <th className="p-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {evaluations.map((ev) => {
                      const edit = editedMarks[ev.barcodeNo] || {
                        internal: ev.internalMarks,
                        external: ev.externalMarks,
                      };
                      const liveTotal =
                        Number(edit.internal || 0) + Number(edit.external || 0);
                      return (
                        <tr key={ev.id} className="hover:bg-muted/30">
                          <td className="p-2.5 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            {ev.barcodeNo}
                          </td>
                          <td className="p-2.5 font-mono text-xs text-muted-foreground">
                            {ev.challanNo}
                          </td>
                          <td className="p-2.5">
                            {blindMode ? (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              >
                                <EyeOff className="mr-1 h-3 w-3" />
                                Masked by COE Barcode
                              </Badge>
                            ) : (
                              <div>
                                <div className="font-semibold">
                                  {ev.studentName}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {ev.rollNo} · {ev.courseCode} Sem {ev.semester}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="p-2.5">
                            <div className="font-medium">{ev.subjectCode}</div>
                            <div className="text-xs text-muted-foreground">
                              {ev.subjectName}
                            </div>
                          </td>
                          <td className="p-2.5">
                            <Input
                              type="number"
                              min={0}
                              max={30}
                              className="h-8 w-20 font-mono text-xs"
                              value={edit.internal}
                              onChange={(e) =>
                                setEditedMarks((prev) => ({
                                  ...prev,
                                  [ev.barcodeNo]: {
                                    ...edit,
                                    internal: Number(e.target.value),
                                  },
                                }))
                              }
                            />
                          </td>
                          <td className="p-2.5">
                            <Input
                              type="number"
                              min={0}
                              max={70}
                              className="h-8 w-20 font-mono text-xs"
                              value={edit.external}
                              onChange={(e) =>
                                setEditedMarks((prev) => ({
                                  ...prev,
                                  [ev.barcodeNo]: {
                                    ...edit,
                                    external: Number(e.target.value),
                                  },
                                }))
                              }
                            />
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold">{liveTotal}/100</span>
                              <Badge className="bg-emerald-600 text-white">
                                {ev.letterGrade} ({ev.gradePoints} GP)
                              </Badge>
                            </div>
                          </td>
                          <td className="p-2.5 text-xs">
                            <span className="font-medium text-indigo-600 dark:text-indigo-400">
                              {ev.co1Pct}% / {ev.co2Pct}% / {ev.co3Pct}%
                            </span>
                            <div className="text-[11px] text-muted-foreground">
                              PO Level: {ev.poAttainmentLevel} / 3.0
                            </div>
                          </td>
                          <td className="p-2.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => handleSaveMarks(ev.barcodeNo)}
                            >
                              <Save className="mr-1 h-3.5 w-3.5" />
                              Save &amp; Sync SGPA
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: OBE CO-PO ATTAINMENT MATRIX */}
      {activeTab === "OBE_MATRIX" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              NBA / NAAC Criterion 2.6 Outcome-Based Education (OBE) CO-PO
              Attainment Matrix
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {obeSummary.map((item) => (
                <div
                  key={item.subjectCode}
                  className="rounded-xl border p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge variant="outline" className="mb-1">
                        {item.courseCode} · Semester {item.semester}
                      </Badge>
                      <h3 className="font-bold">
                        {item.subjectCode} — {item.subjectName}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {item.scriptsEvaluated} Evaluated Scripts · Mean:{" "}
                        {item.avgTotalMarks}/100
                        {typeof item.stdDevMarks === "number"
                          ? ` (σ ${item.stdDevMarks})`
                          : ""}{" "}
                        · Pass Rate: {item.passRatePct ?? 100}% · NBA ≥60% Cohort:{" "}
                        {item.nbaThresholdPct ?? 100}%
                      </p>
                      {item.moderationRecommendation && (
                        <p className="mt-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                          Moderation Board: {item.moderationRecommendation}
                        </p>
                      )}
                    </div>
                    <Badge className="bg-indigo-600 text-white">
                      PO Attainment: {item.poLevelAvg} / 3.0
                    </Badge>
                  </div>

                  <div className="mt-4 space-y-2.5 text-xs">
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span>
                          CO1 (Core Conceptual &amp; Algorithmic Understanding)
                        </span>
                        <span className="font-bold">{item.co1Avg}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-emerald-600"
                          style={{ width: `${Math.min(100, item.co1Avg)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span>
                          CO2 (System Design &amp; Problem-Solving Application)
                        </span>
                        <span className="font-bold">{item.co2Avg}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-indigo-600"
                          style={{ width: `${Math.min(100, item.co2Avg)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span>
                          CO3 (Practical Implementation &amp; Case Analysis)
                        </span>
                        <span className="font-bold">{item.co3Avg}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-amber-500"
                          style={{ width: `${Math.min(100, item.co3Avg)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 3: SEMESTER GRADE CARDS & ABC CREDITS */}
      {activeTab === "TRANSCRIPTS" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Published Semester Grade Cards &amp; National Academic Bank of
                Credits (ABC) Ledger
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                      <th className="p-2.5">Transcript No</th>
                      <th className="p-2.5">Student &amp; Roll No</th>
                      <th className="p-2.5">Program &amp; Sem</th>
                      <th className="p-2.5">National ABC ID</th>
                      <th className="p-2.5">SGPA</th>
                      <th className="p-2.5">CGPA</th>
                      <th className="p-2.5">Credits &amp; Backlogs</th>
                      <th className="p-2.5">Division / Status</th>
                      <th className="p-2.5">Grade Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {transcripts.map((tr) => (
                      <tr key={tr.id} className="hover:bg-muted/30">
                        <td className="p-2.5 font-mono text-xs font-semibold">
                          {tr.transcriptNo}
                        </td>
                        <td className="p-2.5">
                          <div className="font-semibold">{tr.studentName}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {tr.rollNo}
                          </div>
                        </td>
                        <td className="p-2.5">
                          <Badge variant="outline">
                            {tr.courseCode} · Sem {tr.semester}
                          </Badge>
                        </td>
                        <td className="p-2.5 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                          {tr.abcAccountId}
                        </td>
                        <td className="p-2.5 text-base font-bold text-emerald-600">
                          {tr.sgpa.toFixed(2)}
                        </td>
                        <td className="p-2.5 text-base font-bold">
                          {tr.cgpa.toFixed(2)}
                        </td>
                        <td className="p-2.5 text-xs">
                          <div>{tr.creditsEarned} Credits Earned</div>
                          <div className="text-muted-foreground">
                            {tr.activeBacklogs} Active Backlogs
                          </div>
                        </td>
                        <td className="p-2.5">
                          <Badge className="bg-emerald-600 text-white">
                            {tr.resultStatus.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="p-2.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedTranscript(tr)}
                          >
                            <Printer className="mr-1.5 h-3.5 w-3.5" />
                            View / Print Grade Card
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {selectedTranscript && (
            <Card className="border-2 border-indigo-600/40 bg-background shadow-xl">
              <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30">
                <div>
                  <Badge className="bg-indigo-600 text-white">
                    OFFICIAL CBCS GRADE CARD &amp; ABC CREDIT STATEMENT
                  </Badge>
                  <CardTitle className="mt-1 text-lg">
                    {selectedTranscript.studentName} ({selectedTranscript.rollNo})
                  </CardTitle>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.print()}
                  >
                    <Printer className="mr-1.5 h-4 w-4" />
                    Print Official PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedTranscript(null)}
                  >
                    Close
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-muted-foreground">Transcript No:</span>
                    <div className="font-mono font-bold">
                      {selectedTranscript.transcriptNo}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      National ABC Account ID:
                    </span>
                    <div className="font-mono font-bold text-indigo-600">
                      {selectedTranscript.abcAccountId}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      Semester SGPA / Cumulative CGPA:
                    </span>
                    <div className="font-bold text-emerald-600">
                      SGPA {selectedTranscript.sgpa.toFixed(2)} · CGPA{" "}
                      {selectedTranscript.cgpa.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Result Division:</span>
                    <div className="font-bold">
                      {selectedTranscript.resultStatus.replace(/_/g, " ")}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border text-left text-xs">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th className="p-2">Subject Code</th>
                        <th className="p-2">Subject Title</th>
                        <th className="p-2">Credits</th>
                        <th className="p-2">Internal (/30)</th>
                        <th className="p-2">External (/70)</th>
                        <th className="p-2">Total (/100)</th>
                        <th className="p-2">Letter Grade</th>
                        <th className="p-2">Grade Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {evaluations
                        .filter(
                          (e) =>
                            e.rollNo.toUpperCase() ===
                            selectedTranscript.rollNo.toUpperCase()
                        )
                        .map((ev) => (
                          <tr key={ev.id}>
                            <td className="p-2 font-mono font-semibold">
                              {ev.subjectCode}
                            </td>
                            <td className="p-2">{ev.subjectName}</td>
                            <td className="p-2">{ev.credits}</td>
                            <td className="p-2">{ev.internalMarks}</td>
                            <td className="p-2">{ev.externalMarks}</td>
                            <td className="p-2 font-bold">{ev.totalMarks}</td>
                            <td className="p-2 font-bold text-emerald-600">
                              {ev.letterGrade}
                            </td>
                            <td className="p-2 font-bold">{ev.gradePoints}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: TRAINING & PLACEMENT (T&P) AUTO-SHORTLIST ENGINE */}
      {activeTab === "PLACEMENT_TNP" && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">
                Launch Campus Placement Drive &amp; 1-Click Auto-Shortlist Eligible
                Students
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <Label className="text-xs">Recruiting Company</Label>
                  <Input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Job Role Title</Label>
                  <Input
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">CTC Package (LPA)</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={packageLpa}
                    onChange={(e) => setPackageLpa(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Drive Date &amp; Venue Room</Label>
                  <div className="flex gap-2">
                    <Input
                      type="date"
                      value={driveDate}
                      onChange={(e) => setDriveDate(e.target.value)}
                    />
                    <select
                      className="flex h-9 w-28 rounded-md border border-input bg-background px-2 text-xs"
                      value={venueRoom}
                      onChange={(e) => setVenueRoom(e.target.value)}
                    >
                      {rooms.map((r) => (
                        <option key={r.roomNo} value={r.roomNo}>
                          {r.roomNo}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <div>
                  <Label className="text-xs">Minimum CGPA Cutoff</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={minCgpa}
                    onChange={(e) => setMinCgpa(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Max Active Backlogs Allowed</Label>
                  <Input
                    type="number"
                    value={maxBacklogs}
                    onChange={(e) => setMaxBacklogs(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Minimum Attendance %</Label>
                  <Input
                    type="number"
                    value={minAttendancePct}
                    onChange={(e) => setMinAttendancePct(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">
                    Eligible Branches (Comma-separated)
                  </Label>
                  <Input
                    value={eligibleCourses}
                    onChange={(e) => setEligibleCourses(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={handleCreateDriveAndShortlist}
                    disabled={busy}
                    className="w-full bg-indigo-600 text-white hover:bg-indigo-500"
                  >
                    <UserCheck className="mr-1.5 h-4 w-4" />
                    1-Click Create &amp; Auto-Shortlist
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Active Placement Drives List */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {placementDrives.map((d) => (
              <Card key={d.id} className="border-l-4 border-l-indigo-600">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {d.driveCode}
                      </Badge>
                      <h3 className="mt-1 text-base font-bold">
                        {d.companyName} — {d.roleTitle}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Package: <strong>{d.packageLpa} LPA</strong> · Date:{" "}
                        {d.driveDate} · Venue: Room {d.venueRoom}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Criteria: CGPA &ge; {d.minCgpa} · Backlogs &le;{" "}
                        {d.maxBacklogs} · Attendance &ge; {d.minAttendancePct}% ·
                        Branches: {d.eligibleCourses}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge className="bg-emerald-600 text-white">
                        {d.shortlistedCount} Shortlisted · {d.offeredCount} Offered
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleReRunShortlist(d.driveCode)}
                        disabled={busy}
                      >
                        <RefreshCw className="mr-1 h-3 w-3" />
                        Re-Scan DB Roster
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Shortlisted Candidates Table */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-semibold">
                  Auto-Shortlisted Candidates &amp; 1-Click Offer Letter Dispatch
                </CardTitle>
                <select
                  className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                  value={selectedDriveFilter}
                  onChange={(e) => setSelectedDriveFilter(e.target.value)}
                >
                  <option value="ALL">All Drives ({shortlists.length})</option>
                  {placementDrives.map((d) => (
                    <option key={d.driveCode} value={d.driveCode}>
                      {d.companyName} ({d.driveCode})
                    </option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                      <th className="p-2.5">Company &amp; CTC</th>
                      <th className="p-2.5">Student &amp; Roll No</th>
                      <th className="p-2.5">Branch &amp; Sem</th>
                      <th className="p-2.5">Verified CGPA &amp; Att%</th>
                      <th className="p-2.5">No-Dues Status</th>
                      <th className="p-2.5">Selection Stage</th>
                      <th className="p-2.5">1-Click T&amp;P Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredShortlists.map((s) => (
                      <tr key={s.id} className="hover:bg-muted/30">
                        <td className="p-2.5">
                          <div className="font-semibold">{s.companyName}</div>
                          <div className="text-xs text-muted-foreground">
                            {s.roleTitle} · {s.packageLpa} LPA
                          </div>
                        </td>
                        <td className="p-2.5">
                          <div className="font-semibold">{s.studentName}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {s.rollNo}
                          </div>
                        </td>
                        <td className="p-2.5">
                          <Badge variant="outline">
                            {s.courseCode} · Sem {s.semester}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-xs">
                          <div className="font-bold text-emerald-600">
                            CGPA: {Number(s.cgpa).toFixed(2)}
                          </div>
                          <div className="text-muted-foreground">
                            Attendance: {Number(s.attendancePct).toFixed(1)}% ·{" "}
                            {s.backlogs} Backlogs
                          </div>
                        </td>
                        <td className="p-2.5">
                          {s.noDuesClear ? (
                            <Badge className="bg-emerald-600 text-white">
                              ALL CLEAR
                            </Badge>
                          ) : (
                            <Badge variant="destructive">HOLD ACTIVE</Badge>
                          )}
                        </td>
                        <td className="p-2.5">
                          <Badge
                            className={
                              s.roundStatus === "OFFERED"
                                ? "bg-emerald-600 text-white"
                                : s.roundStatus === "TECHNICAL_INTERVIEW"
                                ? "bg-indigo-600 text-white"
                                : "bg-amber-600 text-white"
                            }
                          >
                            {s.roundStatus}
                          </Badge>
                          {s.offerRefNo && (
                            <div className="mt-1 font-mono text-[11px] text-emerald-600">
                              {s.offerRefNo}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {s.roundStatus !== "TECHNICAL_INTERVIEW" &&
                              s.roundStatus !== "OFFERED" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busy}
                                  onClick={() =>
                                    handleAdvanceRound(
                                      s.id,
                                      "TECHNICAL_INTERVIEW"
                                    )
                                  }
                                >
                                  Move to Interview
                                </Button>
                              )}
                            {s.roundStatus !== "OFFERED" && (
                              <Button
                                size="sm"
                                className="bg-emerald-600 text-white hover:bg-emerald-500"
                                disabled={busy}
                                onClick={() =>
                                  handleAdvanceRound(s.id, "OFFERED")
                                }
                              >
                                <Award className="mr-1 h-3.5 w-3.5" />
                                Issue Offer Letter
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
