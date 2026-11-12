"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  FileDown,
  FileSpreadsheet,
  Filter,
  Hash,
  Kanban,
  Layers,
  ListFilter,
  Loader2,
  Paperclip,
  Plus,
  Settings2,
  Sparkles,
  Table2,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
  Calendar as CalendarIcon,
  Share2,
  Lock,
  Edit3,
  Eye,
  History,
  RefreshCw,
  Building2,
  Radio,
} from "lucide-react";
import { getPusherClient } from "@/lib/pusher-client";
import { channels as realtimeChannels } from "@/lib/realtime";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { useToast } from "@/components/ui/use-toast";
import type {
  SittingRow,
  DynamicAirtableColumn,
  DynamicAirtableGroupBucket,
} from "@/lib/form-pdf";

const SIGNATURE_SRC = "/notice/signature.png";

export type ColumnType = "text" | "select" | "number" | "checkbox" | "date";

export interface AirtableRow {
  id: string;
  cells: Record<string, string | number | boolean>;
}

export interface SharedUnitPermission {
  unitId: string;
  unitCode: string;
  unitName: string;
  unitType?: string;
  accessLevel: "VIEW" | "EDIT";
}

export interface SharedTableEditLog {
  id: string;
  actorName: string;
  unitCode: string | null;
  summary: string;
  version: number;
  createdAt: string;
}

export interface AirtableTableSheet {
  id: string;
  name: string;
  subtitle: string;
  columns: DynamicAirtableColumn[];
  rows: AirtableRow[];
  groupByColId: string; // "" = ungrouped
  subGroupByColId: string; // "" = none
  sortColId: string;
  sortDir: "asc" | "desc";
  // Inter-department sharing & collaboration metadata
  sharedTableId?: string;
  myAccess?: "OWNER" | "EDIT" | "VIEW";
  ownerUnit?: { id: string; code: string; name: string } | null;
  version?: number;
  lastEditedByName?: string | null;
  lastEditedUnitCode?: string | null;
  updatedAt?: string;
  isInstitutionWide?: boolean;
  shares?: SharedUnitPermission[];
  editLogs?: SharedTableEditLog[];
}

const TAG_PALETTE = [
  "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200",
  "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-200",
  "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-200",
  "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-200",
  "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-200",
  "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-200",
];

function colorForValue(val: string): string {
  if (!val) return "bg-muted text-muted-foreground border-border";
  const up = val.toUpperCase();
  if (up.includes("RECTA") || up.includes("BACK") || up.includes("LOW") || up.includes("DUE")) {
    return "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-200";
  }
  if (up.includes("REGULAR") || up.includes("PAID") || up.includes("ELIGIBLE") || up.includes("READY")) {
    return "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200";
  }
  let hash = 0;
  for (let i = 0; i < val.length; i++) {
    hash = (hash * 31 + val.charCodeAt(i)) % TAG_PALETTE.length;
  }
  return TAG_PALETTE[Math.abs(hash) % TAG_PALETTE.length];
}

const UNIVERSITY_COLUMN_PRESETS: {
  name: string;
  type: ColumnType;
  options?: string[];
}[] = [
  { name: "Roll No", type: "text" },
  { name: "Student Name", type: "text" },
  {
    name: "Branch",
    type: "select",
    options: ["CSE", "AIML", "ECE", "EEE", "ME", "CE", "BSC_AG", "MBA"],
  },
  {
    name: "Semester",
    type: "select",
    options: ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"],
  },
  { name: "Section", type: "select", options: ["A", "B", "C", "D"] },
  {
    name: "Group / Batch",
    type: "select",
    options: ["Group 1", "Group 2", "Group 3", "Group 4"],
  },
  {
    name: "Student Category",
    type: "select",
    options: ["Regular", "Recta / Backlog", "Remedial", "Honours"],
  },
  { name: "Room / Venue", type: "text" },
  { name: "Attendance %", type: "number" },
  { name: "Marks / Score", type: "number" },
  { name: "Faculty / Mentor", type: "text" },
  { name: "Time Slot", type: "text" },
  { name: "Hosteller", type: "checkbox" },
  { name: "Fee Cleared", type: "checkbox" },
  { name: "Date", type: "date" },
  { name: "Remarks", type: "text" },
];

const DEFAULT_SHEETS: AirtableTableSheet[] = [
  {
    id: "sheet-cohort",
    name: "1. Student Grouping & Section Sheet",
    subtitle: "Group and arrange students by Semester, Section, Branch, Category, or Batch",
    groupByColId: "col-sem",
    subGroupByColId: "col-sec",
    sortColId: "col-roll",
    sortDir: "asc",
    columns: [
      { id: "col-roll", name: "Roll No", type: "text" },
      { id: "col-name", name: "Student Name", type: "text" },
      {
        id: "col-branch",
        name: "Branch",
        type: "select",
        options: ["CSE", "AIML", "ECE", "ME", "BSC_AG"],
      },
      {
        id: "col-sem",
        name: "Semester",
        type: "select",
        options: ["3rd Sem", "5th Sem", "7th Sem"],
      },
      {
        id: "col-sec",
        name: "Section",
        type: "select",
        options: ["Sec A", "Sec B", "Sec C"],
      },
      {
        id: "col-cat",
        name: "Category",
        type: "select",
        options: ["Regular", "Recta / Backlog", "Remedial"],
      },
      {
        id: "col-group",
        name: "Group / Batch",
        type: "select",
        options: ["Group 1", "Group 2", "Group 3", "Group 4"],
      },
      { id: "col-room", name: "Room / Venue", type: "text" },
      { id: "col-att", name: "Attendance %", type: "number" },
    ],
    rows: [
      {
        id: "r-1",
        cells: {
          "col-roll": "2501020001",
          "col-name": "Aarav Sharma",
          "col-branch": "CSE",
          "col-sem": "3rd Sem",
          "col-sec": "Sec A",
          "col-cat": "Regular",
          "col-group": "Group 1",
          "col-room": "CS-201",
          "col-att": 91,
        },
      },
      {
        id: "r-2",
        cells: {
          "col-roll": "2501020002",
          "col-name": "Priyanka Mohanty",
          "col-branch": "CSE",
          "col-sem": "3rd Sem",
          "col-sec": "Sec A",
          "col-cat": "Regular",
          "col-group": "Group 1",
          "col-room": "CS-201",
          "col-att": 86,
        },
      },
      {
        id: "r-3",
        cells: {
          "col-roll": "2501020003",
          "col-name": "Rohan Verma",
          "col-branch": "CSE",
          "col-sem": "3rd Sem",
          "col-sec": "Sec A",
          "col-cat": "Recta / Backlog",
          "col-group": "Group 2",
          "col-room": "CS-202",
          "col-att": 68,
        },
      },
      {
        id: "r-4",
        cells: {
          "col-roll": "2501020041",
          "col-name": "Sneha Nayak",
          "col-branch": "CSE",
          "col-sem": "3rd Sem",
          "col-sec": "Sec B",
          "col-cat": "Regular",
          "col-group": "Group 2",
          "col-room": "CS-202",
          "col-att": 94,
        },
      },
      {
        id: "r-5",
        cells: {
          "col-roll": "2501020042",
          "col-name": "Ananya Das",
          "col-branch": "CSE",
          "col-sem": "3rd Sem",
          "col-sec": "Sec B",
          "col-cat": "Recta / Backlog",
          "col-group": "Group 2",
          "col-room": "CS-202",
          "col-att": 64,
        },
      },
      {
        id: "r-6",
        cells: {
          "col-roll": "2301020101",
          "col-name": "Debashish Panda",
          "col-branch": "CSE",
          "col-sem": "5th Sem",
          "col-sec": "Sec A",
          "col-cat": "Regular",
          "col-group": "Group 3",
          "col-room": "NB-104",
          "col-att": 88,
        },
      },
      {
        id: "r-7",
        cells: {
          "col-roll": "2301020102",
          "col-name": "Saurabh Tiwari",
          "col-branch": "CSE",
          "col-sem": "5th Sem",
          "col-sec": "Sec A",
          "col-cat": "Recta / Backlog",
          "col-group": "Group 3",
          "col-room": "NB-104",
          "col-att": 71,
        },
      },
      {
        id: "r-8",
        cells: {
          "col-roll": "2301040011",
          "col-name": "Diya Patel",
          "col-branch": "ECE",
          "col-sem": "5th Sem",
          "col-sec": "Sec B",
          "col-cat": "Regular",
          "col-group": "Group 4",
          "col-room": "EC-102",
          "col-att": 90,
        },
      },
      {
        id: "r-9",
        cells: {
          "col-roll": "2301040012",
          "col-name": "Megha Kulkarni",
          "col-branch": "ECE",
          "col-sem": "5th Sem",
          "col-sec": "Sec B",
          "col-cat": "Recta / Backlog",
          "col-group": "Group 4",
          "col-room": "EC-102",
          "col-att": 69,
        },
      },
      {
        id: "r-10",
        cells: {
          "col-roll": "2201020015",
          "col-name": "Harshvardhan Roy",
          "col-branch": "AIML",
          "col-sem": "7th Sem",
          "col-sec": "Sec A",
          "col-cat": "Regular",
          "col-group": "Group 4",
          "col-room": "AI-301",
          "col-att": 89,
        },
      },
    ],
  },
  {
    id: "sheet-recta",
    name: "2. Recta / Backlog Program Sheet",
    subtitle: "Special grouping for Recta, Backlog, and Remedial students by Subject & Slot",
    groupByColId: "rc-subj",
    subGroupByColId: "rc-sem",
    sortColId: "rc-roll",
    sortDir: "asc",
    columns: [
      { id: "rc-roll", name: "Roll No", type: "text" },
      { id: "rc-name", name: "Student Name", type: "text" },
      {
        id: "rc-branch",
        name: "Branch",
        type: "select",
        options: ["CSE", "ECE", "ME", "CE", "EEE"],
      },
      {
        id: "rc-sem",
        name: "Semester",
        type: "select",
        options: ["3rd Sem", "5th Sem", "7th Sem"],
      },
      {
        id: "rc-subj",
        name: "Backlog / Recta Subject",
        type: "select",
        options: [
          "MA201 - Mathematics III",
          "CS221 - Computer Networks",
          "CY201 - Green Chemistry",
        ],
      },
      {
        id: "rc-batch",
        name: "Allocated Batch",
        type: "select",
        options: ["Recta Batch A", "Recta Batch B"],
      },
      { id: "rc-room", name: "Hall / Room", type: "text" },
      { id: "rc-cleared", name: "Fee Registered", type: "checkbox" },
    ],
    rows: [
      {
        id: "rr-1",
        cells: {
          "rc-roll": "2501020003",
          "rc-name": "Rohan Verma",
          "rc-branch": "CSE",
          "rc-sem": "3rd Sem",
          "rc-subj": "CS221 - Computer Networks",
          "rc-batch": "Recta Batch A",
          "rc-room": "ME-204",
          "rc-cleared": true,
        },
      },
      {
        id: "rr-2",
        cells: {
          "rc-roll": "2501020042",
          "rc-name": "Ananya Das",
          "rc-branch": "CSE",
          "rc-sem": "3rd Sem",
          "rc-subj": "CS221 - Computer Networks",
          "rc-batch": "Recta Batch A",
          "rc-room": "ME-204",
          "rc-cleared": true,
        },
      },
      {
        id: "rr-3",
        cells: {
          "rc-roll": "2301020102",
          "rc-name": "Saurabh Tiwari",
          "rc-branch": "CSE",
          "rc-sem": "5th Sem",
          "rc-subj": "MA201 - Mathematics III",
          "rc-batch": "Recta Batch B",
          "rc-room": "BS-002",
          "rc-cleared": true,
        },
      },
      {
        id: "rr-4",
        cells: {
          "rc-roll": "2301040012",
          "rc-name": "Megha Kulkarni",
          "rc-branch": "ECE",
          "rc-sem": "5th Sem",
          "rc-subj": "MA201 - Mathematics III",
          "rc-batch": "Recta Batch B",
          "rc-room": "BS-002",
          "rc-cleared": false,
        },
      },
    ],
  },
];

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function safeFilename(s: string, ext: string): string {
  const base = (s || "university_sheet")
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "");
  return `${base.slice(0, 60) || "university_sheet"}.${ext}`;
}

