"use client";

import * as React from "react";
import {
  Calculator,
  Copy,
  Database,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { Layers } from "lucide-react";
import { NoticePdfMaker } from "@/components/NoticePdfMaker";
import { AirtableStudentStudio } from "@/components/AirtableStudentStudio";
import { RailwayRoomBookingStudio } from "@/components/RailwayRoomBookingStudio";
import {
  groupSittingByRoom,
  groupScheduleByDateAndSem,
  type SittingRow,
  type ExamScheduleRow,
} from "@/lib/form-pdf";

const SIGNATURE_SRC = "/notice/signature.png";

// Real C.V. Raman Global University preset 1: Sitting Arrangement (1st Sitting)
const SAMPLE_SITTING_1ST: SittingRow[] = [
  {
    roomNo: "BS-002",
    program: "CSE_DS",
    subject: "Biology & Environmental Science",
    code: "CY202",
    fromRoll: "2501020557",
    toRoll: "2501020584",
    count: 24,
  },
  {
    roomNo: "BS-002",
    program: "MA_ENG",
    subject: "Introduction To World Drama",
    code: "HS501",
    fromRoll: "2505060009",
    toRoll: "2505060025",
    count: 10,
  },
  {
    roomNo: "BS003",
    program: "BSC_AG",
    subject: "Crop Production Technology-I (Kharif Crops)",
    code: "AGRO301",
    fromRoll: "2502020001",
    toRoll: "2502020034",
    count: 30,
  },
  {
    roomNo: "BS003",
    program: "CSE",
    subject: "Green Chemistry",
    code: "CY201",
    fromRoll: "2501020002",
    toRoll: "2501020035",
    count: 30,
  },
  {
    roomNo: "BS004",
    program: "BSC_AG",
    subject: "Crop Production Technology-I (Kharif Crops)",
    code: "AGRO301",
    fromRoll: "2502020036",
    toRoll: "2502020068",
    count: 30,
  },
  {
    roomNo: "BS004",
    program: "CSE",
    subject: "Green Chemistry",
    code: "CY201",
    fromRoll: "2501020036",
    toRoll: "2501020074",
    count: 30,
  },
  {
    roomNo: "CS201",
    program: "CH",
    subject: "Biology & Environmental Science",
    code: "CY202",
    fromRoll: "2501020656",
    toRoll: "2501020710",
    count: 7,
  },
  {
    roomNo: "CS201",
    program: "CH",
    subject: "Biology & Environmental Science",
    code: "CY202",
    fromRoll: "2601030086",
    toRoll: "2601030086",
    count: 1,
  },
  {
    roomNo: "CS201",
    program: "CSIT",
    subject: "Biology & Environmental Science",
    code: "CY202",
    fromRoll: "2501020591",
    toRoll: "2501020601",
    count: 10,
  },
  {
    roomNo: "CS201",
    program: "ECE",
    subject: "Green Chemistry",
    code: "CY201",
    fromRoll: "2501020752",
    toRoll: "2501020779",
    count: 27,
  },
  {
    roomNo: "ME204",
    program: "BSC_FSC",
    subject: "Forensic Chemistry-I",
    code: "UGFSS3-P2",
    fromRoll: "2507020071",
    toRoll: "2507020071",
    count: 1,
  },
  {
    roomNo: "ME204",
    program: "CSE_ICB",
    subject: "Data Communication & Computer Network",
    code: "CS221",
    fromRoll: "2501020381",
    toRoll: "2501020383",
    count: 2,
  },
  {
    roomNo: "ME204",
    program: "CSE_ICB",
    subject: "Data Communication & Computer Network",
    code: "CS221",
    fromRoll: "2601030048",
    toRoll: "2601030149",
    count: 11,
  },
  {
    roomNo: "ME204",
    program: "MSC_BIO",
    subject: "Stem Cell Biology",
    code: "BT513",
    fromRoll: "2503060020",
    toRoll: "2503060073",
    count: 11,
  },
  {
    roomNo: "ME204",
    program: "MSC_CHEM",
    subject: "AIML",
    code: "CY513",
    fromRoll: "2503060008",
    toRoll: "2503060072",
    count: 2,
  },
  {
    roomNo: "ME204",
    program: "MSC_MATH",
    subject: "Design & Analysis of Algorithm",
    code: "MA521",
    fromRoll: "2503060063",
    toRoll: "2503060063",
    count: 1,
  },
  {
    roomNo: "ME204",
    program: "RAI",
    subject: "Analog Digital Electronics",
    code: "RA221",
    fromRoll: "2501020795",
    toRoll: "2501020799",
    count: 3,
  },
  {
    roomNo: "ME204",
    program: "RAI",
    subject: "Analog Digital Electronics",
    code: "RA221",
    fromRoll: "2601030070",
    toRoll: "2601030070",
    count: 1,
  },
  {
    roomNo: "ME205",
    program: "BSC_FSC",
    subject: "Forensic Chemistry-I",
    code: "UGFSS3-P2",
    fromRoll: "2507020074",
    toRoll: "2507020080",
    count: 6,
  },
];

// Real C.V. Raman Global University preset 2: Exam Schedule (FM - EX - 02)
const SAMPLE_SCHEDULE_FM_EX_02: ExamScheduleRow[] = [
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "ECE,EE,RAI",
    subjectWithCode: "Mathematics III (A)-MA201",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "CH,Civil, ME (Reg. & 2023 Back)",
    subjectWithCode: "Mathematics III (B)-MA202",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "CSE & its Allied Branches (Reg. & 2023 Back)",
    subjectWithCode: "Discrete Mathematics And Graph Theory - MA203",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "MR",
    subjectWithCode: "Shipboard Safety Practices-MR234",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "B.Sc AG",
    subjectWithCode: "Principles of Practices of Natural Farming-AGRO305",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "BHMCT",
    subjectWithCode: "Restaurant & Banquet Service-HM203",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "BCA(Reg. & 2024 Back)",
    subjectWithCode: "Data structure using C - CS200",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "BBA (Reg. & 2024 Back)",
    subjectWithCode: "Financial Management - II-BM206",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "MBA",
    subjectWithCode: "Project Management-BM414",
  },
  {
    examDate: "26.10.2026",
    semester: "3rd",
    branch: "MCA",
    subjectWithCode: "Internet & Web Technology-CS530",
  },
  {
    examDate: "26.10.2026",
    semester: "5th",
    branch: "B.Sc.AG",
    subjectWithCode: "Ornamental Crops,MAPs and Landscaping-HORT503",
  },
  {
    examDate: "27.10.2026",
    semester: "3rd",
    branch:
      "Civil, CH, CSE, CSE-AIDS, CSE-AIML, CSE-ICB, CSE-DS, CSIT, CSE-Soft, ME, MR (Reg. & 2023 Back)",
    subjectWithCode: "Biology & Environmental Science-CY202",
  },
  {
    examDate: "27.10.2026",
    semester: "3rd",
    branch:
      "CSE, CSE-AIDS, CSE-AIML, CSE-ICB, CSE-DS, CSIT, ECE,EE,EEE, RAI, Civil (Reg. & 2023 Back)",
    subjectWithCode: "Green Chemistry-CY201",
  },
  {
    examDate: "27.10.2026",
    semester: "3rd",
    branch: "B.Sc AG",
    subjectWithCode: "Crop Production Technology-I (Kharif Crops)-AGRO301",
  },
  {
    examDate: "27.10.2026",
    semester: "5th",
    branch: "B.Sc.AG",
    subjectWithCode:
      "Diseases of Field & Horticultural Crops and their Management-PATH507",
  },
];

