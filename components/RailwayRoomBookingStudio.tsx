"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ArrowRightLeft,
  Sparkles,
  FileSpreadsheet,
  Users,
  Layers,
  Grid,
  Plus,
  Trash2,
  Save,
  Edit3,
  Eye,
  LayoutGrid,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface RoomBlueprintItem {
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

interface SeatCell {
  benchNo: number;
  columnIndex?: number;
  rowIndex?: number;
  seatPos: string;
  seatCode: string;
  status: "CNF" | "VACANT_BUFFER";
  cohortLabel: string | null;
  subjectCode: string | null;
  rollNo: string | null;
  pnr: string | null;
}

interface TimetableSlotItem {
  id: string;
  courseCode: string;
  courseName: string;
  semester: number;
  groupNo: number;
  studentCount: number;
  dayOfWeek: string;
  timeSlot: string;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  homeRoomNo: string;
  building: string;
  status: string;
  confirmedBy: string | null;
  liveOverride: {
    pnrNo: string;
    eventTitle: string;
    examDate: string;
    action: string;
    shiftedToRoomNo: string | null;
    examOccupant: string;
  } | null;
}

interface ExamRequisitionItem {
  id: string;
  pnrNo: string;
  eventTitle: string;
  eventType: string;
  examDate: string;
  dayOfWeek: string;
  timeSlot: string;
  roomNo: string;
  building: string;
  roomCapacity: number;
  bookedCourseA: string;
  bookedSubjectA: string;
  bookedRollStartA: string;
  bookedRollEndA: string;
  bookedCountA: number;
  bookedCourseB: string | null;
  bookedSubjectB: string | null;
  bookedRollStartB: string | null;
  bookedRollEndB: string | null;
  bookedCountB: number;
  displacedCourse: string | null;
  displacedSubject: string | null;
  displacedAction: string;
  shiftedToRoomNo: string | null;
  seatMapJson: SeatCell[];
  bookedBy: string;
}

interface RoomMatrixItem {
  id: string;
  roomNo: string;
  building: string;
  floor: string;
  roomType: string;
  benchColumns: number;
  benchesPerColumn: number;
  benches: number;
  seatsPerBench: number;
  capacity: number;
  defaultRole: string;
  railwayStatus:
    | "VACANT_AVAILABLE"
    | "OCCUPIED_REGULAR_CLASS"
    | "REQUISITIONED_FOR_EXAM"
    | "RESERVED_FOR_SHIFTED_CLASS";
  regularClass: {
    courseCode: string;
    courseName: string;
    semester: number;
    groupNo: number;
    subjectCode: string;
    subjectName: string;
    facultyName: string;
    timetableStatus: string;
  } | null;
  examRequisition: ExamRequisitionItem | null;
  shiftedClassFrom: {
    fromRoomNo: string;
    displacedCourse: string | null;
    displacedSubject: string | null;
    examPnr: string;
  } | null;
}

interface EditableCell {
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  homeRoomNo: string;
}

const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F"];

export function RailwayRoomBookingStudio() {
  // Thumb Rule Order:
  // 1. ROOM_BLUEPRINTS (Buildings, Rooms & Custom Bench Architecture)
  // 2. CHRONOGRID_TIMETABLE (Dynamic Timetable Maker: Insert Rows/Columns/Extra Periods & Edit Inline)
  // 3. SMARTSEAT_ALLOCATOR (Exam/Event Room Allocation & Automatic Vacant-Room Class Shifting)
  // 4. BENCH_SEAT_MAP (Visual Room Bench & Seat Map)
  const [subView, setSubView] = useState<
    | "ROOM_BLUEPRINTS"
    | "CHRONOGRID_TIMETABLE"
    | "SMARTSEAT_ALLOCATOR"
    | "BENCH_SEAT_MAP"
  >("CHRONOGRID_TIMETABLE");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Selected Hierarchy: Course -> Semester -> Group (1..10)
  const [selectedCourse, setSelectedCourse] = useState("CSE");
  const [selectedSemester, setSelectedSemester] = useState(1);
  const [selectedGroup, setSelectedGroup] = useState(1);

  // Selected Exam Date & Slot for SmartSeat Availability Matrix
  const [queryDate, setQueryDate] = useState("26.10.2026");
  const [queryDay, setQueryDay] = useState("MONDAY");
  const [querySlot, setQuerySlot] = useState("10:00 AM - 12:00 Noon");

  // Data from API
  const [blueprints, setBlueprints] = useState<RoomBlueprintItem[]>([]);
  const [institutionCourses, setInstitutionCourses] = useState<
    {
      code: string;
      name: string;
      degree: string;
      totalSemesters: number;
      groupsPerSemester: number;
      defaultBuilding: string;
    }[]
  >([]);
  const [bulkPrefix, setBulkPrefix] = useState("AG-");
  const [bulkStart, setBulkStart] = useState("101");
  const [bulkEnd, setBulkEnd] = useState("105");
  const [cohorts, setCohorts] = useState<
    {
      courseCode: string;
      courseName: string;
      semester: number;
      groups: number[];
      status: string;
      confirmedBy: string | null;
    }[]
  >([]);
  const [groupTimetable, setGroupTimetable] = useState<TimetableSlotItem[]>([]);
  const [roomMatrix, setRoomMatrix] = useState<RoomMatrixItem[]>([]);
  const [requisitions, setRequisitions] = useState<ExamRequisitionItem[]>([]);
  const [selectedAllocId, setSelectedAllocId] = useState<string | null>(null);

  // ----- Step 1 State: Campus Building, Room & Bench Blueprint Designer -----
  const [bpRoomNo, setBpRoomNo] = useState("NB-101");
  const [bpBuilding, setBpBuilding] = useState("New Academic Block");
  const [bpFloor, setBpFloor] = useState("1st Floor");
  const [bpRoomType, setBpRoomType] = useState("LECTURE_HALL");
  const [bpBenchCols, setBpBenchCols] = useState(3);
  const [bpBenchesPerCol, setBpBenchesPerCol] = useState(5);
  const [bpSeatsPerBench, setBpSeatsPerBench] = useState(4);
  const [bpNotes, setBpNotes] = useState("CSE Sem 1 · Group 1 Home Room");

  // ----- Step 2 State: Dynamic ChronoGrid Timetable Editor ------------------
  const [isEditingGrid, setIsEditingGrid] = useState(true);
  const [dynamicDays, setDynamicDays] = useState<string[]>([
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
  ]);
  const [dynamicPeriods, setDynamicPeriods] = useState<string[]>([
    "09:00 AM - 10:00 AM",
    "10:00 AM - 12:00 Noon",
    "02:00 PM - 04:00 PM",
  ]);
  const [gridCells, setGridCells] = useState<Record<string, EditableCell>>({});
  const [groupHomeRoom, setGroupHomeRoom] = useState("NB-101");
  const [newPeriodInput, setNewPeriodInput] = useState("");
  const [newDayInput, setNewDayInput] = useState("");

  // Generator Form state (Generate 1..10 Groups at once)
  const [genCourseCode, setGenCourseCode] = useState("CSE");
  const [genSemester, setGenSemester] = useState("1");
  const [genGroupCount, setGenGroupCount] = useState("10");

  // ----- Step 3 State: SmartSeat Exam/Event Room Booking Form ---------------
  const [bookRoomNo, setBookRoomNo] = useState("NB-103");
  const [bookEventTitle, setBookEventTitle] = useState(
    "Odd Semester Mid-Term Examination (1st Sitting)"
  );
  const [bookEventType, setBookEventType] = useState("EXAM");
  const [bookCourseA, setBookCourseA] = useState(
    "B.Tech CSE · Sem 1 · Group 3"
  );
  const [bookSubjectA, setBookSubjectA] = useState(
    "CS101 - Programming in C"
  );
  const [bookRollStartA, setBookRollStartA] = useState("2601020121");
  const [bookCountA, setBookCountA] = useState("30");
  const [bookCourseB, setBookCourseB] = useState(
    "B.Tech ECE · Sem 3 · Group 1"
  );
  const [bookSubjectB, setBookSubjectB] = useState(
    "EC201 - Signals & Systems"
  );
  const [bookRollStartB, setBookRollStartB] = useState("2401040031");
  const [bookCountB, setBookCountB] = useState("30");
  const [bookDisplacedAction, setBookDisplacedAction] = useState<
    "SHIFTED_TO_VACANT" | "CANCELLED_CLASS"
  >("SHIFTED_TO_VACANT");

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const fetchSmartSeatState = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        courseCode: selectedCourse,
        semester: String(selectedSemester),
        groupNo: String(selectedGroup),
        date: queryDate,
        dayOfWeek: queryDay,
        timeSlot: querySlot,
      });
      const res = await fetch(`/api/operations/railway-rooms?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load SmartSeat & ChronoGrid data");
      const data = await res.json();
      setBlueprints(data.blueprints || []);
      if (Array.isArray(data.institutionCourses)) {
        setInstitutionCourses(data.institutionCourses);
      }
      setCohorts(data.cohorts || []);
      const slots: TimetableSlotItem[] = data.groupTimetable || [];
      setGroupTimetable(slots);

      const daysFromApi: string[] =
        Array.isArray(data.activeDays) && data.activeDays.length > 0
          ? data.activeDays
          : [
              "MONDAY",
              "TUESDAY",
              "WEDNESDAY",
              "THURSDAY",
              "FRIDAY",
              "SATURDAY",
            ];
      const periodsFromApi: string[] =
        Array.isArray(data.activePeriods) && data.activePeriods.length > 0
          ? data.activePeriods
          : [
              "09:00 AM - 10:00 AM",
              "10:00 AM - 12:00 Noon",
              "02:00 PM - 04:00 PM",
            ];

      setDynamicDays(daysFromApi);
      setDynamicPeriods(periodsFromApi);

      const cellMap: Record<string, EditableCell> = {};
      const defaultHome =
        slots[0]?.homeRoomNo ||
        (selectedCourse === "CSE" && selectedSemester === 1
          ? `NB-${100 + selectedGroup}`
          : "CS-201");
      setGroupHomeRoom(defaultHome);

      for (const s of slots) {
        cellMap[`${s.dayOfWeek}__${s.timeSlot}`] = {
          subjectCode: s.subjectCode,
          subjectName: s.subjectName,
          facultyName: s.facultyName,
          homeRoomNo: s.homeRoomNo,
        };
      }
      setGridCells(cellMap);

      setRoomMatrix(data.roomAvailabilityMatrix || []);
      setRequisitions(data.requisitions || []);
      if (data.requisitions?.length > 0 && !selectedAllocId) {
        setSelectedAllocId(data.requisitions[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [
    selectedCourse,
    selectedSemester,
    selectedGroup,
    queryDate,
    queryDay,
    querySlot,
    selectedAllocId,
  ]);

  useEffect(() => {
    fetchSmartSeatState();
  }, [fetchSmartSeatState]);

  // ----- Step 1 Handlers: Save / Delete Room & Bench Blueprint --------------
  const handleSelectBlueprintForEdit = (bp: RoomBlueprintItem) => {
    setBpRoomNo(bp.roomNo);
    setBpBuilding(bp.building);
    setBpFloor(bp.floor);
    setBpRoomType(bp.roomType);
    setBpBenchCols(bp.benchColumns);
    setBpBenchesPerCol(bp.benchesPerColumn);
    setBpSeatsPerBench(bp.seatsPerBench);
    setBpNotes(bp.notes || "");
  };

  const handleSaveRoomBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bpRoomNo.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsertRoomBlueprint",
          roomNo: bpRoomNo,
          building: bpBuilding,
          floor: bpFloor,
          roomType: bpRoomType,
          benchColumns: bpBenchCols,
          benchesPerColumn: bpBenchesPerCol,
          seatsPerBench: bpSeatsPerBench,
          notes: bpNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "Could not save room to database.");
        return;
      }
      if (data.blueprint) {
        showToast(
          `Saved Room ${data.blueprint.roomNo} (${data.blueprint.building}): ${data.blueprint.benchColumns} Cols × ${data.blueprint.benchesPerColumn} Benches × ${data.blueprint.seatsPerBench} Seats = ${data.blueprint.totalCapacity} Total Seats!`
        );
        await fetchSmartSeatState();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoomBlueprint = async (roomNo: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deleteRoomBlueprint",
          roomNo,
        }),
      });
      if (res.ok) {
        showToast(`Removed Room ${roomNo} from Campus Room Registry.`);
        await fetchSmartSeatState();
      }
    } finally {
      setBusy(false);
    }
  };

  // ----- Step 2 Handlers: Dynamic Timetable Row/Col/Period & Cell Editing ---
  const handleAddPeriodColumn = () => {
    const label =
      newPeriodInput.trim() ||
      `Extra Period ${dynamicPeriods.length + 1} (04:00 PM - 05:00 PM)`;
    if (dynamicPeriods.includes(label)) {
      showToast("That time period column already exists.");
      return;
    }
    const updatedPeriods = [...dynamicPeriods, label];
    setDynamicPeriods(updatedPeriods);
    setNewPeriodInput("");
    // Pre-fill default cell for each day in the new column so it's ready to edit
    setGridCells((prev) => {
      const next = { ...prev };
      for (const day of dynamicDays) {
        next[`${day}__${label}`] = {
          subjectCode: "EXTRA",
          subjectName: "Tutorial / Lab / Remedial",
          facultyName: "Assigned Faculty",
          homeRoomNo: groupHomeRoom,
        };
      }
      return next;
    });
    showToast(`Inserted new Period Column: "${label}" — click Save Timetable when done!`);
  };

  const handleRenamePeriodColumn = (oldIdx: number, newName: string) => {
    const oldName = dynamicPeriods[oldIdx];
    if (!newName.trim() || oldName === newName) return;
    const nextPeriods = [...dynamicPeriods];
    nextPeriods[oldIdx] = newName;
    setDynamicPeriods(nextPeriods);
    setGridCells((prev) => {
      const next: Record<string, EditableCell> = {};
      for (const [k, v] of Object.entries(prev)) {
        const [d, p] = k.split("__");
        if (p === oldName) {
          next[`${d}__${newName}`] = v;
        } else {
          next[k] = v;
        }
      }
      return next;
    });
  };

  const handleDeletePeriodColumn = (idx: number) => {
    if (dynamicPeriods.length <= 1) return;
    const target = dynamicPeriods[idx];
    setDynamicPeriods((prev) => prev.filter((_, i) => i !== idx));
    setGridCells((prev) => {
      const next = { ...prev };
      for (const d of dynamicDays) {
        delete next[`${d}__${target}`];
      }
      return next;
    });
  };

  const handleAddDayRow = () => {
    const label =
      newDayInput.trim().toUpperCase() ||
      `DAY_${dynamicDays.length + 1}`;
    if (dynamicDays.includes(label)) {
      showToast("That row/day already exists.");
      return;
    }
    setDynamicDays((prev) => [...prev, label]);
    setNewDayInput("");
    setGridCells((prev) => {
      const next = { ...prev };
      for (const p of dynamicPeriods) {
        next[`${label}__${p}`] = {
          subjectCode: "CS101",
          subjectName: "Special / Extra Lecture",
          facultyName: "Department Faculty",
          homeRoomNo: groupHomeRoom,
        };
      }
      return next;
    });
    showToast(`Inserted new Timetable Row: "${label}"!`);
  };

  const handleRenameDayRow = (oldIdx: number, newDayName: string) => {
    const clean = newDayName.trim().toUpperCase();
    const oldName = dynamicDays[oldIdx];
    if (!clean || oldName === clean) return;
    const nextDays = [...dynamicDays];
    nextDays[oldIdx] = clean;
    setDynamicDays(nextDays);
    setGridCells((prev) => {
      const next: Record<string, EditableCell> = {};
      for (const [k, v] of Object.entries(prev)) {
        const [d, p] = k.split("__");
        if (d === oldName) {
          next[`${clean}__${p}`] = v;
        } else {
          next[k] = v;
        }
      }
      return next;
    });
  };

  const handleDeleteDayRow = (idx: number) => {
    if (dynamicDays.length <= 1) return;
    const target = dynamicDays[idx];
    setDynamicDays((prev) => prev.filter((_, i) => i !== idx));
    setGridCells((prev) => {
      const next = { ...prev };
      for (const p of dynamicPeriods) {
        delete next[`${target}__${p}`];
      }
      return next;
    });
  };

  const handleUpdateCell = (
    day: string,
    period: string,
    patch: Partial<EditableCell>
  ) => {
    const key = `${day}__${period}`;
    setGridCells((prev) => {
      const existing = prev[key] || {
        subjectCode: "",
        subjectName: "",
        facultyName: "",
        homeRoomNo: groupHomeRoom,
      };
      return {
        ...prev,
        [key]: { ...existing, ...patch },
      };
    });
  };

  const handleSaveDynamicTimetable = async () => {
    setBusy(true);
    try {
      const cellsPayload = [];
      for (const d of dynamicDays) {
        for (const p of dynamicPeriods) {
          const cell = gridCells[`${d}__${p}`];
          if (cell && (cell.subjectCode.trim() || cell.subjectName.trim())) {
            cellsPayload.push({
              dayOfWeek: d,
              timeSlot: p,
              subjectCode: cell.subjectCode,
              subjectName: cell.subjectName,
              facultyName: cell.facultyName,
              homeRoomNo: cell.homeRoomNo || groupHomeRoom,
            });
          }
        }
      }

      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "saveDynamicTimetable",
          courseCode: selectedCourse,
          courseName: `B.Tech - ${selectedCourse}`,
          semester: selectedSemester,
          groupNo: selectedGroup,
          homeRoomNo: groupHomeRoom,
          days: dynamicDays,
          periods: dynamicPeriods,
          cells: cellsPayload,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Confirmed & Saved Timetable for ${selectedCourse} Sem ${selectedSemester} · Group ${selectedGroup} (${data.daysCount} rows × ${data.periodsCount} periods)!`
        );
        await fetchSmartSeatState();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAllGroups = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generateAllGroupsTimetable",
          courseCode: genCourseCode,
          courseName: `B.Tech - ${genCourseCode}`,
          semester: Number(genSemester),
          groupCount: Number(genGroupCount),
          days: dynamicDays,
          periods: dynamicPeriods,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSelectedCourse(genCourseCode);
        setSelectedSemester(Number(genSemester));
        setSelectedGroup(1);
        showToast(
          `Confirmed Master Timetables for ${genCourseCode} Sem ${genSemester} across all ${data.groupCount} Groups (${data.generatedSlots} lecture slots allotted from Campus Room Registry)!`
        );
        await fetchSmartSeatState();
      }
    } finally {
      setBusy(false);
    }
  };

  // ----- Step 3 Handlers: SmartSeat Exam/Event Room Allocation --------------
  const handleExecuteExamBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "executeExamBooking",
          eventTitle: bookEventTitle,
          eventType: bookEventType,
          examDate: queryDate,
          dayOfWeek: queryDay,
          timeSlot: querySlot,
          roomNo: bookRoomNo,
          bookedCourseA: bookCourseA,
          bookedSubjectA: bookSubjectA,
          bookedRollStartA: bookRollStartA,
          bookedCountA: Number(bookCountA),
          bookedCourseB: bookCourseB.trim() || null,
          bookedSubjectB: bookSubjectB.trim() || null,
          bookedRollStartB: bookRollStartB.trim() || null,
          bookedCountB: Number(bookCountB || 0),
          displacedAction: bookDisplacedAction,
        }),
      });
      const data = await res.json();
      if (res.ok && data.requisition) {
        const r: ExamRequisitionItem = data.requisition;
        setSelectedAllocId(r.id);
        showToast(
          r.displacedAction === "SHIFTED_TO_VACANT" && r.shiftedToRoomNo
            ? `Allocated Room ${r.roomNo} (${r.pnrNo})! Displaced regular class (${r.displacedCourse}) automatically shifted to Vacant Room ${r.shiftedToRoomNo}!`
            : `Allocated Room ${r.roomNo} (${r.pnrNo}) using its custom bench blueprint!`
        );
        await fetchSmartSeatState();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDisplacedAction = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleDisplacedAction",
          id,
        }),
      });
      if (res.ok) {
        showToast(
          "Updated displaced regular class handling (Shifted to Vacant Room ↔ Cancelled for Exam)!"
        );
        await fetchSmartSeatState();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncToAirtable = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/operations/railway-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncRailwayToAirtable" }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Published "${data.title}" to Inter-Department Airtable Studio (/dashboard/forms)!`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const currentCohortInfo = cohorts.find(
    (c) => c.courseCode === selectedCourse && c.semester === selectedSemester
  );
  const availableGroups = currentCohortInfo?.groups || [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  ];

  const activeRequisition =
    requisitions.find((r) => r.id === selectedAllocId) || requisitions[0] || null;

  const activeRequisitionBlueprint = blueprints.find(
    (b) => b.roomNo === activeRequisition?.roomNo
  );

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* SmartSeat & ChronoGrid Header Banner */}
      <Card className="border-indigo-300 bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white shadow-lg">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Smart Sitting &amp; Timetable Management System (SmartSeat &amp; ChronoGrid)
                </span>
                <span className="rounded-md bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                  {blueprints.length} Campus Rooms &amp; Custom Bench Blueprints Active
                </span>
              </div>
              <h2 className="text-xl font-bold sm:text-2xl">
                1. Room &amp; Bench Blueprints → 2. Dynamic Group Timetables → 3. SmartSeat Exam Allocation
              </h2>
              <p className="max-w-3xl text-xs text-slate-300">
                First define every building, room, and custom benching layout (`Columns × Benches × Seats/Bench`). Then build &amp; dynamically edit timetables for all student groups (`Group 1`..`Group 10`). Whenever an Exam or Event is scheduled in a room, SmartSeat automatically shifts the regular class to a vacant room and maps students onto your custom benches.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={handleSyncToAirtable}
                disabled={busy}
              >
                <FileSpreadsheet className="mr-1.5 h-4 w-4 text-emerald-600" />
                Publish SmartSeat Chart to Airtable
              </Button>
            </div>
          </div>

          {/* 4-Step Workflow Switcher */}
          <div className="mt-5 grid gap-2 sm:grid-cols-4">
            {(
              [
                {
                  id: "ROOM_BLUEPRINTS",
                  title: "Step 1: Campus Buildings, Rooms & Bench Designer",
                  sub: `Configure rooms & custom benches (${blueprints.length} rooms in DB)`,
                  icon: Building2,
                },
                {
                  id: "CHRONOGRID_TIMETABLE",
                  title: "Step 2: ChronoGrid Dynamic Timetable Studio",
                  sub: "Insert rows/columns/extra periods & edit Group 1–10 routines",
                  icon: Layers,
                },
                {
                  id: "SMARTSEAT_ALLOCATOR",
                  title: "Step 3: SmartSeat Exam Allocator & Class Shifter",
                  sub: "Book exam rooms & auto-shift regular classes to vacant rooms",
                  icon: ArrowRightLeft,
                },
                {
                  id: "BENCH_SEAT_MAP",
                  title: "Step 4: Custom Room Bench & Seat Map",
                  sub: "Visual bench-by-bench student seating chart",
                  icon: Grid,
                },
              ] as const
            ).map((step) => {
              const Icon = step.icon;
              const active = subView === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setSubView(step.id)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                    active
                      ? "border-amber-400 bg-white/15 text-white shadow-md"
                      : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-xs font-bold">{step.title}</div>
                    <div className="mt-0.5 text-[10px] text-slate-300">
                      {step.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* =================================================================== */}
      {/* STEP 1: CAMPUS BUILDING, ROOM & CUSTOM BENCH BLUEPRINT DESIGNER     */}
      {/* =================================================================== */}
      {subView === "ROOM_BLUEPRINTS" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Left Col: Room & Bench Designer Form */}
            <Card className="lg:col-span-1">
              <CardHeader className="border-b bg-slate-950 text-white rounded-t-xl pb-3">
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  <span className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-amber-400" />
                    Add / Design Room Blueprint
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 text-xs font-bold"
                    onClick={() => {
                      setBpRoomNo("");
                      setBpNotes("");
                    }}
                  >
                    + New Blank Room
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={handleSaveRoomBlueprint}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Room Number *</Label>
                      <Input
                        required
                        placeholder="e.g. NB-101"
                        value={bpRoomNo}
                        onChange={(e) => setBpRoomNo(e.target.value.toUpperCase())}
                        className="font-mono font-bold"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Floor</Label>
                      <Input
                        placeholder="e.g. 1st Floor"
                        value={bpFloor}
                        onChange={(e) => setBpFloor(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs">Building Name *</Label>
                    <Input
                      required
                      placeholder="e.g. New Academic Block"
                      value={bpBuilding}
                      onChange={(e) => setBpBuilding(e.target.value)}
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Room Category</Label>
                    <select
                      value={bpRoomType}
                      onChange={(e) => setBpRoomType(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="LECTURE_HALL">Regular Lecture Hall</option>
                      <option value="EXAM_HALL">Examination / Reserve Hall</option>
                      <option value="LAB">Department Laboratory</option>
                      <option value="AUDITORIUM">Seminar Hall / Auditorium</option>
                    </select>
                  </div>

                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2.5 dark:bg-indigo-950/20">
                    <div className="font-bold text-indigo-950 dark:text-indigo-200">
                      Custom Benching Structure Designer
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <Label className="text-[11px]">Bench Columns</Label>
                        <Input
                          type="number"
                          min={1}
                          max={8}
                          value={bpBenchCols}
                          onChange={(e) =>
                            setBpBenchCols(Math.max(1, Number(e.target.value || 1)))
                          }
                          className="h-8 font-bold"
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">Rows per Col</Label>
                        <Input
                          type="number"
                          min={1}
                          max={20}
                          value={bpBenchesPerCol}
                          onChange={(e) =>
                            setBpBenchesPerCol(
                              Math.max(1, Number(e.target.value || 1))
                            )
                          }
                          className="h-8 font-bold"
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">Seats / Bench</Label>
                        <Input
                          type="number"
                          min={1}
                          max={6}
                          value={bpSeatsPerBench}
                          onChange={(e) =>
                            setBpSeatsPerBench(
                              Math.min(6, Math.max(1, Number(e.target.value || 1)))
                            )
                          }
                          className="h-8 font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-background p-2 text-[11px]">
                      <span>
                        Total Benches:{" "}
                        <strong>{bpBenchCols * bpBenchesPerCol} Benches</strong>
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        Total Capacity:{" "}
                        {bpBenchCols * bpBenchesPerCol * bpSeatsPerBench} Seats
                      </span>
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs">Default Assignment / Notes</Label>
                    <Input
                      placeholder="e.g. CSE Sem 1 · Group 1 Home Room"
                      value={bpNotes}
                      onChange={(e) => setBpNotes(e.target.value)}
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-indigo-600 text-white hover:bg-indigo-700 font-bold"
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    Save Room &amp; Bench Blueprint to Database
                  </Button>
                </form>

                <div className="mt-4 border-t pt-3 space-y-2 text-xs">
                  <div className="font-bold text-indigo-900 dark:text-indigo-300">
                    ⚡ Quick Bulk-Add Multiple Rooms at Once:
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Input
                      placeholder="Prefix (AG-)"
                      value={bulkPrefix}
                      onChange={(e) => setBulkPrefix(e.target.value.toUpperCase())}
                      className="h-8 font-mono text-xs font-bold"
                    />
                    <Input
                      type="number"
                      placeholder="From (101)"
                      value={bulkStart}
                      onChange={(e) => setBulkStart(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Input
                      type="number"
                      placeholder="To (105)"
                      value={bulkEnd}
                      onChange={(e) => setBulkEnd(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    className="w-full h-8 text-xs font-semibold"
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await fetch("/api/operations/railway-rooms", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "bulkGenerateRooms",
                            prefix: bulkPrefix,
                            startNum: Number(bulkStart),
                            endNum: Number(bulkEnd),
                            building: bpBuilding,
                            floor: bpFloor,
                            roomType: bpRoomType,
                            benchColumns: bpBenchCols,
                            benchesPerColumn: bpBenchesPerCol,
                            seatsPerBench: bpSeatsPerBench,
                          }),
                        });
                        const data = await res.json();
                        if (res.ok) {
                          showToast(
                            `Added ${data.createdCount} new rooms (${bulkPrefix}${bulkStart} to ${bulkPrefix}${bulkEnd}) to Database!`
                          );
                          await fetchSmartSeatState();
                        }
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    + Bulk Add Rooms {bulkPrefix}{bulkStart} to {bulkPrefix}{bulkEnd}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Right 2 Cols: Live Interactive Bench Blueprint Preview */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                <div>
                  <CardTitle className="text-base">
                    Live Bench Architecture Preview — Room{" "}
                    <span className="font-mono text-indigo-600">{bpRoomNo}</span> (
                    {bpBuilding})
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {bpBenchCols} Bench Columns × {bpBenchesPerCol} Benches Deep ×{" "}
                    {bpSeatsPerBench} Seats per Bench (
                    {SEAT_LETTERS.slice(0, bpSeatsPerBench).join(", ")}) ={" "}
                    <strong>
                      {bpBenchCols * bpBenchesPerCol * bpSeatsPerBench} Total
                      Seats
                    </strong>
                  </p>
                </div>
                <Badge className="bg-emerald-600 text-white">
                  SmartSeat Compatible
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 py-1.5 text-center text-xs font-bold uppercase tracking-widest text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  Podium / Smartboard / Instructor Desk (Front of Room {bpRoomNo})
                </div>

                <div
                  className="grid gap-3"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(
                      4,
                      bpBenchCols
                    )}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from(
                    { length: bpBenchCols * bpBenchesPerCol },
                    (_, i) => i + 1
                  ).map((benchNo) => (
                    <div
                      key={benchNo}
                      className="rounded-lg border bg-muted/20 p-2 text-center"
                    >
                      <div className="mb-1 text-[10px] font-bold text-muted-foreground">
                        BENCH {benchNo}
                      </div>
                      <div
                        className="grid gap-1"
                        style={{
                          gridTemplateColumns: `repeat(${bpSeatsPerBench}, minmax(0, 1fr))`,
                        }}
                      >
                        {Array.from(
                          { length: bpSeatsPerBench },
                          (_, sIdx) => SEAT_LETTERS[sIdx] || `S${sIdx + 1}`
                        ).map((letter, sIdx) => (
                          <div
                            key={letter}
                            className={`rounded border py-1 font-mono text-[10px] font-bold ${
                              sIdx % 2 === 0
                                ? "border-indigo-300 bg-indigo-50 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200"
                                : "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                            }`}
                          >
                            B{benchNo}-{letter}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* All Database Rooms Table */}
          <Card className="overflow-x-auto">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Campus Building &amp; Room Blueprint Database ({blueprints.length}{" "}
                Rooms Recognized by SmartSeat)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Room No</th>
                    <th className="p-3">Building &amp; Floor</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Bench Layout (Cols × Rows)</th>
                    <th className="p-3">Seats per Bench</th>
                    <th className="p-3">Total Capacity</th>
                    <th className="p-3">Notes / Assigned Group</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {blueprints.map((bp) => (
                    <tr key={bp.id} className="hover:bg-accent/20">
                      <td className="p-3 font-mono font-bold text-indigo-600">
                        {bp.roomNo}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{bp.building}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {bp.floor}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline">{bp.roomType}</Badge>
                      </td>
                      <td className="p-3 font-medium">
                        {bp.benchColumns} Cols × {bp.benchesPerColumn} Rows ={" "}
                        <strong>{bp.totalBenches} Benches</strong>
                      </td>
                      <td className="p-3">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                          {bp.seatsPerBench}-Seater (
                          {SEAT_LETTERS.slice(0, bp.seatsPerBench).join(", ")})
                        </span>
                      </td>
                      <td className="p-3 font-bold text-emerald-700 dark:text-emerald-400">
                        {bp.totalCapacity} Seats
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {bp.notes || "—"}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => handleSelectBlueprintForEdit(bp)}
                          >
                            Edit Benches
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRoomBlueprint(bp.roomNo)}
                            className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                            title="Delete room"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
      {/* STEP 2: CHRONOGRID DYNAMIC TIMETABLE STUDIO (GROUPS 1..10)          */}
      {/* =================================================================== */}
      {subView === "CHRONOGRID_TIMETABLE" && (
        <div className="space-y-5">
          {/* Top Bar: Select Course, Semester, Group 1..10 + Batch Auto-Generate */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                  <span className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-indigo-600" />
                    Select Course, Semester &amp; Student Group (`Group 1` – `Group 10`)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={isEditingGrid ? "default" : "outline"}
                      onClick={() => setIsEditingGrid((v) => !v)}
                      className="h-8 text-xs"
                    >
                      {isEditingGrid ? (
                        <>
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Switch to Clean Read View
                        </>
                      ) : (
                        <>
                          <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                          Enable Dynamic Grid Editor
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveDynamicTimetable}
                      disabled={busy}
                      className="h-8 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Save className="mr-1.5 h-3.5 w-3.5" />
                      Save &amp; Confirm Timetable
                    </Button>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <Label className="text-xs">Course / Branch (Synced from Institution DB)</Label>
                    <select
                      value={selectedCourse}
                      onChange={(e) => {
                        setSelectedCourse(e.target.value);
                        setGenCourseCode(e.target.value);
                        setSelectedGroup(1);
                      }}
                      className="mt-1 h-9 rounded-md border bg-background px-3 text-xs font-semibold"
                    >
                      {(institutionCourses.length > 0
                        ? institutionCourses
                        : [
                            { code: "CSE", name: "B.Tech - CSE", totalSemesters: 8, groupsPerSemester: 10 },
                            { code: "ECE", name: "B.Tech - ECE", totalSemesters: 8, groupsPerSemester: 4 },
                          ]
                      ).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name} ({c.groupsPerSemester} Groups/Sem)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label className="text-xs">Semester</Label>
                    <select
                      value={selectedSemester}
                      onChange={(e) => {
                        setSelectedSemester(Number(e.target.value));
                        setGenSemester(e.target.value);
                        setSelectedGroup(1);
                      }}
                      className="mt-1 h-9 rounded-md border bg-background px-3 text-xs font-semibold"
                    >
                      {Array.from(
                        {
                          length:
                            institutionCourses.find(
                              (c) => c.code === selectedCourse
                            )?.totalSemesters || 8,
                        },
                        (_, i) => i + 1
                      ).map((sem) => (
                        <option key={sem} value={sem}>
                          Semester {sem}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label className="text-xs">Default Group Home Room</Label>
                    <select
                      value={groupHomeRoom}
                      onChange={(e) => setGroupHomeRoom(e.target.value)}
                      className="mt-1 h-9 rounded-md border bg-background px-3 font-mono text-xs font-bold"
                    >
                      {blueprints.map((b) => (
                        <option key={b.roomNo} value={b.roomNo}>
                          {b.roomNo} ({b.totalCapacity} seats · {b.building})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Group 1 .. Group 10 Pills */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-muted-foreground">
                    Switch Student Group (`Group 1` .. `Group 10`):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {availableGroups.map((g) => {
                      const active = selectedGroup === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSelectedGroup(g)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-all ${
                            active
                              ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                              : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                          }`}
                        >
                          Group {g}
                          {selectedCourse === "CSE" && selectedSemester === 1
                            ? ` (NB-${100 + g})`
                            : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Right Col: 1-Click Auto-Generate All 10 Groups */}
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  Auto-Populate All Group Timetables (`G1`–`G10`)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={handleGenerateAllGroups}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs">Course (From DB)</Label>
                      <select
                        value={genCourseCode}
                        onChange={(e) => {
                          const codeVal = e.target.value;
                          setGenCourseCode(codeVal);
                          const found = institutionCourses.find((c) => c.code === codeVal);
                          if (found) setGenGroupCount(String(found.groupsPerSemester));
                        }}
                        className="h-9 w-full rounded-md border bg-background px-2 text-xs font-bold"
                      >
                        {(institutionCourses.length > 0
                          ? institutionCourses
                          : [
                              { code: "CSE", name: "B.Tech CSE" },
                              { code: "ECE", name: "B.Tech ECE" },
                            ]
                        ).map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Semester</Label>
                      <select
                        value={genSemester}
                        onChange={(e) => setGenSemester(e.target.value)}
                        className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                          <option key={s} value={s}>
                            Sem {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Total Groups</Label>
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={genGroupCount}
                        onChange={(e) => setGenGroupCount(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Allots rooms from your <strong>Step 1 Room Database</strong>{" "}
                    across Groups 1 to {genGroupCount}, then lets you freely
                    insert extra periods, rows, or edit any cell below.
                  </p>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    Auto-Populate All {genGroupCount} Groups
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Dynamic Column (Extra Period) & Row (Day) Toolbar */}
          <Card className="border-indigo-200 bg-indigo-50/30 dark:border-indigo-900 dark:bg-indigo-950/15">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-indigo-950 dark:text-indigo-200">
                  Dynamic Structure Controls:
                </span>
                <Input
                  placeholder="e.g. 12:00 PM - 01:00 PM (Extra Period)"
                  value={newPeriodInput}
                  onChange={(e) => setNewPeriodInput(e.target.value)}
                  className="h-8 w-60 bg-background text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddPeriodColumn}
                  className="h-8 bg-background text-xs font-semibold"
                >
                  <Plus className="mr-1 h-3.5 w-3.5 text-indigo-600" />
                  Insert Extra Period (Column)
                </Button>

                <Input
                  placeholder="e.g. SUNDAY EXTRA / LAB DAY"
                  value={newDayInput}
                  onChange={(e) => setNewDayInput(e.target.value)}
                  className="ml-2 h-8 w-48 bg-background text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddDayRow}
                  className="h-8 bg-background text-xs font-semibold"
                >
                  <Plus className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                  Insert Row (Day)
                </Button>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleSaveDynamicTimetable}
                disabled={busy}
                className="h-8 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                Save Changes to Database
              </Button>
            </CardContent>
          </Card>

          {/* Dynamic Editable Timetable Spreadsheet for Selected Group */}
          <Card className="overflow-x-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b py-3">
              <CardTitle className="text-base">
                ChronoGrid Timetable — B.Tech {selectedCourse} · Semester{" "}
                {selectedSemester} ·{" "}
                <span className="text-indigo-600 dark:text-indigo-400">
                  Group {selectedGroup}
                </span>{" "}
                ({dynamicDays.length} Rows × {dynamicPeriods.length} Period Columns)
              </CardTitle>
              <span className="text-xs text-muted-foreground">
                The regular timetable is never questioned unless an Exam or Event is scheduled for its room
              </span>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="w-40 border-r p-2.5">Day / Row Header</th>
                    {dynamicPeriods.map((period, pIdx) => (
                      <th key={pIdx} className="min-w-[230px] border-r p-2.5">
                        {isEditingGrid ? (
                          <div className="flex items-center gap-1">
                            <Input
                              value={period}
                              onChange={(e) =>
                                handleRenamePeriodColumn(pIdx, e.target.value)
                              }
                              className="h-7 text-xs font-bold"
                            />
                            {dynamicPeriods.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeletePeriodColumn(pIdx)}
                                className="rounded p-1 text-muted-foreground hover:bg-rose-100 hover:text-rose-700"
                                title="Remove period column"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span>{period}</span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {dynamicDays.map((day, dIdx) => (
                    <tr key={dIdx} className="hover:bg-accent/10">
                      <td className="border-r bg-muted/20 p-2.5 align-top font-bold">
                        {isEditingGrid ? (
                          <div className="flex items-center gap-1">
                            <Input
                              value={day}
                              onChange={(e) =>
                                handleRenameDayRow(dIdx, e.target.value)
                              }
                              className="h-7 font-mono text-xs font-bold"
                            />
                            {dynamicDays.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteDayRow(dIdx)}
                                className="rounded p-1 text-muted-foreground hover:bg-rose-100 hover:text-rose-700"
                                title="Delete row"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span>{day}</span>
                        )}
                      </td>

                      {dynamicPeriods.map((period, pIdx) => {
                        const key = `${day}__${period}`;
                        const editCell = gridCells[key] || {
                          subjectCode: "",
                          subjectName: "",
                          facultyName: "",
                          homeRoomNo: groupHomeRoom,
                        };
                        const savedSlot = groupTimetable.find(
                          (s) => s.dayOfWeek === day && s.timeSlot === period
                        );
                        const ov = savedSlot?.liveOverride || null;

                        return (
                          <td
                            key={pIdx}
                            className={`border-r p-2.5 align-top ${
                              ov
                                ? ov.action === "SHIFTED_TO_VACANT"
                                  ? "bg-amber-50/80 dark:bg-amber-950/30"
                                  : "bg-rose-50/80 dark:bg-rose-950/30"
                                : ""
                            }`}
                          >
                            {isEditingGrid ? (
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-2 gap-1">
                                  <Input
                                    placeholder="Code (e.g. CS101)"
                                    value={editCell.subjectCode}
                                    onChange={(e) =>
                                      handleUpdateCell(day, period, {
                                        subjectCode: e.target.value,
                                      })
                                    }
                                    className="h-7 font-mono text-[11px] font-bold"
                                  />
                                  <select
                                    value={editCell.homeRoomNo || groupHomeRoom}
                                    onChange={(e) =>
                                      handleUpdateCell(day, period, {
                                        homeRoomNo: e.target.value,
                                      })
                                    }
                                    className="h-7 rounded border bg-background px-1.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400"
                                  >
                                    {blueprints.map((b) => (
                                      <option key={b.roomNo} value={b.roomNo}>
                                        {b.roomNo} ({b.totalCapacity})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <Input
                                  placeholder="Subject Name…"
                                  value={editCell.subjectName}
                                  onChange={(e) =>
                                    handleUpdateCell(day, period, {
                                      subjectName: e.target.value,
                                    })
                                  }
                                  className="h-7 text-[11px] font-semibold"
                                />
                                <Input
                                  placeholder="Teacher / Faculty…"
                                  value={editCell.facultyName}
                                  onChange={(e) =>
                                    handleUpdateCell(day, period, {
                                      facultyName: e.target.value,
                                    })
                                  }
                                  className="h-7 text-[11px] text-muted-foreground"
                                />
                              </div>
                            ) : (
                              <div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-900">
                                    {editCell.subjectCode || "FREE"}
                                  </span>
                                  <span
                                    className={`font-mono text-[11px] font-bold ${
                                      ov
                                        ? "line-through text-muted-foreground"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    Room {editCell.homeRoomNo}
                                  </span>
                                </div>
                                <div className="mt-1 font-semibold">
                                  {editCell.subjectName || "Free Period"}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {editCell.facultyName}
                                </div>
                              </div>
                            )}

                            {ov && (
                              <div
                                className={`mt-2 rounded-lg border p-2 text-[10px] ${
                                  ov.action === "SHIFTED_TO_VACANT"
                                    ? "border-amber-300 bg-amber-100/80 text-amber-950 dark:bg-amber-950 dark:text-amber-200"
                                    : "border-rose-300 bg-rose-100/80 text-rose-950 dark:bg-rose-950 dark:text-rose-200"
                                }`}
                              >
                                <div className="font-bold">
                                  ⚡ Exam/Event Preemption ({ov.examDate}):
                                </div>
                                <div>
                                  Room {editCell.homeRoomNo} allotted to{" "}
                                  <strong>{ov.examOccupant}</strong>
                                </div>
                                {ov.action === "SHIFTED_TO_VACANT" ? (
                                  <div className="mt-0.5 font-bold text-emerald-800 dark:text-emerald-300">
                                    ✓ Regular Class Shifted to Vacant Room:{" "}
                                    <span className="underline">
                                      {ov.shiftedToRoomNo}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="mt-0.5 font-bold text-rose-700">
                                    ✕ Regular Class Cancelled for Exam
                                  </div>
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
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 3: SMARTSEAT EXAM ALLOCATOR & AUTOMATIC VACANT-ROOM SHIFTER    */}
      {/* =================================================================== */}
      {subView === "SMARTSEAT_ALLOCATOR" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left 2 Columns: Live Campus Room Availability Grid */}
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardContent className="flex flex-wrap items-end justify-between gap-3 p-4">
                <div className="flex flex-wrap items-end gap-3 text-xs">
                  <div>
                    <Label className="text-xs">Exam / Event Date</Label>
                    <Input
                      value={queryDate}
                      onChange={(e) => setQueryDate(e.target.value)}
                      className="mt-1 h-9 w-36 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Day of Week</Label>
                    <select
                      value={queryDay}
                      onChange={(e) => setQueryDay(e.target.value)}
                      className="mt-1 h-9 rounded-md border bg-background px-3 text-xs font-semibold"
                    >
                      {dynamicDays.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Period / Time Slot</Label>
                    <select
                      value={querySlot}
                      onChange={(e) => setQuerySlot(e.target.value)}
                      className="mt-1 h-9 rounded-md border bg-background px-3 text-xs font-semibold"
                    >
                      {dynamicPeriods.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                    🟢 Vacant ({roomMatrix.filter((r) => r.railwayStatus === "VACANT_AVAILABLE").length})
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 font-bold text-blue-800">
                    🔵 Regular Class ({roomMatrix.filter((r) => r.railwayStatus === "OCCUPIED_REGULAR_CLASS").length})
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-900">
                    🟠 Exam Allocated ({roomMatrix.filter((r) => r.railwayStatus === "REQUISITIONED_FOR_EXAM").length})
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-1 font-bold text-purple-900">
                    🟣 Holding Shifted Class ({roomMatrix.filter((r) => r.railwayStatus === "RESERVED_FOR_SHIFTED_CLASS").length})
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Room Blueprint Cards Grid */}
            <div className="grid gap-3 sm:grid-cols-2">
              {roomMatrix.map((room) => {
                const isVacant = room.railwayStatus === "VACANT_AVAILABLE";
                const isExam = room.railwayStatus === "REQUISITIONED_FOR_EXAM";
                const isShifted =
                  room.railwayStatus === "RESERVED_FOR_SHIFTED_CLASS";

                return (
                  <Card
                    key={room.roomNo}
                    className={`transition-all ${
                      isExam
                        ? "border-amber-400 bg-amber-50/40 dark:bg-amber-950/20"
                        : isShifted
                        ? "border-purple-400 bg-purple-50/40 dark:bg-purple-950/20"
                        : isVacant
                        ? "border-emerald-300 bg-emerald-50/30 dark:bg-emerald-950/15"
                        : "border-blue-200 bg-blue-50/20 dark:bg-blue-950/15"
                    }`}
                  >
                    <CardContent className="space-y-2 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2.5 py-1 font-mono text-sm font-extrabold text-white dark:bg-slate-100 dark:text-slate-900">
                            {room.roomNo}
                          </span>
                          <div>
                            <div className="font-semibold">{room.building}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {room.benchColumns} Cols × {room.benchesPerColumn}{" "}
                              Rows × {room.seatsPerBench}-Seater ={" "}
                              <strong>{room.capacity} Seats</strong>
                            </div>
                          </div>
                        </div>

                        {isVacant && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            VACANT ({room.capacity})
                          </span>
                        )}
                        {room.railwayStatus === "OCCUPIED_REGULAR_CLASS" && (
                          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                            REGULAR CLASS
                          </span>
                        )}
                        {isExam && (
                          <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                            EXAM ALLOCATED
                          </span>
                        )}
                        {isShifted && (
                          <span className="rounded-full bg-purple-200 px-2.5 py-0.5 text-[11px] font-bold text-purple-950">
                            SHIFTED CLASS
                          </span>
                        )}
                      </div>

                      {room.regularClass && !isExam && (
                        <div className="rounded-lg border bg-background p-2.5">
                          <div className="font-semibold text-blue-700 dark:text-blue-300">
                            {room.regularClass.courseName} · Sem{" "}
                            {room.regularClass.semester} · Group{" "}
                            {room.regularClass.groupNo}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {room.regularClass.subjectCode} —{" "}
                            {room.regularClass.subjectName} (
                            {room.regularClass.facultyName})
                          </div>
                        </div>
                      )}

                      {isVacant && (
                        <div className="rounded-lg border border-dashed border-emerald-300 bg-background/60 p-2.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                          ✓ Vacant Room in Database — Available for Exam
                          Seating or Automatic Regular-Class Shift.
                        </div>
                      )}

                      {isShifted && room.shiftedClassFrom && (
                        <div className="rounded-lg border border-purple-300 bg-background p-2.5 text-[11px]">
                          <div className="font-bold text-purple-800 dark:text-purple-300">
                            🔄 Holding Regular Class Shifted from{" "}
                            {room.shiftedClassFrom.fromRoomNo}:
                          </div>
                          <div className="font-semibold">
                            {room.shiftedClassFrom.displacedCourse}
                          </div>
                          <div className="text-muted-foreground">
                            {room.shiftedClassFrom.displacedSubject}
                          </div>
                        </div>
                      )}

                      {isExam && room.examRequisition && (
                        <div className="space-y-1.5 rounded-lg border border-amber-300 bg-background p-2.5 text-[11px]">
                          <div className="flex items-center justify-between font-mono font-bold text-indigo-700">
                            <span>{room.examRequisition.pnrNo}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAllocId(room.examRequisition!.id);
                                setSubView("BENCH_SEAT_MAP");
                              }}
                              className="underline hover:text-indigo-900"
                            >
                              Open Bench Seat Map →
                            </button>
                          </div>
                          <div>
                            <strong>Cohort 1:</strong>{" "}
                            {room.examRequisition.bookedCourseA} (
                            {room.examRequisition.bookedRollStartA}–
                            {room.examRequisition.bookedRollEndA})
                          </div>
                          {room.examRequisition.bookedCourseB && (
                            <div>
                              <strong>Cohort 2:</strong>{" "}
                              {room.examRequisition.bookedCourseB} (
                              {room.examRequisition.bookedRollStartB}–
                              {room.examRequisition.bookedRollEndB})
                            </div>
                          )}
                          {room.examRequisition.displacedCourse && (
                            <div className="flex items-center justify-between border-t pt-1.5 text-[10px]">
                              <span>
                                Regular Class:{" "}
                                <strong>
                                  {room.examRequisition.displacedCourse}
                                </strong>{" "}
                                →{" "}
                                {room.examRequisition.displacedAction ===
                                "SHIFTED_TO_VACANT" ? (
                                  <strong className="text-emerald-700">
                                    Shifted to{" "}
                                    {room.examRequisition.shiftedToRoomNo}
                                  </strong>
                                ) : (
                                  <strong className="text-rose-700">
                                    Class Cancelled
                                  </strong>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleDisplacedAction(
                                    room.examRequisition!.id
                                  )
                                }
                                className="rounded border px-1.5 py-0.5 font-semibold hover:bg-accent"
                              >
                                Toggle Shift/Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => setBookRoomNo(room.roomNo)}
                        >
                          Select {room.roomNo} for Exam/Event →
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Right Column: SmartSeat Exam / Event Room Allocation Form */}
          <Card className="h-fit">
            <CardHeader className="border-b bg-slate-950 text-white pb-3 rounded-t-xl">
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-5 w-5 text-amber-400" />
                SmartSeat Exam / Event Room Allocator
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={handleExecuteExamBooking}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Target Room (From DB) *</Label>
                    <select
                      value={bookRoomNo}
                      onChange={(e) => setBookRoomNo(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 font-mono text-xs font-bold"
                    >
                      {roomMatrix.map((r) => (
                        <option key={r.roomNo} value={r.roomNo}>
                          {r.roomNo} ({r.benches} Benches × {r.seatsPerBench} ={" "}
                          {r.capacity})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Allocation Type</Label>
                    <select
                      value={bookEventType}
                      onChange={(e) => setBookEventType(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="EXAM">University Examination</option>
                      <option value="EVENT">Campus Event / Hackathon</option>
                      <option value="PLACEMENT">Placement Assessment</option>
                    </select>
                  </div>
                </div>

                <div>
                  <Label className="text-xs">Examination / Event Title *</Label>
                  <Input
                    required
                    value={bookEventTitle}
                    onChange={(e) => setBookEventTitle(e.target.value)}
                  />
                </div>

                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2.5 space-y-2 dark:bg-indigo-950/20">
                  <div className="font-bold text-indigo-900 dark:text-indigo-200">
                    Primary Cohort (Odd Bench Seats: A, C, E)
                  </div>
                  <div>
                    <Label className="text-[11px]">Course · Sem · Group</Label>
                    <Input
                      value={bookCourseA}
                      onChange={(e) => setBookCourseA(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Exam Subject</Label>
                    <Input
                      value={bookSubjectA}
                      onChange={(e) => setBookSubjectA(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">Starting Roll No</Label>
                      <Input
                        value={bookRollStartA}
                        onChange={(e) => setBookRollStartA(e.target.value)}
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Student Count</Label>
                      <Input
                        type="number"
                        max={60}
                        value={bookCountA}
                        onChange={(e) => setBookCountA(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5 space-y-2 dark:bg-emerald-950/20">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    Interleaved 2nd Cohort (Even Bench Seats: B, D, F)
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      2nd Course · Sem · Group (Leave blank for Vacant Buffer)
                    </Label>
                    <Input
                      value={bookCourseB}
                      onChange={(e) => setBookCourseB(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">Starting Roll No</Label>
                      <Input
                        value={bookRollStartB}
                        onChange={(e) => setBookRollStartB(e.target.value)}
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Student Count</Label>
                      <Input
                        type="number"
                        max={60}
                        value={bookCountB}
                        onChange={(e) => setBookCountB(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50/60 p-2.5 dark:bg-amber-950/30">
                  <Label className="text-xs font-bold text-amber-950 dark:text-amber-200">
                    If a Regular Timetable Class is Scheduled in {bookRoomNo}:
                  </Label>
                  <select
                    value={bookDisplacedAction}
                    onChange={(e) =>
                      setBookDisplacedAction(
                        e.target.value as
                          | "SHIFTED_TO_VACANT"
                          | "CANCELLED_CLASS"
                      )
                    }
                    className="h-9 w-full rounded-md border bg-background px-2 text-xs font-semibold"
                  >
                    <option value="SHIFTED_TO_VACANT">
                      🔄 Automatically Shift Regular Class to Next Vacant Room
                    </option>
                    <option value="CANCELLED_CLASS">
                      ❌ Cancel Regular Class for Exam &amp; Notify Group
                    </option>
                  </select>
                </div>

                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-600 text-white hover:bg-indigo-700 font-bold"
                >
                  Execute SmartSeat Room &amp; Bench Allocation
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 4: CUSTOM ROOM BENCH & VISUAL SEAT MAP                         */}
      {/* =================================================================== */}
      {subView === "BENCH_SEAT_MAP" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">
                Select Allocated Exam Room Chart:
              </span>
              {requisitions.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedAllocId(r.id)}
                  className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                    activeRequisition?.id === r.id
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "bg-background hover:bg-accent"
                  }`}
                >
                  Room {r.roomNo} · {r.pnrNo} ({r.examDate})
                </button>
              ))}
            </div>
          </div>

          {activeRequisition && (
            <Card className="border-indigo-200">
              <CardHeader className="border-b bg-slate-950 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500 px-2 py-0.5 font-mono text-xs font-extrabold text-slate-950">
                        ROOM {activeRequisition.roomNo} ({activeRequisition.building})
                      </span>
                      <span className="font-mono text-xs text-indigo-300">
                        {activeRequisition.pnrNo}
                      </span>
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
                        CUSTOM BENCH BLUEPRINT:{" "}
                        {activeRequisitionBlueprint
                          ? `${activeRequisitionBlueprint.benchColumns} COLS × ${activeRequisitionBlueprint.benchesPerColumn} ROWS × ${activeRequisitionBlueprint.seatsPerBench} SEATS/BENCH (${activeRequisitionBlueprint.totalCapacity} SEATS)`
                          : `${activeRequisition.roomCapacity} SEATS`}
                      </span>
                    </div>
                    <CardTitle className="mt-1 text-lg">
                      {activeRequisition.eventTitle} — {activeRequisition.examDate}{" "}
                      ({activeRequisition.timeSlot})
                    </CardTitle>
                  </div>

                  {activeRequisition.displacedCourse && (
                    <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs">
                      <div className="font-bold text-amber-300">
                        Displaced Regular Class: {activeRequisition.displacedCourse}
                      </div>
                      <div className="text-white/90">
                        {activeRequisition.displacedAction ===
                        "SHIFTED_TO_VACANT" ? (
                          <span>
                            ✓ Automatically Shifted to Vacant Room{" "}
                            <strong className="underline text-emerald-300">
                              {activeRequisition.shiftedToRoomNo}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-rose-300">
                            ✕ Regular Class Cancelled for Examination
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3.5 w-3.5 rounded bg-indigo-600" />
                      <strong>Primary Cohort:</strong>{" "}
                      {activeRequisition.bookedCourseA} (
                      {activeRequisition.bookedRollStartA}–
                      {activeRequisition.bookedRollEndA})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3.5 w-3.5 rounded bg-emerald-600" />
                      <strong>Interleaved Cohort:</strong>{" "}
                      {activeRequisition.bookedCourseB
                        ? `${activeRequisition.bookedCourseB} (${activeRequisition.bookedRollStartB}–${activeRequisition.bookedRollEndB})`
                        : "Vacant Anti-Cheating Buffer"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => {
                      if (activeRequisitionBlueprint) {
                        handleSelectBlueprintForEdit(activeRequisitionBlueprint);
                      }
                      setSubView("ROOM_BLUEPRINTS");
                    }}
                  >
                    Customize {activeRequisition.roomNo} Bench Structure →
                  </Button>
                </div>

                {/* Custom Bench Grid */}
                {(() => {
                  const seatList = activeRequisition.seatMapJson || [];
                  const benchNumbers = Array.from(
                    new Set(seatList.map((s) => s.benchNo))
                  ).sort((a, b) => a - b);
                  const colsCount =
                    activeRequisitionBlueprint?.benchColumns || 3;

                  return (
                    <div
                      className="grid gap-3"
                      style={{
                        gridTemplateColumns: `repeat(${Math.min(
                          4,
                          colsCount
                        )}, minmax(0, 1fr))`,
                      }}
                    >
                      {benchNumbers.map((benchNo) => {
                        const benchSeats = seatList.filter(
                          (s) => s.benchNo === benchNo
                        );
                        return (
                          <div
                            key={benchNo}
                            className="rounded-xl border bg-muted/15 p-2.5"
                          >
                            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-muted-foreground">
                              <span>BENCH {benchNo}</span>
                              <span>ROOM {activeRequisition.roomNo}</span>
                            </div>
                            <div
                              className="grid gap-1.5"
                              style={{
                                gridTemplateColumns: `repeat(${Math.max(
                                  1,
                                  benchSeats.length
                                )}, minmax(0, 1fr))`,
                              }}
                            >
                              {benchSeats.map((seat, idx) => {
                                const isCohortA = idx % 2 === 0;
                                const isConfirmed = seat.status === "CNF";
                                return (
                                  <div
                                    key={seat.seatCode}
                                    className={`rounded-lg border p-1.5 text-center text-[10px] ${
                                      !isConfirmed
                                        ? "border-dashed bg-muted/40 text-muted-foreground"
                                        : isCohortA
                                        ? "border-indigo-300 bg-indigo-50 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                                        : "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                                    }`}
                                  >
                                    <div className="font-mono font-extrabold">
                                      {seat.seatCode}
                                    </div>
                                    {isConfirmed ? (
                                      <>
                                        <div className="mt-0.5 truncate font-mono text-[10px] font-bold">
                                          {seat.rollNo}
                                        </div>
                                        <div className="truncate text-[9px] opacity-80">
                                          {seat.subjectCode}
                                        </div>
                                      </>
                                    ) : (
                                      <div className="mt-1 text-[9px]">
                                        VACANT
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