export function AirtableStudentStudio({
  notices,
  onSendToSittingArrangement,
}: {
  notices: { id: string; title: string; status: string }[];
  onSendToSittingArrangement?: (rows: SittingRow[]) => void;
}) {
  const { toast } = useToast();

  // Multi-table state (like Airtable tabs)
  const [sheets, setSheets] =
    React.useState<AirtableTableSheet[]>(DEFAULT_SHEETS);
  const [activeSheetId, setActiveSheetId] = React.useState<string>(
    DEFAULT_SHEETS[0].id
  );

  const activeSheet = React.useMemo(
    () => sheets.find((s) => s.id === activeSheetId) || sheets[0],
    [sheets, activeSheetId]
  );

  const updateActiveSheet = React.useCallback(
    (
      updater: (prev: AirtableTableSheet) => AirtableTableSheet,
      allowInReadOnly = false
    ) => {
      if (activeSheet.myAccess === "VIEW" && !allowInReadOnly) {
        toast({
          title: "Read-Only Table",
          description:
            "Your department has View-Only permission on this shared table. Ask the owning department for Edit access to modify cells.",
          variant: "destructive",
        });
        return;
      }
      setSheets((prev) =>
        prev.map((s) => (s.id === activeSheet.id ? updater(s) : s))
      );
      if (!allowInReadOnly && activeSheet.sharedTableId) {
        setDirtyLocalVersion((v) => v + 1);
      }
    },
    [activeSheet.id, activeSheet.myAccess, activeSheet.sharedTableId, toast]
  );

  // View state
  const [activeView, setActiveView] = React.useState<
    "GRID" | "KANBAN" | "CHARTS"
  >("GRID");

  // Filter state (works on ANY column)
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterColId, setFilterColId] = React.useState<string>("ALL");
  const [filterOp, setFilterOp] = React.useState<
    "contains" | "equals" | "not_equals" | "gt" | "lt"
  >("contains");
  const [filterVal, setFilterVal] = React.useState("");

  // Selected rows for bulk actions
  const [selectedRowIds, setSelectedRowIds] = React.useState<Set<string>>(
    new Set()
  );
  const [collapsedGroups, setCollapsedGroups] = React.useState<
    Record<string, boolean>
  >({});

  // Column Popover / Add Column Modal State
  const [editingColId, setEditingColId] = React.useState<string | null>(null);
  const [showAddColModal, setShowAddColModal] = React.useState(false);
  const [newColName, setNewColName] = React.useState("");
  const [newColType, setNewColType] = React.useState<ColumnType>("text");
  const [newColOptions, setNewColOptions] = React.useState(
    "Option 1, Option 2, Option 3"
  );

  // Auto-Split / Auto-Group Popover Modal State
  const [showSplitModal, setShowSplitModal] = React.useState(false);
  const [splitTargetColId, setSplitTargetColId] = React.useState("");
  const [splitMode, setSplitMode] = React.useState<
    "MAX_SIZE" | "N_GROUPS" | "COMBINE_COLS"
  >("MAX_SIZE");
  const [splitNumber, setSplitNumber] = React.useState("10");
  const [splitPrefix, setSplitPrefix] = React.useState("Group ");
  const [combineCol1, setCombineCol1] = React.useState("");
  const [combineCol2, setCombineCol2] = React.useState("");

  // Bulk Fill within a Group
  const [bulkFillColId, setBulkFillColId] = React.useState<string>("");
  const [bulkFillValue, setBulkFillValue] = React.useState<
    Record<string, string>
  >({});

  // Pivot Chart Dimensions (any 2 columns!)
  const [pivotRowColId, setPivotRowColId] = React.useState<string>("");
  const [pivotColColId, setPivotColColId] = React.useState<string>("");

  // Paste Excel/CSV & Generate Roll Numbers Modals
  const [showPasteModal, setShowPasteModal] = React.useState(false);
  const [pasteText, setPasteText] = React.useState("");
  const [replaceColumnsOnPaste, setReplaceColumnsOnPaste] =
    React.useState(false);

  const [showGenModal, setShowGenModal] = React.useState(false);
  const [genStartRoll, setGenStartRoll] = React.useState("2501020001");
  const [genCount, setGenCount] = React.useState("20");
  const [genDefaults, setGenDefaults] = React.useState<Record<string, string>>(
    {}
  );

  // PDF & Notice Attachment Metadata
  const [instName, setInstName] = React.useState(
    "C.V. RAMAN GLOBAL UNIVERSITY, BHUBANESWAR"
  );
  const [signatoryTitle, setSignatoryTitle] = React.useState(
    "Program Coordinator / Head of Department"
  );
  const [issueDate, setIssueDate] = React.useState("09.11.2026");
  const [includeChartInPdf, setIncludeChartInPdf] = React.useState(true);
  const [showAttachModal, setShowAttachModal] = React.useState(false);
  const [selectedNoticeId, setSelectedNoticeId] = React.useState(
    notices[0]?.id || ""
  );
  const [busy, setBusy] = React.useState(false);

  // Inter-Department Sharing & Live Collaboration State
  const [allUnits, setAllUnits] = React.useState<
    { id: string; code: string; name: string; type: string }[]
  >([]);
  const [myUnits, setMyUnits] = React.useState<
    { unitId: string; code: string; name: string; role: string }[]
  >([]);
  const [showShareModal, setShowShareModal] = React.useState(false);
  const [showHistoryModal, setShowHistoryModal] = React.useState(false);
  const [shareOwnerUnitId, setShareOwnerUnitId] = React.useState<string>("");
  const [shareInstitutionWide, setShareInstitutionWide] = React.useState(false);
  const [unitAccessMap, setUnitAccessMap] = React.useState<
    Record<string, "NONE" | "VIEW" | "EDIT">
  >({});
  const [editSummaryInput, setEditSummaryInput] = React.useState("");
  const [autoSyncLive, setAutoSyncLive] = React.useState(true);
  const [syncingLive, setSyncingLive] = React.useState(false);
  const [dirtyLocalVersion, setDirtyLocalVersion] = React.useState(0);

  const isReadOnly = activeSheet.myAccess === "VIEW";

  const fetchSharedTables = React.useCallback(async () => {
    try {
      const res = await fetch("/api/forms/tables");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.allUnits)) setAllUnits(data.allUnits);
      if (Array.isArray(data.myUnits)) {
        setMyUnits(data.myUnits);
        if (data.myUnits[0]?.unitId) {
          setShareOwnerUnitId((prev) => prev || data.myUnits[0].unitId);
        }
      }
      if (Array.isArray(data.tables) && data.tables.length > 0) {
        const mappedShared: AirtableTableSheet[] = data.tables.map(
          (t: {
            id: string;
            title: string;
            subtitle: string | null;
            columns: DynamicAirtableColumn[];
            rows: AirtableRow[];
            groupByColId: string;
            subGroupByColId: string;
            sortColId: string;
            sortDir: "asc" | "desc";
            myAccess: "OWNER" | "EDIT" | "VIEW";
            ownerUnit: { id: string; code: string; name: string } | null;
            version: number;
            lastEditedByName: string | null;
            lastEditedUnitCode: string | null;
            updatedAt: string;
            isInstitutionWide: boolean;
            shares: SharedUnitPermission[];
            editLogs: SharedTableEditLog[];
          }) => ({
            id: `shared-${t.id}`,
            sharedTableId: t.id,
            name: t.title,
            subtitle: t.subtitle || "",
            columns: Array.isArray(t.columns) ? t.columns : [],
            rows: Array.isArray(t.rows) ? t.rows : [],
            groupByColId: t.groupByColId || "",
            subGroupByColId: t.subGroupByColId || "",
            sortColId: t.sortColId || "",
            sortDir: t.sortDir === "desc" ? "desc" : "asc",
            myAccess: t.myAccess,
            ownerUnit: t.ownerUnit,
            version: t.version,
            lastEditedByName: t.lastEditedByName,
            lastEditedUnitCode: t.lastEditedUnitCode,
            updatedAt: t.updatedAt,
            isInstitutionWide: t.isInstitutionWide,
            shares: t.shares,
            editLogs: t.editLogs,
          })
        );

        setSheets((prev) => {
          const localOnly = prev.filter((p) => !p.sharedTableId);
          return [...mappedShared, ...localOnly];
        });
      }
    } catch {
      // ignore offline
    }
  }, []);

  React.useEffect(() => {
    fetchSharedTables();
    // Auto-sync Branch/Course select options with the Master Institution Registry
    fetch("/api/institution")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.courses?.length) {
          const allCourseCodes: string[] = data.courses.map(
            (c: { code: string }) => c.code
          );
          setSheets((prev) =>
            prev.map((sh) => ({
              ...sh,
              columns: sh.columns.map((col) =>
                col.name.toLowerCase().includes("branch") ||
                col.name.toLowerCase().includes("course") ||
                col.name.toLowerCase().includes("program")
                  ? {
                      ...col,
                      options: Array.from(
                        new Set([...(col.options || []), ...allCourseCodes])
                      ),
                    }
                  : col
              ),
            }))
          );
        }
      })
      .catch(() => {});
  }, [fetchSharedTables]);

  // Keep pivot & bulk-fill column defaults valid when switching sheets
  React.useEffect(() => {
    const cols = activeSheet.columns;
    if (cols.length > 0) {
      if (!cols.some((c) => c.id === pivotRowColId)) {
        setPivotRowColId(cols[2]?.id || cols[0].id);
      }
      if (!cols.some((c) => c.id === pivotColColId)) {
        setPivotColColId(cols[3]?.id || cols[1]?.id || cols[0].id);
      }
      if (!cols.some((c) => c.id === bulkFillColId)) {
        setBulkFillColId(cols[cols.length - 1].id);
      }
      if (!cols.some((c) => c.id === splitTargetColId)) {
        const groupCol =
          cols.find((c) => c.name.toLowerCase().includes("group")) ||
          cols.find((c) => c.name.toLowerCase().includes("batch")) ||
          cols[cols.length - 1];
        setSplitTargetColId(groupCol.id);
      }
    }
  }, [
    activeSheet,
    pivotRowColId,
    pivotColColId,
    bulkFillColId,
    splitTargetColId,
  ]);

  // ---------------------------------------------------------------------------
  // 1. COLUMN OPERATIONS (Add, Rename, Change Type, Move, Delete)
  // ---------------------------------------------------------------------------
  const handleAddColumn = (preset?: {
    name: string;
    type: ColumnType;
    options?: string[];
  }) => {
    const name = (preset ? preset.name : newColName).trim();
    if (!name) return;
    const type = preset ? preset.type : newColType;
    const options = preset?.options
      ? preset.options
      : type === "select"
        ? newColOptions
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;

    const colId = `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveSheet((prev) => ({
      ...prev,
      columns: [...prev.columns, { id: colId, name, type, options }],
      rows: prev.rows.map((r) => ({
        ...r,
        cells: {
          ...r.cells,
          [colId]:
            type === "checkbox"
              ? false
              : type === "number"
                ? 0
                : options?.[0] || "",
        },
      })),
    }));
    setNewColName("");
    setShowAddColModal(false);
    toast({ title: `Added column "${name}"` });
  };

  const handleUpdateColumn = (
    colId: string,
    patch: Partial<DynamicAirtableColumn>
  ) => {
    updateActiveSheet((prev) => ({
      ...prev,
      columns: prev.columns.map((c) =>
        c.id === colId ? { ...c, ...patch } : c
      ),
    }));
  };

  const handleMoveColumn = (colId: string, dir: -1 | 1) => {
    updateActiveSheet((prev) => {
      const idx = prev.columns.findIndex((c) => c.id === colId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.columns.length)
        return prev;
      const nextCols = [...prev.columns];
      const [moved] = nextCols.splice(idx, 1);
      nextCols.splice(targetIdx, 0, moved);
      return { ...prev, columns: nextCols };
    });
  };

  const handleDeleteColumn = (colId: string) => {
    if (activeSheet.columns.length <= 1) {
      toast({
        title: "A table must have at least one column",
        variant: "destructive",
      });
      return;
    }
    updateActiveSheet((prev) => ({
      ...prev,
      columns: prev.columns.filter((c) => c.id !== colId),
      groupByColId: prev.groupByColId === colId ? "" : prev.groupByColId,
      subGroupByColId:
        prev.subGroupByColId === colId ? "" : prev.subGroupByColId,
      sortColId: prev.sortColId === colId ? "" : prev.sortColId,
    }));
    setEditingColId(null);
  };

  // ---------------------------------------------------------------------------
  // 2. ROW & CELL OPERATIONS (Edit Cell, Add Row, Duplicate, Move, Delete)
  // ---------------------------------------------------------------------------
  const handleCellChange = (
    rowId: string,
    colId: string,
    value: string | number | boolean
  ) => {
    updateActiveSheet((prev) => {
      // If it's a select column and user typed a new option, add it to options
      const col = prev.columns.find((c) => c.id === colId);
      let nextCols = prev.columns;
      if (
        col &&
        col.type === "select" &&
        typeof value === "string" &&
        value.trim() !== "" &&
        !(col.options || []).includes(value.trim())
      ) {
        nextCols = prev.columns.map((c) =>
          c.id === colId
            ? { ...c, options: [...(c.options || []), value.trim()] }
            : c
        );
      }

      return {
        ...prev,
        columns: nextCols,
        rows: prev.rows.map((r) =>
          r.id === rowId
            ? { ...r, cells: { ...r.cells, [colId]: value } }
            : r
        ),
      };
    });
  };

  const handleAddRow = (prefillCells?: Record<string, string | number | boolean>) => {
    const newId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaultCells: Record<string, string | number | boolean> = {};
    for (const col of activeSheet.columns) {
      defaultCells[col.id] =
        col.type === "checkbox"
          ? false
          : col.type === "number"
            ? 0
            : "";
    }
    updateActiveSheet((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        {
          id: newId,
          cells: { ...defaultCells, ...(prefillCells || {}) },
        },
      ],
    }));
  };

  const handleDuplicateRow = (rowId: string) => {
    updateActiveSheet((prev) => {
      const idx = prev.rows.findIndex((r) => r.id === rowId);
      if (idx < 0) return prev;
      const copy: AirtableRow = {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        cells: { ...prev.rows[idx].cells },
      };
      const next = [...prev.rows];
      next.splice(idx + 1, 0, copy);
      return { ...prev, rows: next };
    });
  };

  const handleMoveRow = (rowId: string, dir: -1 | 1) => {
    updateActiveSheet((prev) => {
      const idx = prev.rows.findIndex((r) => r.id === rowId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.rows.length) return prev;
      const next = [...prev.rows];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, rows: next };
    });
  };

  const handleDeleteRow = (rowId: string) => {
    updateActiveSheet((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== rowId),
    }));
  };

  const handleDeleteSelectedRows = () => {
    if (selectedRowIds.size === 0) return;
    updateActiveSheet((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => !selectedRowIds.has(r.id)),
    }));
    setSelectedRowIds(new Set());
    toast({ title: `Deleted ${selectedRowIds.size} selected row(s)` });
  };

  // ---------------------------------------------------------------------------
  // 3. FILTERING, SORTING & DYNAMIC GROUPING BY ANY COLUMN
  // ---------------------------------------------------------------------------
  const filteredAndSortedRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const fVal = filterVal.trim().toLowerCase();

    const list = activeSheet.rows.filter((r) => {
      if (q) {
        const allText = activeSheet.columns
          .map((c) => String(r.cells[c.id] ?? ""))
          .join(" ")
          .toLowerCase();
        if (!allText.includes(q)) return false;
      }

      if (filterColId !== "ALL" && fVal !== "") {
        const raw = r.cells[filterColId];
        const cellStr = String(raw ?? "").toLowerCase();
        const cellNum = parseFloat(String(raw ?? ""));
        const targetNum = parseFloat(filterVal);

        if (filterOp === "contains" && !cellStr.includes(fVal)) return false;
        if (filterOp === "equals" && cellStr !== fVal) return false;
        if (filterOp === "not_equals" && cellStr === fVal) return false;
        if (
          filterOp === "gt" &&
          !(Number.isFinite(cellNum) && Number.isFinite(targetNum) && cellNum > targetNum)
        ) {
          return false;
        }
        if (
          filterOp === "lt" &&
          !(Number.isFinite(cellNum) && Number.isFinite(targetNum) && cellNum < targetNum)
        ) {
          return false;
        }
      }
      return true;
    });

    if (activeSheet.sortColId) {
      const sCol = activeSheet.columns.find(
        (c) => c.id === activeSheet.sortColId
      );
      if (sCol) {
        list.sort((a, b) => {
          const av = a.cells[sCol.id];
          const bv = b.cells[sCol.id];
          let cmp = 0;
          if (sCol.type === "number") {
            cmp = (Number(av) || 0) - (Number(bv) || 0);
          } else {
            cmp = String(av ?? "").localeCompare(String(bv ?? ""), undefined, {
              numeric: true,
            });
          }
          return activeSheet.sortDir === "asc" ? cmp : -cmp;
        });
      }
    }

    return list;
  }, [
    activeSheet.rows,
    activeSheet.columns,
    activeSheet.sortColId,
    activeSheet.sortDir,
    searchQuery,
    filterColId,
    filterOp,
    filterVal,
  ]);

  const groupCol = React.useMemo(
    () =>
      activeSheet.columns.find((c) => c.id === activeSheet.groupByColId) || null,
    [activeSheet.columns, activeSheet.groupByColId]
  );

  const subGroupCol = React.useMemo(
    () =>
      activeSheet.columns.find((c) => c.id === activeSheet.subGroupByColId) ||
      null,
    [activeSheet.columns, activeSheet.subGroupByColId]
  );

  const buckets = React.useMemo(() => {
    if (!groupCol) {
      return [
        {
          groupKey: "__ALL__",
          groupLabel: "All Records",
          subSummary: "",
          count: filteredAndSortedRows.length,
          sharePct: 100,
          rows: filteredAndSortedRows,
        },
      ];
    }

    const map = new Map<string, AirtableRow[]>();
    for (const r of filteredAndSortedRows) {
      const raw = r.cells[groupCol.id];
      const label =
        groupCol.type === "checkbox"
          ? raw
            ? "Checked (Yes)"
            : "Unchecked (No)"
          : String(raw ?? "").trim() || "(Empty)";
      const arr = map.get(label) ?? [];
      arr.push(r);
      map.set(label, arr);
    }

    const total = Math.max(1, filteredAndSortedRows.length);
    return Array.from(map.entries()).map(([groupLabel, rows]) => {
      let subSummary = "";
      if (subGroupCol) {
        const subMap = new Map<string, number>();
        for (const r of rows) {
          const sv =
            String(r.cells[subGroupCol.id] ?? "").trim() || "(Empty)";
          subMap.set(sv, (subMap.get(sv) || 0) + 1);
        }
        subSummary = Array.from(subMap.entries())
          .map(([k, v]) => `${k}: ${v}`)
          .join(" · ");
      }
      return {
        groupKey: groupLabel,
        groupLabel,
        subSummary,
        count: rows.length,
        sharePct: (rows.length / total) * 100,
        rows,
      };
    });
  }, [filteredAndSortedRows, groupCol, subGroupCol]);

  // 2D Pivot Matrix across ANY two columns
  const pivotMatrix = React.useMemo(() => {
    const rCol =
      activeSheet.columns.find((c) => c.id === pivotRowColId) ||
      activeSheet.columns[0];
    const cCol =
      activeSheet.columns.find((c) => c.id === pivotColColId) ||
      activeSheet.columns[1] ||
      activeSheet.columns[0];

    if (!rCol || !cCol) {
      return {
        rColName: "Row",
        cColName: "Column",
        rowKeys: [] as string[],
        colKeys: [] as string[],
        counts: {} as Record<string, Record<string, number>>,
        rowTotals: {} as Record<string, number>,
        colTotals: {} as Record<string, number>,
      };
    }

    const rowKeys = Array.from(
      new Set(
        filteredAndSortedRows.map(
          (r) => String(r.cells[rCol.id] ?? "").trim() || "(Empty)"
        )
      )
    ).sort();
    const colKeys = Array.from(
      new Set(
        filteredAndSortedRows.map(
          (r) => String(r.cells[cCol.id] ?? "").trim() || "(Empty)"
        )
      )
    ).sort();

    const counts: Record<string, Record<string, number>> = {};
    const rowTotals: Record<string, number> = {};
    const colTotals: Record<string, number> = {};

    for (const rk of rowKeys) {
      counts[rk] = {};
      rowTotals[rk] = 0;
      for (const ck of colKeys) counts[rk][ck] = 0;
    }
    for (const ck of colKeys) colTotals[ck] = 0;

    for (const r of filteredAndSortedRows) {
      const rk = String(r.cells[rCol.id] ?? "").trim() || "(Empty)";
      const ck = String(r.cells[cCol.id] ?? "").trim() || "(Empty)";
      counts[rk][ck] = (counts[rk][ck] || 0) + 1;
      rowTotals[rk] = (rowTotals[rk] || 0) + 1;
      colTotals[ck] = (colTotals[ck] || 0) + 1;
    }

    return {
      rColName: rCol.name,
      cColName: cCol.name,
      rowKeys,
      colKeys,
      counts,
      rowTotals,
      colTotals,
    };
  }, [filteredAndSortedRows, activeSheet.columns, pivotRowColId, pivotColColId]);

  // ---------------------------------------------------------------------------
  // 4. SMART AUTO-GROUP / BATCH SPLITTER & BULK FILL
  // ---------------------------------------------------------------------------
  const handleRunAutoSplit = () => {
    let targetId = splitTargetColId;
    if (!targetId) return;

    const num = Math.max(1, parseInt(splitNumber, 10) || 10);
    const visibleIds = filteredAndSortedRows.map((r) => r.id);
    const idToVal = new Map<string, string>();

    visibleIds.forEach((id, idx) => {
      if (splitMode === "MAX_SIZE") {
        const gIdx = Math.floor(idx / num) + 1;
        idToVal.set(id, `${splitPrefix}${gIdx}`);
      } else if (splitMode === "N_GROUPS") {
        const gIdx =
          Math.min(
            num,
            Math.floor((idx * num) / Math.max(1, visibleIds.length)) + 1
          );
        idToVal.set(id, `${splitPrefix}${gIdx}`);
      } else if (splitMode === "COMBINE_COLS") {
        const rowObj = filteredAndSortedRows[idx];
        const v1 = String(rowObj.cells[combineCol1] ?? "").trim();
        const v2 = String(rowObj.cells[combineCol2] ?? "").trim();
        idToVal.set(id, [v1, v2].filter(Boolean).join(" · ") || "Group 1");
      }
    });

    const newOptions = Array.from(new Set(idToVal.values()));

    updateActiveSheet((prev) => ({
      ...prev,
      groupByColId: targetId,
      columns: prev.columns.map((c) =>
        c.id === targetId
          ? {
              ...c,
              type: "select",
              options: Array.from(
                new Set([...(c.options || []), ...newOptions])
              ),
            }
          : c
      ),
      rows: prev.rows.map((r) =>
        idToVal.has(r.id)
          ? { ...r, cells: { ...r.cells, [targetId]: idToVal.get(r.id)! } }
          : r
      ),
    }));

    setShowSplitModal(false);
    toast({
      title: `Assigned ${visibleIds.length} students into groups and grouped the table!`,
    });
  };

  const handleBulkFillGroup = (groupKey: string) => {
    const val = bulkFillValue[groupKey];
    if (val === undefined || !bulkFillColId) return;
    const bucket = buckets.find((b) => b.groupKey === groupKey);
    if (!bucket) return;
    const rowIdSet = new Set(bucket.rows.map((r) => r.id));

    updateActiveSheet((prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        rowIdSet.has(r.id)
          ? { ...r, cells: { ...r.cells, [bulkFillColId]: val } }
          : r
      ),
    }));
    toast({
      title: `Set "${val}" for all ${bucket.count} rows in "${bucket.groupLabel}"`,
    });
  };

  // ---------------------------------------------------------------------------
  // 5. SYNC FROM DB, GENERATE ROLL NUMBERS, PASTE EXCEL/CSV & EXPORTS
  // ---------------------------------------------------------------------------
  const handleSyncFromDb = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/forms/autofill");
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.students)) {
        throw new Error(data.error || "Could not load database students");
      }
      if (data.students.length === 0) {
        toast({
          title: "No students in database yet",
          description:
            "Click 'Generate Roll Numbers' to create a batch of student rows in 1 click.",
        });
        return;
      }

      // Map DB fields into current sheet columns by name matching
      updateActiveSheet((prev) => {
        const findCol = (keywords: string[]) =>
          prev.columns.find((c) =>
            keywords.some((k) => c.name.toLowerCase().includes(k))
          )?.id;

        const cRoll = findCol(["roll", "reg", "id"]) || prev.columns[0]?.id;
        const cName = findCol(["name", "student"]) || prev.columns[1]?.id;
        const cBranch = findCol(["branch", "dept", "program"]);
        const cSem = findCol(["sem"]);
        const cSec = findCol(["sec"]);
        const cCat = findCol(["cat", "status", "recta", "track"]);
        const cGroup = findCol(["group", "batch"]);
        const cAtt = findCol(["att"]);

        const newRows: AirtableRow[] = data.students.map(
          (st: {
            rollNo: string;
            name: string;
            branch: string;
            semester: string;
            section: string;
            attendancePct: number;
            customGroup: string;
          }, idx: number) => {
            const cells: Record<string, string | number | boolean> = {};
            if (cRoll) cells[cRoll] = st.rollNo;
            if (cName) cells[cName] = st.name;
            if (cBranch) cells[cBranch] = st.branch;
            if (cSem) cells[cSem] = `${st.semester}th Sem`;
            if (cSec) cells[cSec] = `Sec ${st.section}`;
            if (cCat)
              cells[cCat] =
                st.attendancePct < 75 ? "Recta / Backlog" : "Regular";
            if (cGroup) cells[cGroup] = st.customGroup || `Group ${(idx % 4) + 1}`;
            if (cAtt) cells[cAtt] = st.attendancePct;
            return {
              id: `db-${Date.now()}-${idx}`,
              cells,
            };
          }
        );

        return { ...prev, rows: newRows };
      });

      toast({
        title: `Loaded ${data.students.length} students from CampusSync database`,
      });
    } catch (err) {
      toast({
        title: "Database sync failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRolls = () => {
    const count = Math.min(200, Math.max(1, parseInt(genCount, 10) || 15));
    const match = genStartRoll.match(/^(.*?)(\d+)$/);
    const rollCol =
      activeSheet.columns.find((c) =>
        c.name.toLowerCase().includes("roll")
      ) || activeSheet.columns[0];
    const nameCol =
      activeSheet.columns.find((c) =>
        c.name.toLowerCase().includes("name")
      ) || activeSheet.columns[1];

    const created: AirtableRow[] = [];
    for (let i = 0; i < count; i++) {
      let roll = `${genStartRoll}-${i + 1}`;
      if (match) {
        roll = `${match[1]}${String(parseInt(match[2], 10) + i).padStart(
          match[2].length,
          "0"
        )}`;
      }
      const cells: Record<string, string | number | boolean> = {};
      for (const col of activeSheet.columns) {
        cells[col.id] =
          genDefaults[col.id] !== undefined
            ? genDefaults[col.id]
            : col.type === "checkbox"
              ? true
              : col.type === "number"
                ? 85
                : col.options?.[0] || "";
      }
      if (rollCol) cells[rollCol.id] = roll;
      if (nameCol && !genDefaults[nameCol.id]) {
        cells[nameCol.id] = `Student ${i + 1}`;
      }
      created.push({
        id: `gen-${Date.now()}-${i}`,
        cells,
      });
    }

    updateActiveSheet((prev) => ({
      ...prev,
      rows: [...prev.rows, ...created],
    }));
    setShowGenModal(false);
    toast({ title: `Added ${created.length} generated rows` });
  };

  const handlePasteFromSpreadsheet = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const splitRow = (line: string) =>
      line.includes("\t")
        ? line.split("\t").map((c) => c.trim())
        : line.split(",").map((c) => c.replace(/^"|"$/g, "").trim());

    const firstRow = splitRow(lines[0]);

    if (replaceColumnsOnPaste && lines.length >= 2) {
      const newCols: DynamicAirtableColumn[] = firstRow.map((h, i) => ({
        id: `pcol-${Date.now()}-${i}`,
        name: h || `Column ${i + 1}`,
        type: "text",
      }));
      const newRows: AirtableRow[] = lines.slice(1).map((line, rIdx) => {
        const vals = splitRow(line);
        const cells: Record<string, string | number | boolean> = {};
        newCols.forEach((c, cIdx) => {
          cells[c.id] = vals[cIdx] ?? "";
        });
        return { id: `prow-${Date.now()}-${rIdx}`, cells };
      });
      updateActiveSheet((prev) => ({
        ...prev,
        columns: newCols,
        rows: newRows,
        groupByColId: "",
        subGroupByColId: "",
      }));
      toast({
        title: `Created ${newCols.length} columns and imported ${newRows.length} rows!`,
      });
    } else {
      const startIdx =
        firstRow[0]?.toLowerCase() ===
        activeSheet.columns[0]?.name.toLowerCase()
          ? 1
          : 0;
      const newRows: AirtableRow[] = lines.slice(startIdx).map((line, rIdx) => {
        const vals = splitRow(line);
        const cells: Record<string, string | number | boolean> = {};
        activeSheet.columns.forEach((c, cIdx) => {
          cells[c.id] = vals[cIdx] ?? "";
        });
        return { id: `prow-${Date.now()}-${rIdx}`, cells };
      });
      updateActiveSheet((prev) => ({
        ...prev,
        rows: [...prev.rows, ...newRows],
      }));
      toast({ title: `Appended ${newRows.length} pasted rows` });
    }

    setPasteText("");
    setShowPasteModal(false);
  };

  const buildCsvText = (): string => {
    const headers = [
      ...(groupCol ? [`Group (${groupCol.name})`] : []),
      ...activeSheet.columns.map((c) => c.name),
    ];
    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const b of buckets) {
      for (const r of b.rows) {
        const vals = [
          ...(groupCol ? [b.groupLabel] : []),
          ...activeSheet.columns.map((c) => r.cells[c.id] ?? ""),
        ];
        lines.push(vals.map(escapeCsvCell).join(","));
      }
    }
    return lines.join("\n");
  };

  const handleDownloadCsv = () => {
    const csv = buildCsvText();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeFilename(activeSheet.name, "csv");
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildPdfBlob = async (): Promise<Blob> => {
    const [{ pdf }, { DynamicAirtablePdfDocument }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/lib/form-pdf"),
    ]);
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const pdfBuckets: DynamicAirtableGroupBucket[] = buckets.map((b) => ({
      groupLabel: b.groupLabel,
      count: b.count,
      sharePct: b.sharePct,
      rows: b.rows.map((r) => r.cells),
    }));

    const doc = (
      <DynamicAirtablePdfDocument
        institutionName={instName}
        sheetTitle={activeSheet.name}
        sheetSubtitle={activeSheet.subtitle}
        groupByColumnName={groupCol ? groupCol.name : "None (All Rows)"}
        issueDate={issueDate}
        includeChart={includeChartInPdf}
        columns={activeSheet.columns}
        buckets={pdfBuckets}
        signatoryTitle={signatoryTitle}
        signatureSrc={`${origin}${SIGNATURE_SRC}`}
      />
    );
    return await pdf(doc).toBlob();
  };

  const handleDownloadPdf = async () => {
    setBusy(true);
    try {
      const blob = await buildPdfBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = safeFilename(activeSheet.name, "pdf");
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Downloaded PDF Table & Group Chart" });
    } catch (err) {
      toast({
        title: "PDF generation failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAttachToNotice = async () => {
    if (!selectedNoticeId) return;
    setBusy(true);
    try {
      const pdfBlob = await buildPdfBlob();
      const csvText = buildCsvText();
      const pdfFile = new File(
        [pdfBlob],
        safeFilename(activeSheet.name, "pdf"),
        { type: "application/pdf" }
      );
      const csvFile = new File(
        [new Blob([csvText], { type: "text/csv;charset=utf-8" })],
        safeFilename(activeSheet.name, "csv"),
        { type: "text/csv" }
      );
      const fd = new FormData();
      fd.append("files", pdfFile);
      fd.append("files", csvFile);

      const res = await fetch(`/api/notices/${selectedNoticeId}/attachments`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error("Failed to attach files");
      toast({
        title: "Attached PDF & CSV Spreadsheet to Notice!",
      });
      setShowAttachModal(false);
    } catch (err) {
      toast({
        title: "Attach failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendToSittingSheet = () => {
    if (!onSendToSittingArrangement) return;
    const rollCol =
      activeSheet.columns.find((c) =>
        c.name.toLowerCase().includes("roll")
      ) || activeSheet.columns[0];
    const branchCol = activeSheet.columns.find((c) =>
      c.name.toLowerCase().includes("branch")
    );
    const roomCol = activeSheet.columns.find(
      (c) =>
        c.name.toLowerCase().includes("room") ||
        c.name.toLowerCase().includes("venue") ||
        c.name.toLowerCase().includes("hall")
    );
    const subjCol = activeSheet.columns.find(
      (c) =>
        c.name.toLowerCase().includes("subj") ||
        c.name.toLowerCase().includes("cat")
    );

    const rows: SittingRow[] = buckets.map((b, idx) => {
      const rolls = b.rows
        .map((r) => String(r.cells[rollCol.id] ?? "").trim())
        .filter(Boolean)
        .sort();
      const first = b.rows[0]?.cells || {};
      return {
        roomNo:
          (roomCol ? String(first[roomCol.id] ?? "") : "") ||
          `NB-${101 + idx}`,
        program:
          (branchCol ? String(first[branchCol.id] ?? "") : "") || b.groupLabel,
        subject:
          (subjCol ? String(first[subjCol.id] ?? "") : "") ||
          `${activeSheet.name} (${b.groupLabel})`,
        code: `GRP-${idx + 1}`,
        fromRoll: rolls[0] || "—",
        toRoll: rolls[rolls.length - 1] || "—",
        count: b.count,
      };
    });
    onSendToSittingArrangement(rows);
  };

  const handleCreateNewBlankSheet = () => {
    const newSheet: AirtableTableSheet = {
      id: `sheet-${Date.now()}`,
      name: `Custom Sheet ${sheets.length + 1}`,
      subtitle: "Custom University Data Table",
      groupByColId: "c-group",
      subGroupByColId: "",
      sortColId: "c-roll",
      sortDir: "asc",
      columns: [
        { id: "c-roll", name: "Roll No", type: "text" },
        { id: "c-name", name: "Student Name", type: "text" },
        {
          id: "c-sem",
          name: "Semester",
          type: "select",
          options: ["1st Sem", "3rd Sem", "5th Sem", "7th Sem"],
        },
        {
          id: "c-sec",
          name: "Section",
          type: "select",
          options: ["Sec A", "Sec B", "Sec C"],
        },
        {
          id: "c-group",
          name: "Group / Batch",
          type: "select",
          options: ["Group 1", "Group 2", "Group 3"],
        },
      ],
      rows: [
        {
          id: `r-${Date.now()}-1`,
          cells: {
            "c-roll": "2501020001",
            "c-name": "Student 1",
            "c-sem": "3rd Sem",
            "c-sec": "Sec A",
            "c-group": "Group 1",
          },
        },
        {
          id: `r-${Date.now()}-2`,
          cells: {
            "c-roll": "2501020002",
            "c-name": "Student 2",
            "c-sem": "3rd Sem",
            "c-sec": "Sec A",
            "c-group": "Group 1",
          },
        },
      ],
    };
    setSheets((prev) => [...prev, newSheet]);
    setActiveSheetId(newSheet.id);
  };

  // ---------------------------------------------------------------------------
  // 6. INTER-DEPARTMENT PUBLISHING, PERMISSIONS & LIVE COLLABORATION SYNC
  // ---------------------------------------------------------------------------
  const handleOpenShareModal = () => {
    const map: Record<string, "NONE" | "VIEW" | "EDIT"> = {};
    for (const u of allUnits) {
      map[u.id] = "NONE";
    }
    if (activeSheet.shares) {
      for (const s of activeSheet.shares) {
        map[s.unitId] = s.accessLevel;
      }
    }
    setUnitAccessMap(map);
    setShareInstitutionWide(Boolean(activeSheet.isInstitutionWide));
    if (activeSheet.ownerUnit?.id) {
      setShareOwnerUnitId(activeSheet.ownerUnit.id);
    } else if (myUnits[0]?.unitId) {
      setShareOwnerUnitId(myUnits[0].unitId);
    }
    setShowShareModal(true);
  };

  const handlePublishOrUpdatePermissions = async () => {
    setBusy(true);
    try {
      const sharesPayload = Object.entries(unitAccessMap)
        .filter(([, level]) => level === "VIEW" || level === "EDIT")
        .map(([unitId, accessLevel]) => ({ unitId, accessLevel }));

      if (!activeSheet.sharedTableId) {
        // Publish new shared table
        const res = await fetch("/api/forms/tables", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: activeSheet.name,
            subtitle: activeSheet.subtitle,
            ownerUnitId: shareOwnerUnitId || null,
            isInstitutionWide: shareInstitutionWide,
            columns: activeSheet.columns,
            rows: activeSheet.rows,
            groupByColId: activeSheet.groupByColId,
            subGroupByColId: activeSheet.subGroupByColId,
            sortColId: activeSheet.sortColId,
            sortDir: activeSheet.sortDir,
            shares: sharesPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to publish table");
        toast({
          title: "Published Table to Selected Departments!",
          description:
            "Selected departments have been notified and can now view or collaborate according to their access level.",
        });
        setShowShareModal(false);
        await fetchSharedTables();
        setActiveSheetId(`shared-${data.table.id}`);
      } else {
        // Update existing shared table & permissions
        const res = await fetch(
          `/api/forms/tables/${activeSheet.sharedTableId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: activeSheet.name,
              subtitle: activeSheet.subtitle,
              isInstitutionWide: shareInstitutionWide,
              columns: activeSheet.columns,
              rows: activeSheet.rows,
              groupByColId: activeSheet.groupByColId,
              subGroupByColId: activeSheet.subGroupByColId,
              sortColId: activeSheet.sortColId,
              sortDir: activeSheet.sortDir,
              shares: sharesPayload,
              editSummary:
                editSummaryInput.trim() ||
                "Updated department access permissions & synced table",
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update table");
        toast({ title: "Updated Department Access Permissions & Synced Table!" });
        setShowShareModal(false);
        await fetchSharedTables();
      }
    } catch (err) {
      toast({
        title: "Sharing failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncSharedEdits = React.useCallback(
    async (silent = false) => {
      if (!activeSheet.sharedTableId || activeSheet.myAccess === "VIEW") return;
      setSyncingLive(true);
      try {
        const res = await fetch(
          `/api/forms/tables/${activeSheet.sharedTableId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: activeSheet.name,
              subtitle: activeSheet.subtitle,
              columns: activeSheet.columns,
              rows: activeSheet.rows,
              groupByColId: activeSheet.groupByColId,
              subGroupByColId: activeSheet.subGroupByColId,
              sortColId: activeSheet.sortColId,
              sortDir: activeSheet.sortDir,
              editSummary:
                editSummaryInput.trim() ||
                `Collaborative edit (${activeSheet.rows.length} rows)`,
            }),
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          if (!silent) {
            toast({
              title: "Could not sync edits",
              description: err.error || "Check your department permissions",
              variant: "destructive",
            });
          }
          return;
        }
        const data = await res.json();
        if (data.table) {
          setSheets((prev) =>
            prev.map((s) =>
              s.id === activeSheet.id
                ? {
                    ...s,
                    version: data.table.version,
                    lastEditedByName: data.table.lastEditedByName,
                    lastEditedUnitCode: data.table.lastEditedUnitCode,
                    updatedAt: data.table.updatedAt,
                    editLogs: data.table.editLogs || s.editLogs,
                  }
                : s
            )
          );
          if (!silent) {
            toast({
              title: `Synced v${data.table.version} across all shared departments`,
            });
          }
        }
      } finally {
        setSyncingLive(false);
      }
    },
    [
      activeSheet.id,
      activeSheet.sharedTableId,
      activeSheet.myAccess,
      activeSheet.name,
      activeSheet.subtitle,
      activeSheet.columns,
      activeSheet.rows,
      activeSheet.groupByColId,
      activeSheet.subGroupByColId,
      activeSheet.sortColId,
      activeSheet.sortDir,
      editSummaryInput,
      toast,
    ]
  );

  // Auto-sync debounced local edits when autoSyncLive is enabled
  React.useEffect(() => {
    if (
      !autoSyncLive ||
      !activeSheet.sharedTableId ||
      activeSheet.myAccess === "VIEW" ||
      dirtyLocalVersion === 0
    ) {
      return;
    }
    const timer = setTimeout(() => {
      handleSyncSharedEdits(true);
    }, 1600);
    return () => clearTimeout(timer);
  }, [
    dirtyLocalVersion,
    autoSyncLive,
    activeSheet.sharedTableId,
    activeSheet.myAccess,
    handleSyncSharedEdits,
  ]);

  // Live Real-Time Polling + Pusher Subscription for Shared Tables
  const pullLatestRemoteVersion = React.useCallback(async () => {
    if (!activeSheet.sharedTableId) return;
    try {
      const res = await fetch(`/api/forms/tables/${activeSheet.sharedTableId}`);
      if (!res.ok) return;
      const data = await res.json();
      const remote = data.table;
      if (remote && remote.version > (activeSheet.version || 0)) {
        setSheets((prev) =>
          prev.map((s) =>
            s.sharedTableId === remote.id
              ? {
                  ...s,
                  name: remote.title,
                  subtitle: remote.subtitle || "",
                  columns: Array.isArray(remote.columns)
                    ? remote.columns
                    : s.columns,
                  rows: Array.isArray(remote.rows) ? remote.rows : s.rows,
                  groupByColId: remote.groupByColId || "",
                  subGroupByColId: remote.subGroupByColId || "",
                  sortColId: remote.sortColId || "",
                  sortDir: remote.sortDir === "desc" ? "desc" : "asc",
                  version: remote.version,
                  lastEditedByName: remote.lastEditedByName,
                  lastEditedUnitCode: remote.lastEditedUnitCode,
                  updatedAt: remote.updatedAt,
                  myAccess: remote.myAccess,
                  shares: remote.shares,
                  editLogs: remote.editLogs,
                }
              : s
          )
        );
        toast({
          title: `Live Update (v${remote.version}) from ${
            remote.lastEditedUnitCode || "Collaborating Dept"
          }`,
          description: `${
            remote.lastEditedByName || "A collaborator"
          } updated this shared table.`,
        });
      }
    } catch {
      // ignore
    }
  }, [activeSheet.sharedTableId, activeSheet.version, toast]);

  React.useEffect(() => {
    if (!activeSheet.sharedTableId) return;
    const interval = setInterval(pullLatestRemoteVersion, 4500);
    const pusher = getPusherClient();
    const channelName = realtimeChannels.sharedTable(activeSheet.sharedTableId);
    const channel = pusher?.subscribe(channelName);
    channel?.bind("table-updated", () => {
      pullLatestRemoteVersion();
    });
    return () => {
      clearInterval(interval);
      if (pusher) pusher.unsubscribe(channelName);
    };
  }, [activeSheet.sharedTableId, pullLatestRemoteVersion]);

  const editingColumn = React.useMemo(
    () => activeSheet.columns.find((c) => c.id === editingColId) || null,
    [activeSheet.columns, editingColId]
  );

  return (
    <div className="space-y-4">
      {/* ====================================================================
          1. AIRTABLE BASE TABS BAR (Switch Sheets or + Add New Blank Sheet)
         ==================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b bg-slate-900 px-3 pt-2 text-white">
        <div className="flex flex-wrap items-center gap-1">
          {sheets.map((s) => {
            const active = s.id === activeSheet.id;
            return (
              <div
                key={s.id}
                onClick={() => setActiveSheetId(s.id)}
                className={`group flex cursor-pointer items-center gap-2 rounded-t-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-background text-foreground shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {s.sharedTableId ? (
                  s.myAccess === "VIEW" ? (
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5 text-emerald-500" />
                  )
                ) : (
                  <Table2 className="h-3.5 w-3.5 text-indigo-500" />
                )}
                <span>{s.name}</span>
                {s.sharedTableId && (
                  <span
                    className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${
                      s.myAccess === "OWNER"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : s.myAccess === "EDIT"
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-amber-500/20 text-amber-400"
                    }`}
                  >
                    {s.myAccess === "OWNER"
                      ? `Owner (${s.ownerUnit?.code || "Dept"})`
                      : s.myAccess === "EDIT"
                        ? `Can Edit (${s.ownerUnit?.code || "Shared"})`
                        : `View Only (${s.ownerUnit?.code || "Shared"})`}
                  </span>
                )}
                {sheets.length > 1 && active && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rem = sheets.filter((x) => x.id !== s.id);
                      setSheets(rem);
                      setActiveSheetId(rem[0].id);
                    }}
                    className="ml-1 rounded p-0.5 text-muted-foreground hover:bg-red-100 hover:text-red-600"
                    title="Delete this sheet tab"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleCreateNewBlankSheet}
            className="flex items-center gap-1 rounded-t-lg px-3 py-2 text-xs font-semibold text-indigo-300 hover:bg-slate-800 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            New Blank Sheet
          </button>
        </div>

        <div className="flex items-center gap-1.5 pb-1.5">
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2.5 text-xs"
            onClick={handleSyncFromDb}
            disabled={busy}
          >
            <Database className="mr-1 h-3 w-3 text-indigo-600" />
            Load DB Students
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2.5 text-xs"
            onClick={() => setShowGenModal(true)}
          >
            <Sparkles className="mr-1 h-3 w-3 text-amber-600" />
            + Generate Rolls
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2.5 text-xs"
            onClick={() => setShowPasteModal(true)}
          >
            <Upload className="mr-1 h-3 w-3 text-emerald-600" />
            Paste Excel/CSV
          </Button>
        </div>
      </div>

      {/* ====================================================================
          1B. INTER-DEPARTMENT PUBLISHING, ACCESS LEVEL & LIVE COLLABORATION BAR
         ==================================================================== */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
          isReadOnly
            ? "border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30"
            : activeSheet.sharedTableId
              ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20"
              : "border-indigo-200 bg-indigo-50/50 dark:border-indigo-900 dark:bg-indigo-950/20"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {activeSheet.sharedTableId ? (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold ${
                  activeSheet.myAccess === "OWNER"
                    ? "bg-emerald-600 text-white"
                    : activeSheet.myAccess === "EDIT"
                      ? "bg-blue-600 text-white"
                      : "bg-amber-600 text-white"
                }`}
              >
                {activeSheet.myAccess === "OWNER" ? (
                  <>
                    <Building2 className="h-3.5 w-3.5" />
                    Owner Department ({activeSheet.ownerUnit?.code || "Your Dept"})
                  </>
                ) : activeSheet.myAccess === "EDIT" ? (
                  <>
                    <Edit3 className="h-3.5 w-3.5" />
                    Collaborative Edit Access (Shared by{" "}
                    {activeSheet.ownerUnit?.code || "Dept"})
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Read-Only Access (Shared by{" "}
                    {activeSheet.ownerUnit?.code || "Dept"} — View &amp; Export Only)
                  </>
                )}
              </span>

              <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 font-mono text-[11px] font-semibold">
                <Radio className="h-3 w-3 animate-pulse text-emerald-600" />v
                {activeSheet.version || 1}
                {activeSheet.lastEditedByName && (
                  <span className="font-sans font-normal text-muted-foreground">
                    · Last edit by {activeSheet.lastEditedByName} (
                    {activeSheet.lastEditedUnitCode || "Staff"})
                  </span>
                )}
              </span>

              {/* Shared department chips */}
              {activeSheet.shares && activeSheet.shares.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {activeSheet.shares.slice(0, 5).map((s) => (
                    <span
                      key={s.unitId}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        s.accessLevel === "EDIT"
                          ? "border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200"
                          : "border-slate-300 bg-background text-muted-foreground"
                      }`}
                    >
                      {s.unitCode}:{" "}
                      {s.accessLevel === "EDIT" ? "✏️ Edit" : "👁️ View"}
                    </span>
                  ))}
                  {activeSheet.shares.length > 5 && (
                    <span className="text-[10px] text-muted-foreground">
                      +{activeSheet.shares.length - 5} more
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-indigo-600" />
              <span>
                <strong>Local Draft Table:</strong> Publish this table to share
                it internally with other departments (choose{" "}
                <strong>View Only</strong> or <strong>Can Edit</strong> per
                department).
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSheet.sharedTableId && !isReadOnly && (
            <>
              <label className="flex items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={autoSyncLive}
                  onChange={(e) => setAutoSyncLive(e.target.checked)}
                />
                Auto-Sync Live
              </label>

              <Button
                size="sm"
                variant="outline"
                className="h-7 bg-background text-xs font-semibold"
                onClick={() => handleSyncSharedEdits(false)}
                disabled={syncingLive}
              >
                <RefreshCw
                  className={`mr-1 h-3 w-3 ${syncingLive ? "animate-spin" : ""}`}
                />
                {syncingLive ? "Syncing…" : "Save & Sync Edits Now"}
              </Button>
            </>
          )}

          {activeSheet.sharedTableId && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 bg-background text-xs"
              onClick={() => setShowHistoryModal(true)}
            >
              <History className="mr-1 h-3.5 w-3.5 text-indigo-600" />
              Edit Log ({activeSheet.editLogs?.length || 1})
            </Button>
          )}

          {(!activeSheet.sharedTableId ||
            activeSheet.myAccess === "OWNER") && (
            <Button
              size="sm"
              className="h-7 bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700"
              onClick={handleOpenShareModal}
            >
              <Share2 className="mr-1.5 h-3.5 w-3.5" />
              {activeSheet.sharedTableId
                ? "Manage Department Access (View / Edit)"
                : "Publish & Share with Departments"}
            </Button>
          )}
        </div>
      </div>

            {/* Editable Sheet Title & Subtitle */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <Input
            value={activeSheet.name}
            onChange={(e) =>
              updateActiveSheet((p) => ({ ...p, name: e.target.value }))
            }
            className="h-8 max-w-xs font-bold text-sm"
            title="Click to rename sheet"
          />
          <Input
            value={activeSheet.subtitle}
            onChange={(e) =>
              updateActiveSheet((p) => ({ ...p, subtitle: e.target.value }))
            }
            placeholder="Sheet subtitle / description…"
            className="h-8 max-w-md text-xs text-muted-foreground"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onSendToSittingArrangement && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={handleSendToSittingSheet}
            >
              Send Groups → Sitting Sheet
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={handleDownloadCsv}
          >
            <Download className="mr-1 h-3.5 w-3.5 text-emerald-600" />
            Export CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => setShowAttachModal(true)}
          >
            <Paperclip className="mr-1 h-3.5 w-3.5" />
            Attach to Notice
          </Button>
          <Button
            size="sm"
            className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
            onClick={handleDownloadPdf}
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="mr-1 h-3.5 w-3.5" />
            )}
            Download PDF &amp; Chart
          </Button>
        </div>
      </div>

      {/* ====================================================================
          2. CLEAN AIRTABLE TOOLBAR RIBBON (Views, Group, Filter, Sort, Split)
         ==================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-2.5 shadow-sm">
        {/* View Switcher */}
        <div className="flex items-center gap-1 rounded-lg border bg-background p-1">
          <button
            type="button"
            onClick={() => setActiveView("GRID")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              activeView === "GRID"
                ? "bg-indigo-600 text-white"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Grid View
          </button>
          <button
            type="button"
            onClick={() => setActiveView("KANBAN")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              activeView === "KANBAN"
                ? "bg-indigo-600 text-white"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Kanban className="h-3.5 w-3.5" />
            Group Board
          </button>
          <button
            type="button"
            onClick={() => setActiveView("CHARTS")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              activeView === "CHARTS"
                ? "bg-indigo-600 text-white"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Charts &amp; Pivot
          </button>
        </div>

        {/* Group By Any Column */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1">
            <Layers className="h-3.5 w-3.5 text-indigo-600" />
            <span className="text-xs font-semibold">Group by:</span>
            <select
              value={activeSheet.groupByColId}
              onChange={(e) =>
                updateActiveSheet((p) => ({
                  ...p,
                  groupByColId: e.target.value,
                }), true)
              }
              className="bg-transparent text-xs font-bold text-indigo-700 focus:outline-none dark:text-indigo-300"
            >
              <option value="">None (Ungrouped List)</option>
              {activeSheet.columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sub-Group By Any Column */}
          {activeSheet.groupByColId && (
            <div className="flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1">
              <span className="text-xs text-muted-foreground">Sub-group:</span>
              <select
                value={activeSheet.subGroupByColId}
                onChange={(e) =>
                  updateActiveSheet((p) => ({
                    ...p,
                    subGroupByColId: e.target.value,
                  }), true)
                }
                className="bg-transparent text-xs font-semibold focus:outline-none"
              >
                <option value="">None</option>
                {activeSheet.columns
                  .filter((c) => c.id !== activeSheet.groupByColId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Sort By Any Column */}
          <div className="flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1">
            <ArrowUpDown className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-xs font-semibold">Sort:</span>
            <select
              value={activeSheet.sortColId}
              onChange={(e) =>
                updateActiveSheet((p) => ({ ...p, sortColId: e.target.value }), true)
              }
              className="bg-transparent text-xs font-medium focus:outline-none"
            >
              <option value="">Manual Order</option>
              {activeSheet.columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {activeSheet.sortColId && (
              <button
                type="button"
                onClick={() =>
                  updateActiveSheet((p) => ({
                    ...p,
                    sortDir: p.sortDir === "asc" ? "desc" : "asc",
                  }), true)
                }
                className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase"
              >
                {activeSheet.sortDir === "asc" ? "A→Z" : "Z→A"}
              </button>
            )}
          </div>

          {/* Auto-Split into Batches Button */}
          <Button
            size="sm"
            variant="outline"
            className="h-7 border-indigo-300 bg-indigo-50/70 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
            onClick={() => setShowSplitModal(true)}
          >
            <Wand2 className="mr-1 h-3.5 w-3.5 text-indigo-600" />
            Auto-Split Students into Groups
          </Button>

          {/* + Add Column Button */}
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs font-semibold"
            onClick={() => setShowAddColModal(true)}
          >
            <Plus className="mr-1 h-3.5 w-3.5 text-emerald-600" />
            Add Column
          </Button>
        </div>

        {/* Inline Filter & Search */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-lg border bg-background px-2 py-0.5">
            <ListFilter className="h-3.5 w-3.5 text-muted-foreground" />
            <select
              value={filterColId}
              onChange={(e) => setFilterColId(e.target.value)}
              className="bg-transparent text-xs focus:outline-none"
            >
              <option value="ALL">Filter Col…</option>
              {activeSheet.columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {filterColId !== "ALL" && (
              <>
                <select
                  value={filterOp}
                  onChange={(e) =>
                    setFilterOp(
                      e.target.value as
                        | "contains"
                        | "equals"
                        | "not_equals"
                        | "gt"
                        | "lt"
                    )
                  }
                  className="bg-transparent text-[11px] text-muted-foreground focus:outline-none"
                >
                  <option value="contains">contains</option>
                  <option value="equals">=</option>
                  <option value="not_equals">≠</option>
                  <option value="gt">&gt;</option>
                  <option value="lt">&lt;</option>
                </select>
                <input
                  value={filterVal}
                  onChange={(e) => setFilterVal(e.target.value)}
                  placeholder="value…"
                  className="w-20 bg-transparent text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setFilterColId("ALL");
                    setFilterVal("");
                  }}
                >
                  <X className="h-3 w-3 text-muted-foreground" />
                </button>
              </>
            )}
          </div>

          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any cell…"
            className="h-7 w-40 text-xs"
          />

          {selectedRowIds.size > 0 && (
            <Button
              size="sm"
              variant="destructive"
              className="h-7 px-2.5 text-xs"
              onClick={handleDeleteSelectedRows}
            >
              <Trash2 className="mr-1 h-3 w-3" />
              Delete ({selectedRowIds.size})
            </Button>
          )}
        </div>
      </div>

      {/* ====================================================================
          3. VIEW 1: TRUE AIRTABLE DYNAMIC SPREADSHEET GRID
         ==================================================================== */}
      {activeView === "GRID" && (
        <div className="space-y-4">
          {buckets.map((b, bi) => {
            const isCollapsed = Boolean(collapsedGroups[b.groupKey]);
            return (
              <div
                key={b.groupKey}
                className="overflow-hidden rounded-xl border bg-background shadow-sm"
              >
                {/* Group Header Banner (when grouped by a column) */}
                {groupCol && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({
                            ...prev,
                            [b.groupKey]: !prev[b.groupKey],
                          }))
                        }
                        className="rounded p-1 hover:bg-accent"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                        {groupCol.name}:
                      </span>
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${colorForValue(
                          b.groupLabel
                        )}`}
                      >
                        {b.groupLabel}
                      </span>
                      <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-xs font-semibold">
                        {b.count} {b.count === 1 ? "row" : "rows"} (
                        {b.sharePct.toFixed(0)}%)
                      </span>
                      {b.subSummary && (
                        <span className="rounded border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                          {subGroupCol?.name}: {b.subSummary}
                        </span>
                      )}
                    </div>

                    {/* Quick Bulk-Fill Any Column for this Group */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Bulk set
                      </span>
                      <select
                        value={bulkFillColId}
                        onChange={(e) => setBulkFillColId(e.target.value)}
                        className="h-7 rounded border bg-background px-1.5 text-xs"
                      >
                        {activeSheet.columns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        placeholder="Value for group…"
                        value={bulkFillValue[b.groupKey] || ""}
                        onChange={(e) =>
                          setBulkFillValue((prev) => ({
                            ...prev,
                            [b.groupKey]: e.target.value,
                          }))
                        }
                        className="h-7 w-28 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => handleBulkFillGroup(b.groupKey)}
                      >
                        Set All
                      </Button>
                    </div>
                  </div>
                )}

                {/* Dynamic Columns & Rows Table */}
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b bg-slate-50/80 dark:bg-slate-900/50">
                          <th className="w-10 border-r p-2 text-center">
                            <input
                              type="checkbox"
                              checked={
                                b.rows.length > 0 &&
                                b.rows.every((r) => selectedRowIds.has(r.id))
                              }
                              onChange={(e) => {
                                const next = new Set(selectedRowIds);
                                for (const r of b.rows) {
                                  if (e.target.checked) next.add(r.id);
                                  else next.delete(r.id);
                                }
                                setSelectedRowIds(next);
                              }}
                            />
                          </th>
                          <th className="w-9 border-r p-2 text-center font-mono text-[11px] text-muted-foreground">
                            #
                          </th>

                          {/* Dynamic Column Headers — Directly Editable + Settings Menu */}
                          {activeSheet.columns.map((col) => (
                            <th
                              key={col.id}
                              className="min-w-[145px] border-r p-1.5 align-middle"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex min-w-0 flex-1 items-center gap-1">
                                  {col.type === "text" && (
                                    <Type className="h-3 w-3 shrink-0 text-muted-foreground" />
                                  )}
                                  {col.type === "select" && (
                                    <ChevronDown className="h-3 w-3 shrink-0 text-indigo-600" />
                                  )}
                                  {col.type === "number" && (
                                    <Hash className="h-3 w-3 shrink-0 text-emerald-600" />
                                  )}
                                  {col.type === "checkbox" && (
                                    <CheckSquare className="h-3 w-3 shrink-0 text-amber-600" />
                                  )}
                                  {col.type === "date" && (
                                    <CalendarIcon className="h-3 w-3 shrink-0 text-rose-600" />
                                  )}
                                  <input
                                    value={col.name}
                                    onChange={(e) =>
                                      handleUpdateColumn(col.id, {
                                        name: e.target.value,
                                      })
                                    }
                                    className="w-full truncate bg-transparent font-bold text-foreground focus:rounded focus:bg-background focus:px-1 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    title="Click to rename column directly"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setEditingColId(col.id)}
                                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                                  title="Configure column type, options, order, or delete"
                                >
                                  <Settings2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </th>
                          ))}

                          {/* Airtable "+" Column Header to Add a New Column */}
                          <th className="w-28 bg-indigo-50/40 p-1.5 text-center dark:bg-indigo-950/20">
                            <button
                              type="button"
                              onClick={() => setShowAddColModal(true)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-indigo-600 hover:bg-indigo-100 dark:text-indigo-400"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Column
                            </button>
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y">
                        {b.rows.map((row, ri) => (
                          <tr
                            key={row.id}
                            className="group transition-colors hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20"
                          >
                            <td className="border-r p-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={selectedRowIds.has(row.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedRowIds);
                                  if (e.target.checked) next.add(row.id);
                                  else next.delete(row.id);
                                  setSelectedRowIds(next);
                                }}
                              />
                            </td>
                            <td className="border-r p-1.5 text-center font-mono text-[11px] text-muted-foreground">
                              {ri + 1}
                            </td>

                            {activeSheet.columns.map((col) => {
                              const val = row.cells[col.id];
                              return (
                                <td
                                  key={col.id}
                                  className="border-r p-1 align-middle"
                                >
                                  {col.type === "checkbox" ? (
                                    <div className="flex justify-center">
                                      <input
                                        type="checkbox"
                                        checked={
                                          val === true ||
                                          val === "true" ||
                                          val === "Yes"
                                        }
                                        onChange={(e) =>
                                          handleCellChange(
                                            row.id,
                                            col.id,
                                            e.target.checked
                                          )
                                        }
                                        className="h-4 w-4 accent-indigo-600"
                                      />
                                    </div>
                                  ) : col.type === "select" ? (
                                    <div className="flex items-center gap-1">
                                      <select
                                        value={String(val ?? "")}
                                        onChange={(e) => {
                                          if (e.target.value === "__CUSTOM__") {
                                            const custom = window.prompt(
                                              `Enter new option for "${col.name}":`
                                            );
                                            if (custom && custom.trim()) {
                                              handleCellChange(
                                                row.id,
                                                col.id,
                                                custom.trim()
                                              );
                                            }
                                          } else {
                                            handleCellChange(
                                              row.id,
                                              col.id,
                                              e.target.value
                                            );
                                          }
                                        }}
                                        className={`h-7 w-full cursor-pointer rounded-md border px-2 text-xs font-semibold focus:outline-none ${colorForValue(
                                          String(val ?? "")
                                        )}`}
                                      >
                                        <option value="">— Select —</option>
                                        {Array.from(
                                          new Set([
                                            ...(col.options || []),
                                            ...(val ? [String(val)] : []),
                                          ])
                                        ).map((opt) => (
                                          <option
                                            key={opt}
                                            value={opt}
                                            className="bg-background text-foreground"
                                          >
                                            {opt}
                                          </option>
                                        ))}
                                        <option
                                          value="__CUSTOM__"
                                          className="bg-background font-bold text-indigo-600"
                                        >
                                          + Type New Option…
                                        </option>
                                      </select>
                                    </div>
                                  ) : col.type === "number" ? (
                                    <input
                                      type="number"
                                      value={val !== undefined ? String(val) : ""}
                                      onChange={(e) =>
                                        handleCellChange(
                                          row.id,
                                          col.id,
                                          e.target.value === ""
                                            ? ""
                                            : Number(e.target.value)
                                        )
                                      }
                                      className="h-7 w-full rounded bg-transparent px-2 text-right font-mono text-xs focus:bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                  ) : col.type === "date" ? (
                                    <input
                                      type="date"
                                      value={String(val ?? "")}
                                      onChange={(e) =>
                                        handleCellChange(
                                          row.id,
                                          col.id,
                                          e.target.value
                                        )
                                      }
                                      className="h-7 w-full rounded bg-transparent px-2 text-xs focus:bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                  ) : (
                                    <input
                                      type="text"
                                      value={String(val ?? "")}
                                      onChange={(e) =>
                                        handleCellChange(
                                          row.id,
                                          col.id,
                                          e.target.value
                                        )
                                      }
                                      placeholder="—"
                                      className="h-7 w-full rounded bg-transparent px-2 text-xs focus:bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                  )}
                                </td>
                              );
                            })}

                            {/* Row Actions (Duplicate, Up/Down, Delete) */}
                            <td className="p-1 text-center">
                              <div className="flex items-center justify-center gap-0.5 opacity-70 group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => handleMoveRow(row.id, -1)}
                                  className="rounded p-1 hover:bg-accent"
                                  title="Move row up"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveRow(row.id, 1)}
                                  className="rounded p-1 hover:bg-accent"
                                  title="Move row down"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateRow(row.id)}
                                  className="rounded p-1 hover:bg-accent"
                                  title="Duplicate row"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRow(row.id)}
                                  className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                                  title="Delete row"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}

                        {/* Airtable "+ Add Row" Bar at Bottom of Each Group */}
                        <tr className="bg-muted/15">
                          <td
                            colSpan={activeSheet.columns.length + 3}
                            className="p-1.5"
                          >
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  handleAddRow(
                                    groupCol && b.groupLabel !== "(Empty)"
                                      ? { [groupCol.id]: b.groupLabel }
                                      : undefined
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add Row
                                {groupCol ? ` to "${b.groupLabel}"` : ""}
                              </button>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ====================================================================
          4. VIEW 2: KANBAN GROUP BOARD (Move Cards Between Groups)
         ==================================================================== */}
      {activeView === "KANBAN" && (
        <div className="space-y-3">
          {!groupCol && (
            <div className="rounded-lg border bg-amber-50 p-3 text-xs text-amber-900">
              Select a <strong>Group by</strong> column in the toolbar above
              (e.g., Semester, Section, Category, or Group/Batch) to organize
              cards into Kanban lanes.
            </div>
          )}
          <div className="flex gap-4 overflow-x-auto pb-4">
            {buckets.map((b) => (
              <div
                key={b.groupKey}
                className="flex w-80 shrink-0 flex-col rounded-xl border bg-muted/30 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span
                    className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${colorForValue(
                      b.groupLabel
                    )}`}
                  >
                    {b.groupLabel}
                  </span>
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold shadow-sm">
                    {b.count}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {b.rows.map((r) => {
                    const primaryCol = activeSheet.columns[0];
                    const secondaryCol = activeSheet.columns[1];
                    return (
                      <Card key={r.id} className="shadow-sm">
                        <CardContent className="space-y-2 p-3 text-xs">
                          <div className="flex items-start justify-between">
                            <div>
                              {primaryCol && (
                                <div className="font-mono text-[11px] font-bold text-indigo-600">
                                  {String(r.cells[primaryCol.id] ?? "")}
                                </div>
                              )}
                              {secondaryCol && (
                                <div className="font-semibold">
                                  {String(r.cells[secondaryCol.id] ?? "")}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(r.id)}
                              className="text-muted-foreground hover:text-red-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {activeSheet.columns.slice(2, 6).map((c) => {
                              const v = String(r.cells[c.id] ?? "");
                              if (!v) return null;
                              return (
                                <span
                                  key={c.id}
                                  className="rounded border bg-background px-1.5 py-0.5 text-[10px]"
                                >
                                  <span className="text-muted-foreground">
                                    {c.name}:{" "}
                                  </span>
                                  <strong>{v}</strong>
                                </span>
                              );
                            })}
                          </div>

                          {groupCol && (
                            <div className="pt-1">
                              <Label className="text-[10px] text-muted-foreground">
                                Move to {groupCol.name}:
                              </Label>
                              <Input
                                value={String(r.cells[groupCol.id] ?? "")}
                                onChange={(e) =>
                                  handleCellChange(
                                    r.id,
                                    groupCol.id,
                                    e.target.value
                                  )
                                }
                                className="mt-0.5 h-7 text-xs"
                              />
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}

                  <Button
                    size="sm"
                    variant="ghost"
                    className="w-full justify-start text-xs text-indigo-600"
                    onClick={() =>
                      handleAddRow(
                        groupCol && b.groupLabel !== "(Empty)"
                          ? { [groupCol.id]: b.groupLabel }
                          : undefined
                      )
                    }
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add Card
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================================
          5. VIEW 3: VISUAL CHARTS & 2D PIVOT SPREADSHEET MATRIX
         ==================================================================== */}
      {activeView === "CHARTS" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Visual Bar Chart by Active Group Column */}
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold">
                    Visual Distribution Chart (
                    {groupCol ? groupCol.name : "Select a Group Column"})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Live student counts and percentage share across each group.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {buckets.map((b, bi) => (
                  <div key={b.groupKey} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">
                        {bi + 1}. {b.groupLabel}
                      </span>
                      <span>
                        <strong>{b.count}</strong> records (
                        {b.sharePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{
                          width: `${Math.max(4, Math.min(100, b.sharePct))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 2D Cross-Tab Pivot Matrix across ANY Two Columns */}
          <Card>
            <CardContent className="space-y-4 p-5">
              <div>
                <h3 className="font-bold">
                  2D Cross-Tab Pivot Spreadsheet Matrix
                </h3>
                <p className="text-xs text-muted-foreground">
                  Pick any two columns from your table (e.g., Semester × Section
                  or Branch × Category) to generate a live summary matrix.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Row Column</Label>
                  <select
                    value={pivotRowColId}
                    onChange={(e) => setPivotRowColId(e.target.value)}
                    className="h-8 w-full rounded border bg-background px-2 text-xs"
                  >
                    {activeSheet.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cross-Tab Column</Label>
                  <select
                    value={pivotColColId}
                    onChange={(e) => setPivotColColId(e.target.value)}
                    className="h-8 w-full rounded border bg-background px-2 text-xs"
                  >
                    {activeSheet.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="p-2 text-left font-bold">
                        {pivotMatrix.rColName} \ {pivotMatrix.cColName}
                      </th>
                      {pivotMatrix.colKeys.map((ck) => (
                        <th key={ck} className="p-2 text-center font-bold">
                          {ck}
                        </th>
                      ))}
                      <th className="bg-indigo-50/60 p-2 text-center font-bold dark:bg-indigo-950/40">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {pivotMatrix.rowKeys.map((rk) => (
                      <tr key={rk}>
                        <td className="p-2 font-semibold">{rk}</td>
                        {pivotMatrix.colKeys.map((ck) => (
                          <td key={ck} className="p-2 text-center">
                            {pivotMatrix.counts[rk]?.[ck] || 0}
                          </td>
                        ))}
                        <td className="bg-indigo-50/30 p-2 text-center font-bold dark:bg-indigo-950/20">
                          {pivotMatrix.rowTotals[rk] || 0}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 bg-muted/40 font-bold">
                      <td className="p-2">Total</td>
                      {pivotMatrix.colKeys.map((ck) => (
                        <td key={ck} className="p-2 text-center">
                          {pivotMatrix.colTotals[ck] || 0}
                        </td>
                      ))}
                      <td className="p-2 text-center text-indigo-600">
                        {filteredAndSortedRows.length}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ====================================================================
          MODAL 1: EDIT / CONFIGURE ANY COLUMN
         ==================================================================== */}
      <Dialog
        open={editingColumn !== null}
        onOpenChange={(o) => !o && setEditingColId(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Column Settings: {editingColumn?.name}
            </DialogTitle>
            <DialogDescription>
              Rename this column, change its field type, edit dropdown tags,
              reorder it, or delete it.
            </DialogDescription>
          </DialogHeader>
          {editingColumn && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Column Name</Label>
                <Input
                  value={editingColumn.name}
                  onChange={(e) =>
                    handleUpdateColumn(editingColumn.id, {
                      name: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Field Type</Label>
                <select
                  value={editingColumn.type}
                  onChange={(e) =>
                    handleUpdateColumn(editingColumn.id, {
                      type: e.target.value as ColumnType,
                    })
                  }
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                >
                  <option value="text">Text (Roll No, Name, Room, Notes)</option>
                  <option value="select">
                    Single Select Badge (Semester, Section, Branch, Group, Recta)
                  </option>
                  <option value="number">
                    Number (Marks, Attendance %, Count)
                  </option>
                  <option value="checkbox">Checkbox (Yes / No)</option>
                  <option value="date">Date</option>
                </select>
              </div>

              {editingColumn.type === "select" && (
                <div className="space-y-1">
                  <Label className="text-xs">
                    Dropdown Options (comma-separated)
                  </Label>
                  <Input
                    value={(editingColumn.options || []).join(", ")}
                    onChange={(e) =>
                      handleUpdateColumn(editingColumn.id, {
                        options: e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="3rd Sem, 5th Sem, 7th Sem"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleMoveColumn(editingColumn.id, -1)}
                  >
                    <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                    Move Left
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleMoveColumn(editingColumn.id, 1)}
                  >
                    Move Right
                    <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateActiveSheet((p) => ({
                        ...p,
                        groupByColId: editingColumn.id,
                      }));
                      setEditingColId(null);
                    }}
                  >
                    Group by This
                  </Button>
                </div>

                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => handleDeleteColumn(editingColumn.id)}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  Delete Column
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 2: ADD NEW COLUMN (Custom or 1-Click University Preset)
         ==================================================================== */}
      <Dialog open={showAddColModal} onOpenChange={setShowAddColModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add a Column to Your Sheet</DialogTitle>
            <DialogDescription>
              Click any 1-click University Preset below, or create your own
              custom column name and type.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label className="text-xs text-muted-foreground">
                1-Click University Presets:
              </Label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {UNIVERSITY_COLUMN_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => handleAddColumn(p)}
                    className="rounded-md border bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    + {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t pt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Custom Column Name</Label>
                  <Input
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="e.g. Lab Group / Viva Panel / Bus Route"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Column Type</Label>
                  <select
                    value={newColType}
                    onChange={(e) =>
                      setNewColType(e.target.value as ColumnType)
                    }
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="text">Text</option>
                    <option value="select">Single Select (Colored Tag)</option>
                    <option value="number">Number</option>
                    <option value="checkbox">Checkbox</option>
                    <option value="date">Date</option>
                  </select>
                </div>
              </div>

              {newColType === "select" && (
                <div className="space-y-1">
                  <Label className="text-xs">
                    Select Options (comma-separated)
                  </Label>
                  <Input
                    value={newColOptions}
                    onChange={(e) => setNewColOptions(e.target.value)}
                    placeholder="Group A, Group B, Group C"
                  />
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddColModal(false)}>
              Cancel
            </Button>
            <Button onClick={() => handleAddColumn()}>Add Custom Column</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 3: AUTO-SPLIT / ARRANGE STUDENTS INTO GROUPS
         ==================================================================== */}
      <Dialog open={showSplitModal} onOpenChange={setShowSplitModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Auto-Arrange Students into Groups</DialogTitle>
            <DialogDescription>
              Automatically divide your current rows into batches or combine two
              columns (like Semester + Section) into a single Group column.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">How should we group the rows?</Label>
              <select
                value={splitMode}
                onChange={(e) =>
                  setSplitMode(
                    e.target.value as "MAX_SIZE" | "N_GROUPS" | "COMBINE_COLS"
                  )
                }
                className="h-9 w-full rounded-md border bg-background px-2.5 text-xs font-medium"
              >
                <option value="MAX_SIZE">
                  By Max Students per Group (e.g., 15 students per Lab Batch)
                </option>
                <option value="N_GROUPS">
                  Into N Equal Groups (e.g., 4 Viva Panels / Teams)
                </option>
                <option value="COMBINE_COLS">
                  Combine Two Columns (e.g., Semester + Section)
                </option>
              </select>
            </div>

            {splitMode !== "COMBINE_COLS" ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">
                    {splitMode === "MAX_SIZE"
                      ? "Students per Group"
                      : "Total Groups (N)"}
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    value={splitNumber}
                    onChange={(e) => setSplitNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Group Name Prefix</Label>
                  <Input
                    value={splitPrefix}
                    onChange={(e) => setSplitPrefix(e.target.value)}
                    placeholder="Group / Batch / Room "
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">First Column</Label>
                  <select
                    value={combineCol1}
                    onChange={(e) => setCombineCol1(e.target.value)}
                    className="h-9 w-full rounded border bg-background px-2 text-xs"
                  >
                    <option value="">Choose…</option>
                    {activeSheet.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Second Column</Label>
                  <select
                    value={combineCol2}
                    onChange={(e) => setCombineCol2(e.target.value)}
                    className="h-9 w-full rounded border bg-background px-2 text-xs"
                  >
                    <option value="">Choose…</option>
                    {activeSheet.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">
                Save Group Name into Which Column?
              </Label>
              <select
                value={splitTargetColId}
                onChange={(e) => setSplitTargetColId(e.target.value)}
                className="h-9 w-full rounded border bg-background px-2.5 text-xs font-medium"
              >
                {activeSheet.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSplitModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleRunAutoSplit}>
              Apply &amp; Group Sheet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 4: PASTE FROM EXCEL / CSV (Auto-Detect Columns or Append)
         ==================================================================== */}
      <Dialog open={showPasteModal} onOpenChange={setShowPasteModal}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Paste Data from Excel, Sheets, or CSV</DialogTitle>
            <DialogDescription>
              Paste any comma- or tab-separated rows. Check the box below if you
              want the first pasted line to replace the table&apos;s columns!
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={
              "Roll No, Student Name, Branch, Semester, Section, Group\n2501020001, Aarav Sharma, CSE, 3rd Sem, Sec A, Group 1"
            }
            className="min-h-[160px] font-mono text-xs"
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={replaceColumnsOnPaste}
              onChange={(e) => setReplaceColumnsOnPaste(e.target.checked)}
            />
            Use the first pasted line as the new Column Headers (replaces
            current columns)
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPasteModal(false)}>
              Cancel
            </Button>
            <Button onClick={handlePasteFromSpreadsheet}>Import Data</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 5: GENERATE SEQUENTIAL ROLL NUMBERS
         ==================================================================== */}
      <Dialog open={showGenModal} onOpenChange={setShowGenModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generate a Batch of Student Rows</DialogTitle>
            <DialogDescription>
              Automatically generate sequential roll numbers and pre-fill any
              columns (like Semester, Section, Branch, or Category).
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Starting Roll No</Label>
              <Input
                value={genStartRoll}
                onChange={(e) => setGenStartRoll(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">How Many Students?</Label>
              <Input
                type="number"
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
              />
            </div>
            {activeSheet.columns.slice(2, 6).map((c) => (
              <div key={c.id} className="space-y-1">
                <Label className="text-xs">Default {c.name}</Label>
                <Input
                  value={genDefaults[c.id] ?? (c.options?.[0] || "")}
                  onChange={(e) =>
                    setGenDefaults((prev) => ({
                      ...prev,
                      [c.id]: e.target.value,
                    }))
                  }
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowGenModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleGenerateRolls}>Generate Rows</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 6: ATTACH TO CAMPUSSYNC NOTICE
         ==================================================================== */}
      <Dialog open={showAttachModal} onOpenChange={setShowAttachModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Attach Sheet PDF &amp; CSV to a Notice</DialogTitle>
            <DialogDescription>
              Generates both the printable PDF (with your custom columns and
              group chart) and the CSV spreadsheet and attaches them to your
              selected notice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Institution Header</Label>
                <Input
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Signatory Title</Label>
                <Input
                  value={signatoryTitle}
                  onChange={(e) => setSignatoryTitle(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Target CampusSync Notice</Label>
              <select
                value={selectedNoticeId}
                onChange={(e) => setSelectedNoticeId(e.target.value)}
                className="h-9 w-full rounded border bg-background px-2.5 text-xs"
              >
                {notices.map((n) => (
                  <option key={n.id} value={n.id}>
                    [{n.status}] {n.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAttachModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleAttachToNotice} disabled={busy}>
              {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Attach PDF &amp; CSV
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 7: PUBLISH & SHARE TABLE WITH DEPARTMENTS (VIEW vs EDIT MATRIX)
         ==================================================================== */}
      <Dialog open={showShareModal} onOpenChange={setShowShareModal}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="h-5 w-5 text-indigo-600" />
              {activeSheet.sharedTableId
                ? `Manage Department Access: ${activeSheet.name}`
                : `Publish & Share Table Internally: ${activeSheet.name}`}
            </DialogTitle>
            <DialogDescription>
              Select which college departments can see this table (
              <strong>View Only / Read-Only</strong>) and which departments can
              collaborate and modify cells/rows/columns (
              <strong>Can Edit</strong>). All edits sync live across
              collaborating departments.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Publishing / Owning Department</Label>
                <select
                  value={shareOwnerUnitId}
                  onChange={(e) => setShareOwnerUnitId(e.target.value)}
                  className="h-9 w-full rounded-md border bg-background px-2.5 text-xs font-semibold"
                >
                  {allUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.code} — {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2 text-xs">
                  <input
                    type="checkbox"
                    checked={shareInstitutionWide}
                    onChange={(e) => setShareInstitutionWide(e.target.checked)}
                  />
                  <span>
                    Allow <strong>all other departments</strong> to View
                    (Read-Only) by default
                  </span>
                </label>
              </div>
            </div>

            {/* Quick Bulk Permission Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2.5 text-xs">
              <span className="font-semibold text-muted-foreground">
                Quick Presets:
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...unitAccessMap };
                    for (const u of allUnits) {
                      if (u.type === "ADMIN_OFFICE") next[u.id] = "EDIT";
                    }
                    setUnitAccessMap(next);
                  }}
                  className="rounded border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
                >
                  ✏️ Grant Edit to Admin Offices (EXAM, ACCT, ADMSN, REG)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...unitAccessMap };
                    for (const u of allUnits) {
                      if (u.type === "ACADEMIC") next[u.id] = "VIEW";
                    }
                    setUnitAccessMap(next);
                  }}
                  className="rounded border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
                >
                  👁️ Grant View-Only to All Academic Branches
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, "NONE" | "VIEW" | "EDIT"> = {};
                    for (const u of allUnits) next[u.id] = "NONE";
                    setUnitAccessMap(next);
                  }}
                  className="rounded border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
                >
                  Reset All
                </button>
              </div>
            </div>

            {/* Per-Department Permission Table */}
            <div className="max-h-72 overflow-y-auto rounded-lg border">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted/90 backdrop-blur">
                  <tr className="border-b">
                    <th className="p-2.5 font-bold">Department / Unit</th>
                    <th className="p-2.5 font-bold">Category</th>
                    <th className="p-2.5 text-right font-bold">
                      Access Permission
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {allUnits
                    .filter((u) => u.id !== shareOwnerUnitId)
                    .map((u) => {
                      const current = unitAccessMap[u.id] || "NONE";
                      return (
                        <tr key={u.id} className="hover:bg-accent/20">
                          <td className="p-2.5">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {u.code}
                            </span>{" "}
                            — <span className="font-medium">{u.name}</span>
                          </td>
                          <td className="p-2.5 text-[11px] text-muted-foreground">
                            {u.type.replace("_", " ")}
                          </td>
                          <td className="p-2.5 text-right">
                            <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setUnitAccessMap((prev) => ({
                                    ...prev,
                                    [u.id]: "NONE",
                                  }))
                                }
                                className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                                  current === "NONE"
                                    ? "bg-background text-foreground shadow-sm"
                                    : "text-muted-foreground"
                                }`}
                              >
                                No Access
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setUnitAccessMap((prev) => ({
                                    ...prev,
                                    [u.id]: "VIEW",
                                  }))
                                }
                                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                                  current === "VIEW"
                                    ? "bg-amber-500 text-white shadow-sm"
                                    : "text-muted-foreground"
                                }`}
                              >
                                👁️ View Only
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setUnitAccessMap((prev) => ({
                                    ...prev,
                                    [u.id]: "EDIT",
                                  }))
                                }
                                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                                  current === "EDIT"
                                    ? "bg-emerald-600 text-white shadow-sm"
                                    : "text-muted-foreground"
                                }`}
                              >
                                ✏️ Can Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowShareModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handlePublishOrUpdatePermissions}
              disabled={busy}
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {activeSheet.sharedTableId
                ? "Save Permissions & Sync Table"
                : "Publish & Share Table Now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====================================================================
          MODAL 8: COLLABORATIVE EDIT HISTORY & VERSION AUDIT LOG
         ==================================================================== */}
      <Dialog open={showHistoryModal} onOpenChange={setShowHistoryModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-indigo-600" />
              Cross-Department Edit History ({activeSheet.name})
            </DialogTitle>
            <DialogDescription>
              Every edit made by the owning department or collaborating
              departments is versioned and logged here in real time.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2.5 overflow-y-auto">
            {(activeSheet.editLogs || []).map((log) => (
              <div
                key={log.id}
                className="flex items-start justify-between gap-3 rounded-lg border bg-muted/30 p-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      v{log.version}
                    </span>
                    <span className="font-bold">{log.actorName}</span>
                    {log.unitCode && (
                      <span className="rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                        {log.unitCode}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">{log.summary}</p>
                </div>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setShowHistoryModal(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