function safeFilename(s: string, ext: string): string {
  const base = (s || "campus_form")
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "");
  return `${base.slice(0, 60) || "campus_form"}.${ext}`;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function DepartmentFormGenerator() {
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [activeMainTab, setActiveMainTab] = React.useState("railway");

  // ---------------------------------------------------------------------------
  // Tab 1 State: Examination Sitting Arrangement Sheet
  // ---------------------------------------------------------------------------
  const [sitInst, setSitInst] = React.useState(
    "C.V. RAMAN GLOBAL UNIVERSITY, BHUBANESWAR"
  );
  const [sitTitle1, setSitTitle1] = React.useState(
    "Sitting Arrangement for End Sem. Regular of 3rd, 5th, 7th Sem."
  );
  const [sitTitle2, setSitTitle2] = React.useState(
    "BTech & 3rd, 5th Sem All UG & PG courses - 2026-27."
  );
  const [sitTime, setSitTime] = React.useState("10:00AM to 01:00PM.");
  const [sittingLabel, setSittingLabel] = React.useState("1st");
  const [sitDate, setSitDate] = React.useState("27.10.2026");
  const [colStyle, setColStyle] = React.useState<"SUBJECT" | "COURSE">(
    "SUBJECT"
  );
  const [sitSignatory, setSitSignatory] = React.useState(
    "Controller of Examinations"
  );
  const [sitSigDate, setSitSigDate] = React.useState("26/10/26");
  const [sitIncludeSig, setSitIncludeSig] = React.useState(true);
  const [sittingRows, setSittingRows] =
    React.useState<SittingRow[]>(SAMPLE_SITTING_1ST);

  // ---------------------------------------------------------------------------
  // Tab 2 State: Examination Schedule Sheet (FM - EX - 02)
  // ---------------------------------------------------------------------------
  const [schedBanner, setSchedBanner] = React.useState("DRAFT");
  const [schedInst, setSchedInst] = React.useState(
    "C.V. RAMAN GLOBAL UNIVERSITY, BHUBANESWAR"
  );
  const [schedRefNo, setSchedRefNo] = React.useState("CGU/EXAM/187/2026");
  const [schedIssueDate, setSchedIssueDate] = React.useState("08.10.2026");
  const [schedFormCode, setSchedFormCode] = React.useState("FM - EX - 02");
  const [schedTitle, setSchedTitle] = React.useState(
    "End Semester Schedule of 3rd, 5th, 7th Sem B.Tech & 3rd, 5th Sem All UG & PG courses Regular/Back 2026 - 27."
  );
  const [schedTimeHeader, setSchedTimeHeader] = React.useState(
    "Time: 10:00AM to 01:0PM"
  );
  const [schedCopyTo, setSchedCopyTo] = React.useState(
    "Copy to: President's Office/Vice Chancellor/Pro Vice Chancellor/Registrar/All HOD's/DSW/AO Transport/ Security I/C/University website."
  );
  const [schedSignatory, setSchedSignatory] = React.useState(
    "Controller of Examinations"
  );
  const [schedSigDate, setSchedSigDate] = React.useState("08/10/2026");
  const [schedIncludeSig, setSchedIncludeSig] = React.useState(true);
  const [scheduleRows, setScheduleRows] = React.useState<ExamScheduleRow[]>(
    SAMPLE_SCHEDULE_FM_EX_02
  );

  // ---------------------------------------------------------------------------
  // Bulk CSV/Excel Import & Attach-to-Notice Dialog States
  // ---------------------------------------------------------------------------
  const [importMode, setImportMode] = React.useState<
    "sitting" | "schedule" | null
  >(null);
  const [pasteText, setPasteText] = React.useState("");

  const [attachMode, setAttachMode] = React.useState<
    "sitting" | "schedule" | null
  >(null);
  const [notices, setNotices] = React.useState<
    { id: string; title: string; status: string }[]
  >([]);
  const [selectedNoticeId, setSelectedNoticeId] = React.useState("");
  const [includeCsvWithPdf, setIncludeCsvWithPdf] = React.useState(true);

  React.useEffect(() => {
    try {
      const savedSitting = window.localStorage.getItem("campussync:draft:sittingRows");
      if (savedSitting) {
        const parsed = JSON.parse(savedSitting);
        if (Array.isArray(parsed) && parsed.length > 0) setSittingRows(parsed);
      }
      const savedSched = window.localStorage.getItem("campussync:draft:scheduleRows");
      if (savedSched) {
        const parsed = JSON.parse(savedSched);
        if (Array.isArray(parsed) && parsed.length > 0) setScheduleRows(parsed);
      }
    } catch {
      /* ignore corrupt local draft */
    }
    fetch("/api/forms/autofill")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.notices)) {
          setNotices(d.notices);
          if (d.notices[0]?.id) setSelectedNoticeId(d.notices[0].id);
        }
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    try {
      window.localStorage.setItem("campussync:draft:sittingRows", JSON.stringify(sittingRows));
    } catch {
      /* quota */
    }
  }, [sittingRows]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem("campussync:draft:scheduleRows", JSON.stringify(scheduleRows));
    } catch {
      /* quota */
    }
  }, [scheduleRows]);

  // ---------------------------------------------------------------------------
  // Sitting Arrangement Helpers
  // ---------------------------------------------------------------------------
  const updateSittingRow = (
    idx: number,
    patch: Partial<SittingRow>,
    autoCalc = false
  ) => {
    setSittingRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (autoCalc) {
          const a = parseInt(next.fromRoll.replace(/\D/g, ""), 10);
          const b = parseInt(next.toRoll.replace(/\D/g, ""), 10);
          if (Number.isFinite(a) && Number.isFinite(b) && b >= a && b - a < 500) {
            next.count = b - a + 1;
          }
        }
        return next;
      })
    );
  };

  const addSittingRow = (afterIdx?: number, copyRoom = false) => {
    setSittingRows((prev) => {
      const ref =
        afterIdx != null && prev[afterIdx]
          ? prev[afterIdx]
          : prev[prev.length - 1];
      const newRow: SittingRow = {
        roomNo: copyRoom && ref ? ref.roomNo : "BS101",
        program: copyRoom && ref ? ref.program : "CSE",
        subject: copyRoom && ref ? ref.subject : "",
        code: copyRoom && ref ? ref.code : "",
        fromRoll: "",
        toRoll: "",
        count: 30,
      };
      if (afterIdx == null) return [...prev, newRow];
      const copy = [...prev];
      copy.splice(afterIdx + 1, 0, newRow);
      return copy;
    });
  };

  const removeSittingRow = (idx: number) => {
    setSittingRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const autofillFromDb = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/forms/autofill");
      if (!res.ok) throw new Error("Could not fetch student cohorts");
      const data = await res.json();
      const cohorts: {
        branchCode: string;
        semester: number;
        fromRoll: string;
        toRoll: string;
        count: number;
      }[] = data.cohorts ?? [];
      if (cohorts.length === 0) {
        toast({
          title: "No student profiles found in DB",
          description: "Seed or sync student profiles first, or use the CGU presets.",
          variant: "destructive",
        });
        return;
      }
      const generated: SittingRow[] = cohorts.map((c, idx) => ({
        roomNo: `BS-${String(101 + idx).padStart(3, "0")}`,
        program: c.branchCode,
        subject: `Sem ${c.semester} Examination`,
        code: `${c.branchCode}${c.semester}01`,
        fromRoll: c.fromRoll,
        toRoll: c.toRoll,
        count: c.count,
      }));
      setSittingRows((prev) => [...prev, ...generated]);
      toast({
        title: `Appended ${generated.length} cohort row(s) from CampusSync DB`,
      });
    } catch (e) {
      toast({
        title: "Autofill failed",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const buildSittingCsv = (): string => {
    const groups = groupSittingByRoom(sittingRows);
    const roomTotalOf = new Map(groups.map((g) => [g.roomNo.toUpperCase(), g.total]));
    const lines = [
      [
        "ROOM NO.",
        "PROGRAM",
        colStyle,
        colStyle === "COURSE" ? "COURSE CODE" : "CODE",
        "FROM",
        "TO",
        colStyle === "COURSE" ? "NO. OF STUDENTS" : "NO.",
        "ROOM TOTAL",
      ]
        .map(escapeCsvCell)
        .join(","),
    ];
    for (const r of sittingRows) {
      lines.push(
        [
          r.roomNo,
          r.program,
          r.subject,
          r.code,
          r.fromRoll,
          r.toRoll,
          r.count,
          roomTotalOf.get(r.roomNo.trim().toUpperCase()) ?? r.count,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
    return lines.join("\n");
  };

  const buildScheduleCsv = (): string => {
    const lines = [
      ["Date", "Sem", "Branch", schedTimeHeader].map(escapeCsvCell).join(","),
    ];
    for (const r of scheduleRows) {
      lines.push(
        [r.examDate, r.semester, r.branch, r.subjectWithCode]
          .map(escapeCsvCell)
          .join(",")
      );
    }
    return lines.join("\n");
  };

  const downloadCsv = (kind: "sitting" | "schedule") => {
    const csv = kind === "sitting" ? buildSittingCsv() : buildScheduleCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      kind === "sitting"
        ? safeFilename(`Sitting_Arrangement_${sitDate}`, "csv")
        : safeFilename(`Exam_Schedule_${schedFormCode}_${schedIssueDate}`, "csv");
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast({ title: "CSV data file downloaded" });
  };

  const generatePdfBlob = async (
    kind: "sitting" | "schedule"
  ): Promise<{ blob: Blob; filename: string }> => {
    const [{ pdf }, { SittingArrangementDocument, ExamScheduleDocument }] =
      await Promise.all([
        import("@react-pdf/renderer"),
        import("@/lib/form-pdf"),
      ]);
    const origin = window.location.origin;

    if (kind === "sitting") {
      const element = React.createElement(SittingArrangementDocument, {
        institutionName: sitInst.trim(),
        titleLine1: sitTitle1.trim(),
        titleLine2: sitTitle2.trim(),
        examTime: sitTime.trim(),
        sitting: sittingLabel.trim(),
        examDate: sitDate.trim(),
        subjectColLabel: colStyle,
        codeColLabel: colStyle === "COURSE" ? "COURSE CODE" : "CODE",
        countColLabel: colStyle === "COURSE" ? "NO. OF STUDENTS" : "NO.",
        rows: sittingRows,
        signatoryTitle: sitSignatory.trim(),
        signatureDate: sitSigDate.trim() || undefined,
        signatureSrc: sitIncludeSig ? `${origin}${SIGNATURE_SRC}` : undefined,
      });
      const blob = await pdf(element as Parameters<typeof pdf>[0]).toBlob();
      return {
        blob,
        filename: safeFilename(
          `Sitting_Arrangement_${sitDate}_Sitting_${sittingLabel}`,
          "pdf"
        ),
      };
    }

    const element = React.createElement(ExamScheduleDocument, {
      statusBanner: schedBanner.trim() || undefined,
      institutionName: schedInst.trim(),
      refNo: schedRefNo.trim(),
      issueDate: schedIssueDate.trim(),
      formCode: schedFormCode.trim(),
      scheduleTitle: schedTitle.trim(),
      sessionTimeHeader: schedTimeHeader.trim(),
      rows: scheduleRows,
      copyTo: schedCopyTo.trim(),
      signatoryTitle: schedSignatory.trim(),
      signatureDate: schedSigDate.trim() || undefined,
      signatureSrc: schedIncludeSig ? `${origin}${SIGNATURE_SRC}` : undefined,
    });
    const blob = await pdf(element as Parameters<typeof pdf>[0]).toBlob();
    return {
      blob,
      filename: safeFilename(
        `Exam_Schedule_${schedFormCode}_${schedIssueDate}`,
        "pdf"
      ),
    };
  };

  const downloadPdf = async (kind: "sitting" | "schedule") => {
    setBusy(true);
    try {
      const { blob, filename } = await generatePdfBlob(kind);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        title: "Official PDF generated",
        description: `Downloaded ${filename}`,
      });
    } catch (err) {
      toast({
        title: "Could not generate PDF",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const attachToNotice = async () => {
    if (!attachMode || !selectedNoticeId) return;
    setBusy(true);
    try {
      const { blob, filename } = await generatePdfBlob(attachMode);
      const fd = new FormData();
      fd.append(
        "files",
        new File([blob], filename, { type: "application/pdf" })
      );

      if (includeCsvWithPdf) {
        const csvStr =
          attachMode === "sitting" ? buildSittingCsv() : buildScheduleCsv();
        const csvName = filename.replace(/\.pdf$/i, ".csv");
        fd.append(
          "files",
          new File([csvStr], csvName, { type: "text/csv;charset=utf-8" })
        );
      }

      const res = await fetch(`/api/notices/${selectedNoticeId}/attachments`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to attach file(s)");

      toast({
        title: `Attached ${data.uploaded} generated file(s) to notice`,
        description:
          "Students and targeted departments can now view and download it directly on the notice.",
      });
      setAttachMode(null);
    } catch (err) {
      toast({
        title: "Could not attach to notice",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkImport = () => {
    if (!pasteText.trim() || !importMode) return;
    const rawLines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const splitLine = (line: string) =>
      line.includes("\t")
        ? line.split("\t").map((c) => c.trim())
        : line.split(",").map((c) => c.replace(/^"|"$/g, "").trim());

    if (importMode === "sitting") {
      const parsed: SittingRow[] = [];
      for (const line of rawLines) {
        const cols = splitLine(line);
        if (
          cols[0]?.toUpperCase().includes("ROOM") ||
          cols[1]?.toUpperCase() === "PROGRAM"
        ) {
          continue; // skip header
        }
        if (cols.length >= 6) {
          const fromRoll = cols[4] ?? "";
          const toRoll = cols[5] ?? "";
          const explicitCount = parseInt(cols[6] ?? "", 10);
          const a = parseInt(fromRoll.replace(/\D/g, ""), 10);
          const b = parseInt(toRoll.replace(/\D/g, ""), 10);
          const count = Number.isFinite(explicitCount)
            ? explicitCount
            : Number.isFinite(a) && Number.isFinite(b) && b >= a
              ? b - a + 1
              : 1;
          parsed.push({
            roomNo: cols[0] || "BS101",
            program: cols[1] || "CSE",
            subject: cols[2] || "",
            code: cols[3] || "",
            fromRoll,
            toRoll,
            count,
          });
        }
      }
      if (parsed.length === 0) {
        toast({
          title:
            "Need at least 6 columns: Room, Program, Subject, Code, From, To [, Count]",
          variant: "destructive",
        });
        return;
      }
      setSittingRows(parsed);
      toast({ title: `Imported ${parsed.length} sitting arrangement row(s)` });
    } else {
      const parsed: ExamScheduleRow[] = [];
      for (const line of rawLines) {
        const cols = splitLine(line);
        if (
          cols[0]?.toUpperCase() === "DATE" ||
          cols[1]?.toUpperCase() === "SEM"
        ) {
          continue;
        }
        if (cols.length >= 4) {
          parsed.push({
            examDate: cols[0] || "",
            semester: cols[1] || "3rd",
            branch: cols[2] || "",
            subjectWithCode: cols.slice(3).join(" - "),
          });
        }
      }
      if (parsed.length === 0) {
        toast({
          title:
            "Need 4 columns: Date, Sem, Branch, Subject & Code",
          variant: "destructive",
        });
        return;
      }
      setScheduleRows(parsed);
      toast({ title: `Imported ${parsed.length} schedule row(s)` });
    }
    setPasteText("");
    setImportMode(null);
  };

  const sittingGroups = React.useMemo(
    () => groupSittingByRoom(sittingRows),
    [sittingRows]
  );
  const sittingGrandTotal = React.useMemo(
    () => sittingGroups.reduce((acc, g) => acc + g.total, 0),
    [sittingGroups]
  );
  const scheduleGroups = React.useMemo(
    () => groupScheduleByDateAndSem(scheduleRows),
    [scheduleRows]
  );

  return (
    <div className="space-y-6">
      <Tabs value={activeMainTab} onValueChange={setActiveMainTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-1 sm:grid-cols-5 h-auto gap-1 p-1">
          <TabsTrigger value="railway" className="gap-2 py-2 font-bold">
            🪑 Smart Sitting &amp; Timetable System
          </TabsTrigger>
          <TabsTrigger value="airtable" className="gap-2 py-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            Airtable Student Grouping
          </TabsTrigger>
          <TabsTrigger value="sitting" className="gap-2 py-2">
            <Table2 className="h-4 w-4" />
            Exam Sitting Arrangement Sheet
          </TabsTrigger>
          <TabsTrigger value="schedule" className="gap-2 py-2">
            <FileSpreadsheet className="h-4 w-4" />
            Exam Schedule Sheet (FM-EX-02)
          </TabsTrigger>
          <TabsTrigger value="notice" className="gap-2 py-2">
            <FileText className="h-4 w-4" />
            Official Notice Letterhead PDF
          </TabsTrigger>
        </TabsList>

        {/* ================================================================
            TAB -1: IRCTC TIMETABLE, ROOM SHIFT & SEAT RESERVATION STUDIO
           ================================================================ */}
        <TabsContent value="railway" className="space-y-6">
          <RailwayRoomBookingStudio />
        </TabsContent>

        {/* ================================================================
            TAB 0: AIRTABLE-STYLE STUDENT GROUPING, BATCH SPLITTER & CHARTS
           ================================================================ */}
        <TabsContent value="airtable" className="space-y-6">
          <AirtableStudentStudio
            notices={notices}
            onSendToSittingArrangement={(convertedRows) => {
              setSittingRows(convertedRows);
              setActiveMainTab("sitting");
              toast({
                title: `Sent ${convertedRows.length} student group(s) to Sitting Arrangement Sheet`,
                description: "Switched to the Exam Sitting Arrangement tab so you can review or print.",
              });
            }}
          />
        </TabsContent>

        {/* ================================================================
            TAB 1: EXAMINATION SITTING / SEATING ARRANGEMENT GENERATOR
           ================================================================ */}
        <TabsContent value="sitting" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-lg">
                  Sitting Arrangement Sheet Builder
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Automatically merges consecutive rows by Room No., calculates
                  per-room totals and the grand total, and exports print-ready
                  PDF + CSV files.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSittingRows(SAMPLE_SITTING_1ST)}
                >
                  Load CGU Sample
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={autofillFromDb}
                  disabled={busy}
                >
                  <Database className="mr-1.5 h-3.5 w-3.5" />
                  Auto-Fill from DB Roster
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setImportMode("sitting");
                    setPasteText("");
                  }}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  Paste from Excel / CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Document Header Metadata */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">University / Institution</Label>
                  <Input
                    value={sitInst}
                    onChange={(e) => setSitInst(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Heading Line 1</Label>
                  <Input
                    value={sitTitle1}
                    onChange={(e) => setSitTitle1(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Heading Line 2</Label>
                  <Input
                    value={sitTitle2}
                    onChange={(e) => setSitTitle2(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Session Time</Label>
                  <Input
                    value={sitTime}
                    onChange={(e) => setSitTime(e.target.value)}
                    placeholder="10:00AM to 01:00PM."
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Sitting</Label>
                  <Input
                    value={sittingLabel}
                    onChange={(e) => setSittingLabel(e.target.value)}
                    placeholder="1st / 2ND"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Date of Examination</Label>
                  <Input
                    value={sitDate}
                    onChange={(e) => setSitDate(e.target.value)}
                    placeholder="27.10.2026"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Header Label Variant</Label>
                  <Select
                    value={colStyle}
                    onValueChange={(v) =>
                      setColStyle(v as "SUBJECT" | "COURSE")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SUBJECT">
                        SUBJECT / CODE / NO.
                      </SelectItem>
                      <SelectItem value="COURSE">
                        COURSE / COURSE CODE / NO. OF STUDENTS
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Signatory Title</Label>
                  <Input
                    value={sitSignatory}
                    onChange={(e) => setSitSignatory(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Signature Date</Label>
                  <Input
                    value={sitSigDate}
                    onChange={(e) => setSitSigDate(e.target.value)}
                    placeholder="26/10/26"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={sitIncludeSig}
                      onChange={(e) => setSitIncludeSig(e.target.checked)}
                      className="h-4 w-4"
                    />
                    Include official signature image
                  </label>
                </div>
              </div>

              {/* Editable Row Grid */}
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="border-b bg-muted/50">
                    <tr>
                      <th className="p-2 text-left w-[95px]">Room No.</th>
                      <th className="p-2 text-left w-[110px]">Program</th>
                      <th className="p-2 text-left">{colStyle}</th>
                      <th className="p-2 text-left w-[110px]">Code</th>
                      <th className="p-2 text-left w-[125px]">From Roll</th>
                      <th className="p-2 text-left w-[125px]">To Roll</th>
                      <th className="p-2 text-center w-[80px]">Students</th>
                      <th className="p-2 text-right w-[105px]">Row Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sittingRows.map((r, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs font-semibold"
                            value={r.roomNo}
                            onChange={(e) =>
                              updateSittingRow(i, { roomNo: e.target.value })
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.program}
                            onChange={(e) =>
                              updateSittingRow(i, { program: e.target.value })
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.subject}
                            onChange={(e) =>
                              updateSittingRow(i, { subject: e.target.value })
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.code}
                            onChange={(e) =>
                              updateSittingRow(i, { code: e.target.value })
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs font-mono"
                            value={r.fromRoll}
                            onChange={(e) =>
                              updateSittingRow(
                                i,
                                { fromRoll: e.target.value },
                                true
                              )
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs font-mono"
                            value={r.toRoll}
                            onChange={(e) =>
                              updateSittingRow(
                                i,
                                { toRoll: e.target.value },
                                true
                              )
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            className="h-8 text-center text-xs font-semibold"
                            value={r.count}
                            onChange={(e) =>
                              updateSittingRow(i, {
                                count: Number(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td className="p-1.5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Add another cohort in this same room"
                              onClick={() => addSittingRow(i, true)}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-600 hover:text-red-600"
                              title="Remove row"
                              onClick={() => removeSittingRow(i)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addSittingRow(undefined, false)}
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    Add Room Row
                  </Button>
                  <span className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2.5 py-1 text-xs font-medium">
                    <Calculator className="h-3.5 w-3.5" />
                    {sittingGroups.length} room(s) · Grand Total:{" "}
                    <strong>{sittingGrandTotal}</strong> students
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => downloadCsv("sitting")}
                  >
                    <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                    Download CSV Data File
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setAttachMode("sitting")}
                  >
                    <Paperclip className="mr-1.5 h-4 w-4" />
                    Attach to Notice
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => downloadPdf("sitting")}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <FileDown className="mr-1.5 h-4 w-4" />
                    )}
                    Generate Official PDF
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Live Print Preview (Sitting Arrangement) */}
          <Card className="overflow-hidden">
            <CardHeader className="py-3 bg-muted/40 border-b">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Live Official Sheet Preview (Room-Merged Format)
              </CardTitle>
            </CardHeader>
            <CardContent className="bg-white p-6 text-black overflow-x-auto">
              <div className="mx-auto max-w-4xl space-y-1">
                <h2 className="text-center font-serif text-lg font-bold tracking-wide">
                  {sitInst}
                </h2>
                {sitTitle1 && (
                  <div className="text-center text-xs font-semibold">
                    {sitTitle1}
                  </div>
                )}
                {sitTitle2 && (
                  <div className="text-center text-xs font-semibold">
                    {sitTitle2}
                  </div>
                )}
                {sitTime && (
                  <div className="text-center text-xs font-bold pt-0.5">
                    Time:- {sitTime}
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 pb-1 text-xs font-bold">
                  <span>Sitting:- {sittingLabel}</span>
                  <span>Date of Examination: {sitDate}</span>
                </div>

                <table className="w-full border-collapse border border-black text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 font-bold">
                      <th className="border border-black p-1.5 text-center">
                        ROOM NO.
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        PROGRAM
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        {colStyle}
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        {colStyle === "COURSE" ? "COURSE CODE" : "CODE"}
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        FROM
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        TO
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        {colStyle === "COURSE" ? "NO. OF STUDENTS" : "NO."}
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sittingGroups.map((g, gi) =>
                      g.rows.map((r, ri) => (
                        <tr key={`${gi}-${ri}`}>
                          {ri === 0 && (
                            <td
                              rowSpan={g.rows.length}
                              className="border border-black p-1.5 text-center font-bold align-middle"
                            >
                              {g.roomNo}
                            </td>
                          )}
                          <td className="border border-black p-1.5 text-center">
                            {r.program}
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {r.subject}
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {r.code}
                          </td>
                          <td className="border border-black p-1.5 text-center font-mono">
                            {r.fromRoll}
                          </td>
                          <td className="border border-black p-1.5 text-center font-mono">
                            {r.toRoll}
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {r.count}
                          </td>
                          {ri === 0 && (
                            <td
                              rowSpan={g.rows.length}
                              className="border border-black p-1.5 text-center font-bold align-middle"
                            >
                              {g.total}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                    <tr className="bg-slate-50 font-bold">
                      <td
                        colSpan={6}
                        className="border border-black p-1.5 text-right"
                      >
                        GRAND TOTAL
                      </td>
                      <td className="border border-black p-1.5 text-center">
                        {sittingGrandTotal}
                      </td>
                      <td className="border border-black p-1.5 text-center">
                        {sittingGrandTotal}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="pt-6 flex flex-col items-end pr-6">
                  {sitIncludeSig && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={SIGNATURE_SRC}
                      alt="Signature"
                      className="w-24 mb-1"
                    />
                  )}
                  <div className="text-xs font-bold">{sitSignatory}</div>
                  {sitSigDate && (
                    <div className="text-[11px] text-gray-700">{sitSigDate}</div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================
            TAB 2: EXAMINATION SCHEDULE SHEET (FM - EX - 02 FORMAT)
           ================================================================ */}
        <TabsContent value="schedule" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-lg">
                  Examination Schedule Builder (FM - EX - 02)
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Automatically merges rows by Date and Semester, adds the
                  double-lined header, form code, and copy-distribution footer,
                  and exports PDF + CSV.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setScheduleRows(SAMPLE_SCHEDULE_FM_EX_02)}
                >
                  Load CGU FM-EX-02 Sample
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setImportMode("schedule");
                    setPasteText("");
                  }}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  Paste from Excel / CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Top Banner (optional)</Label>
                  <Input
                    value={schedBanner}
                    onChange={(e) => setSchedBanner(e.target.value)}
                    placeholder="DRAFT (or leave empty)"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Reference No.</Label>
                  <Input
                    value={schedRefNo}
                    onChange={(e) => setSchedRefNo(e.target.value)}
                    placeholder="CGU/EXAM/187/2026"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Issue Date</Label>
                  <Input
                    value={schedIssueDate}
                    onChange={(e) => setSchedIssueDate(e.target.value)}
                    placeholder="08.10.2026"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Form Code</Label>
                  <Input
                    value={schedFormCode}
                    onChange={(e) => setSchedFormCode(e.target.value)}
                    placeholder="FM - EX - 02"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">University / Institution</Label>
                  <Input
                    value={schedInst}
                    onChange={(e) => setSchedInst(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Schedule Title</Label>
                  <Input
                    value={schedTitle}
                    onChange={(e) => setSchedTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Time Column Header</Label>
                  <Input
                    value={schedTimeHeader}
                    onChange={(e) => setSchedTimeHeader(e.target.value)}
                    placeholder="Time: 10:00AM to 01:0PM"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Footer Copy Distribution Line</Label>
                <Input
                  value={schedCopyTo}
                  onChange={(e) => setSchedCopyTo(e.target.value)}
                />
              </div>

              {/* Schedule Row Grid */}
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="border-b bg-muted/50">
                    <tr>
                      <th className="p-2 text-left w-[125px]">Exam Date</th>
                      <th className="p-2 text-left w-[90px]">Sem</th>
                      <th className="p-2 text-left w-[260px]">Branch</th>
                      <th className="p-2 text-left">
                        Subject &amp; Course Code ({schedTimeHeader})
                      </th>
                      <th className="p-2 text-right w-[100px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scheduleRows.map((r, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs font-semibold"
                            value={r.examDate}
                            onChange={(e) =>
                              setScheduleRows((prev) =>
                                prev.map((row, idx) =>
                                  idx === i
                                    ? { ...row, examDate: e.target.value }
                                    : row
                                )
                              )
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.semester}
                            onChange={(e) =>
                              setScheduleRows((prev) =>
                                prev.map((row, idx) =>
                                  idx === i
                                    ? { ...row, semester: e.target.value }
                                    : row
                                )
                              )
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.branch}
                            onChange={(e) =>
                              setScheduleRows((prev) =>
                                prev.map((row, idx) =>
                                  idx === i
                                    ? { ...row, branch: e.target.value }
                                    : row
                                )
                              )
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={r.subjectWithCode}
                            onChange={(e) =>
                              setScheduleRows((prev) =>
                                prev.map((row, idx) =>
                                  idx === i
                                    ? {
                                        ...row,
                                        subjectWithCode: e.target.value,
                                      }
                                    : row
                                )
                              )
                            }
                          />
                        </td>
                        <td className="p-1.5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Duplicate Date & Sem row"
                              onClick={() =>
                                setScheduleRows((prev) => {
                                  const copy = [...prev];
                                  copy.splice(i + 1, 0, {
                                    examDate: r.examDate,
                                    semester: r.semester,
                                    branch: "",
                                    subjectWithCode: "",
                                  });
                                  return copy;
                                })
                              }
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-600 hover:text-red-600"
                              onClick={() =>
                                setScheduleRows((prev) =>
                                  prev.filter((_, idx) => idx !== i)
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setScheduleRows((prev) => [
                      ...prev,
                      {
                        examDate:
                          prev[prev.length - 1]?.examDate || "26.10.2026",
                        semester: prev[prev.length - 1]?.semester || "3rd",
                        branch: "",
                        subjectWithCode: "",
                      },
                    ])
                  }
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add Schedule Row
                </Button>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => downloadCsv("schedule")}
                  >
                    <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                    Download CSV Data File
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setAttachMode("schedule")}
                  >
                    <Paperclip className="mr-1.5 h-4 w-4" />
                    Attach to Notice
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => downloadPdf("schedule")}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <FileDown className="mr-1.5 h-4 w-4" />
                    )}
                    Generate Official FM-EX-02 PDF
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Live Print Preview (FM-EX-02 Schedule) */}
          <Card className="overflow-hidden">
            <CardHeader className="py-3 bg-muted/40 border-b">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Live FM-EX-02 Schedule Preview (Date &amp; Sem Merged Format)
              </CardTitle>
            </CardHeader>
            <CardContent className="bg-white p-6 text-black overflow-x-auto">
              <div className="mx-auto max-w-4xl space-y-1.5">
                {schedBanner && (
                  <div className="text-center text-base font-bold underline">
                    {schedBanner}
                  </div>
                )}
                <h2 className="text-center text-lg font-extrabold tracking-wide">
                  {schedInst}
                </h2>
                <div className="flex items-start justify-between text-xs font-bold">
                  <span>{schedRefNo}</span>
                  <div className="text-right">
                    <div>DATE:- {schedIssueDate}</div>
                    {schedFormCode && (
                      <div className="underline">{schedFormCode}</div>
                    )}
                  </div>
                </div>
                <div className="text-center font-serif text-sm font-bold pb-1">
                  {schedTitle}
                </div>

                <table className="w-full border-collapse border border-black text-xs">
                  <thead>
                    <tr className="border-b-2 border-black bg-slate-50 font-bold">
                      <th className="border border-black p-1.5 text-center w-[14%]">
                        Date
                      </th>
                      <th className="border border-black p-1.5 text-center w-[8%]">
                        Sem
                      </th>
                      <th className="border border-black p-1.5 text-center w-[28%]">
                        Branch
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        {schedTimeHeader}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {scheduleGroups.map((dg, dgi) => {
                      const totalRowsForDate = dg.semGroups.reduce(
                        (s, sg) => s + sg.rows.length,
                        0
                      );
                      let dateRendered = false;
                      return dg.semGroups.map((sg, sgi) =>
                        sg.rows.map((r, ri) => {
                          const showDate = !dateRendered;
                          dateRendered = true;
                          return (
                            <tr key={`${dgi}-${sgi}-${ri}`}>
                              {showDate && (
                                <td
                                  rowSpan={totalRowsForDate}
                                  className="border border-black p-2 text-center font-bold align-middle"
                                >
                                  {dg.examDate}
                                </td>
                              )}
                              {ri === 0 && (
                                <td
                                  rowSpan={sg.rows.length}
                                  className="border border-black p-2 text-center font-bold align-middle"
                                >
                                  {sg.semester}
                                </td>
                              )}
                              <td className="border border-black p-2 text-center font-semibold">
                                {r.branch}
                              </td>
                              <td className="border border-black p-2 text-center font-semibold">
                                {r.subjectWithCode}
                              </td>
                            </tr>
                          );
                        })
                      );
                    })}
                  </tbody>
                </table>

                <div className="pt-6 flex flex-col items-end pr-6">
                  {schedIncludeSig && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={SIGNATURE_SRC}
                      alt="Signature"
                      className="w-24 mb-1"
                    />
                  )}
                  <div className="text-xs font-bold">{schedSignatory}</div>
                  {schedSigDate && (
                    <div className="text-[11px] text-gray-700">
                      {schedSigDate}
                    </div>
                  )}
                </div>
                {schedCopyTo && (
                  <div className="pt-2 text-[11px] text-gray-800">
                    {schedCopyTo}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================
            TAB 3: OFFICIAL NOTICE LETTERHEAD PDF MAKER
           ================================================================ */}
        <TabsContent value="notice">
          <NoticePdfMaker />
        </TabsContent>
      </Tabs>

      {/* Paste from Excel / CSV Modal */}
      <Dialog
        open={importMode !== null}
        onOpenChange={(o) => !o && setImportMode(null)}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Paste Rows from Excel, Google Sheets, or CSV
            </DialogTitle>
            <DialogDescription>
              {importMode === "sitting"
                ? "Paste tab-separated or comma-separated lines with columns: Room No, Program, Subject/Course, Code, From Roll, To Roll, [Count]"
                : "Paste tab-separated or comma-separated lines with columns: Date, Sem, Branch, Subject & Code"}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={
              importMode === "sitting"
                ? "BS-002,CSE_DS,Biology & Environmental Science,CY202,2501020557,2501020584,24"
                : "26.10.2026,3rd,ECE/EE/RAI,Mathematics III (A)-MA201"
            }
            className="min-h-[180px] font-mono text-xs"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportMode(null)}>
              Cancel
            </Button>
            <Button onClick={handleBulkImport}>Import Rows</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attach Generated PDF / CSV to a CampusSync Notice Modal */}
      <Dialog
        open={attachMode !== null}
        onOpenChange={(o) => !o && setAttachMode(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Attach Generated Form to a CampusSync Notice</DialogTitle>
            <DialogDescription>
              Generates the official PDF (and optional CSV data file) in the
              browser and attaches it directly to the selected notice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Target Notice</Label>
              <Select
                value={selectedNoticeId}
                onValueChange={setSelectedNoticeId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose a notice…" />
                </SelectTrigger>
                <SelectContent>
                  {notices.map((n) => (
                    <SelectItem key={n.id} value={n.id}>
                      [{n.status}] {n.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeCsvWithPdf}
                onChange={(e) => setIncludeCsvWithPdf(e.target.checked)}
                className="h-4 w-4"
              />
              Also attach the raw CSV data file alongside the PDF
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAttachMode(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              onClick={attachToNotice}
              disabled={busy || !selectedNoticeId}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Generate &amp; Attach to Notice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
