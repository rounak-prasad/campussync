"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Building2,
  UserCheck,
  QrCode,
  FileSpreadsheet,
  Briefcase,
  Award,
  Scale,
  DoorOpen,
  RefreshCw,
  Plus,
  Send,
  ExternalLink,
  Search,
  Lock,
  Unlock,
} from "lucide-react";
import { RailwayRoomBookingStudio } from "@/components/RailwayRoomBookingStudio";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface ClearanceItem {
  id: string;
  studentId: string;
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
  hostelNote: string | null;
  labStatus: string;
  labNote: string | null;
  proctorStatus: string;
  proctorNote: string | null;
  examHall: string;
  examSeat: string;
  examDate: string;
  examSitting: string;
  admitCardStatus: string;
  reviewRequested: boolean;
  reviewNote: string | null;
  cgpa: number;
  activeBacklogs: number;
  proctorName: string;
  proctorEmail: string;
  hostelName: string;
  hostelRoom: string;
  attendancePct: number;
  feeBalance: number;
  updatedAt: string;
}

interface GatePassItem {
  id: string;
  passNo: string;
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  hostelName: string;
  hostelRoom: string;
  passType: string;
  reason: string;
  destination: string;
  fromDate: string;
  toDate: string;
  parentPhone: string | null;
  proctorStatus: string;
  proctorBy: string | null;
  proctorNote: string | null;
  wardenStatus: string;
  wardenBy: string | null;
  wardenNote: string | null;
  securityQrCode: string | null;
  createdAt: string;
}

interface RoomAllocationItem {
  id: string;
  roomNo: string;
  building: string;
  capacity: number;
  date: string;
  timeSlot: string;
  purpose: string;
  title: string;
  unitCode: string;
  bookedBy: string;
  studentCount: number;
}

interface RoomConflictItem {
  key: string;
  roomNo: string;
  date: string;
  timeSlot: string;
  allocations: RoomAllocationItem[];
}

interface PlacementDriveItem {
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
  eligibleSemester: number;
  status: string;
  appliedRollNos: string[];
  eligibleCount: number;
  eligibleRollNos: string[];
}

interface CertificateItem {
  id: string;
  certNo: string;
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  certType: string;
  purpose: string;
  status: string;
  approvedBy: string | null;
  verifyCode: string;
  issuedAt: string;
}

interface UgcTicketItem {
  id: string;
  ticketNo: string;
  title: string;
  body: string;
  status: string;
  priority: string;
  category: string;
  typeName: string;
  typeCode: string;
  ownerUnitCode: string;
  ownerUnitName: string;
  isConfidential: boolean;
  isAnonymous: boolean;
  requesterName: string;
  requesterRollNo: string;
  slaDueAt: string;
  isEscalated: boolean;
  statutorySlaLabel: string;
  createdAt: string;
}

export function UniversityOperationsHub() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "NODUES" | "PROCTOR" | "ROOMS" | "PLACEMENT" | "UGC"
  >("NODUES");

  const [viewer, setViewer] = useState<{
    name: string;
    email: string;
    role: string;
    memberships: {
      unitCode: string;
      unitName: string;
      unitType: string;
      role: string;
      title: string | null;
    }[];
  } | null>(null);

  const [clearances, setClearances] = useState<ClearanceItem[]>([]);
  const [institutionCourses, setInstitutionCourses] = useState<
    { code: string; name: string }[]
  >([]);
  const [gatePasses, setGatePasses] = useState<GatePassItem[]>([]);
  const [roomAllocations, setRoomAllocations] = useState<RoomAllocationItem[]>([]);
  const [roomConflicts, setRoomConflicts] = useState<RoomConflictItem[]>([]);
  const [placementDrives, setPlacementDrives] = useState<PlacementDriveItem[]>([]);
  const [certificates, setCertificates] = useState<CertificateItem[]>([]);
  const [ugcTickets, setUgcTickets] = useState<UgcTicketItem[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Filters for No-Dues
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Room Booking Form
  const [newRoomNo, setNewRoomNo] = useState("NB-102");
  const [newRoomBuilding, setNewRoomBuilding] = useState("New Academic Block");
  const [newRoomDate, setNewRoomDate] = useState("26.10.2026");
  const [newRoomSlot, setNewRoomSlot] = useState("10:00 AM - 12:00 Noon");
  const [newRoomPurpose, setNewRoomPurpose] = useState("EXAM_SITTING");
  const [newRoomTitle, setNewRoomTitle] = useState("");
  const [newRoomUnit, setNewRoomUnit] = useState("EXAM");
  const [newRoomCount, setNewRoomCount] = useState("40");

  // Placement Drive Form
  const [companyName, setCompanyName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [packageCtc, setPackageCtc] = useState("8.5 LPA");
  const [driveDate, setDriveDate] = useState("2026-12-10");
  const [venueRoom, setVenueRoom] = useState("TNP Auditorium");
  const [minCgpa, setMinCgpa] = useState("7.5");
  const [maxBacklogs, setMaxBacklogs] = useState("0");
  const [minAttendance, setMinAttendance] = useState("75");

  // Certificate Issue Form
  const [certRollNo, setCertRollNo] = useState("2301020001");
  const [certType, setCertType] = useState("BONAFIDE");
  const [certPurpose, setCertPurpose] = useState(
    "Summer Internship NOC / Bank Education Loan"
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/operations/overview");
      if (!res.ok) throw new Error("Failed to load operations overview");
      const data = await res.json();
      setViewer(data.viewer || null);
      setClearances(data.clearances || []);
      setGatePasses(data.gatePasses || []);
      setRoomAllocations(data.roomAllocations || []);
      setRoomConflicts(data.roomConflicts || []);
      setPlacementDrives(data.placementDrives || []);
      setCertificates(data.certificates || []);
      setUgcTickets(data.ugcTickets || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleUpdateClearance = async (
    id: string,
    patch: Record<string, unknown>,
    label: string
  ) => {
    setBusyKey(id);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateClearance",
          id,
          ...patch,
        }),
      });
      if (res.ok) {
        showToast(label);
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkClear = async (departmentField: string, deptLabel: string) => {
    setBusyKey(departmentField);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulkClearDepartment",
          departmentField,
          branchCode: branchFilter,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Bulk-cleared ${deptLabel} for ${data.clearedCount} student(s) & auto-unlocked eligible Admit Cards!`
        );
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncNoDuesToAirtable = async () => {
    setBusyKey("sync-nodues");
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncNoDuesToAirtable" }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Published "${data.title}" to Inter-Department Airtable Studio (/dashboard/forms)!`
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDecideGatePass = async (
    id: string,
    stage: "PROCTOR" | "WARDEN" | "BOTH",
    decision: "APPROVED" | "REJECTED"
  ) => {
    setBusyKey(id);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "decideGatePass",
          id,
          stage,
          decision,
        }),
      });
      if (res.ok) {
        showToast(
          decision === "APPROVED"
            ? `Approved Gate-Pass (${stage}) — Security QR Pass updated!`
            : `Gate-Pass rejected (${stage})`
        );
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBookRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomNo.trim() || !newRoomTitle.trim()) return;
    setBusyKey("book-room");
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createRoomAllocation",
          roomNo: newRoomNo,
          building: newRoomBuilding,
          date: newRoomDate,
          timeSlot: newRoomSlot,
          purpose: newRoomPurpose,
          title: newRoomTitle,
          unitCode: newRoomUnit,
          studentCount: Number(newRoomCount || 30),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Room conflict detected!");
        return;
      }
      setNewRoomTitle("");
      showToast(`Booked ${newRoomNo} on ${newRoomDate} (${newRoomSlot}) with zero conflicts!`);
      await fetchOverview();
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveConflict = async (id: string, newRoom: string) => {
    setBusyKey(id);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resolveRoomConflict",
          id,
          newRoomNo: newRoom,
        }),
      });
      if (res.ok) {
        showToast(`Reassigned session to ${newRoom} — room conflict resolved!`);
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !roleTitle.trim()) return;
    setBusyKey("create-drive");
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createPlacementDrive",
          companyName,
          roleTitle,
          packageCtc,
          driveDate,
          venueRoom,
          minCgpa: Number(minCgpa || 7.0),
          maxBacklogs: Number(maxBacklogs || 0),
          minAttendance: Number(minAttendance || 75),
        }),
      });
      if (res.ok) {
        setCompanyName("");
        setRoleTitle("");
        showToast(`Created Placement Drive for ${companyName}!`);
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportPlacementAirtable = async (driveId: string, name: string) => {
    setBusyKey(driveId);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "exportPlacementToAirtable",
          driveId,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Shortlisted ${data.shortlistedCount} eligible students for ${name} & published to Airtable Studio!`
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey("issue-cert");
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "requestCertificate",
          rollNo: certRollNo,
          certType,
          purpose: certPurpose,
        }),
      });
      if (res.ok) {
        showToast(`Issued QR-Verified ${certType} Certificate for Roll No ${certRollNo}!`);
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleEscalateOmbudsperson = async (requestId: string, ticketNo: string) => {
    setBusyKey(requestId);
    try {
      const res = await fetch("/api/operations/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "escalateToOmbudsperson",
          requestId,
        }),
      });
      if (res.ok) {
        showToast(`Escalated ${ticketNo} to SGRC & University Ombudsperson!`);
        await fetchOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const filteredClearances = clearances.filter((c) => {
    if (branchFilter !== "ALL" && c.branchCode !== branchFilter) return false;
    if (statusFilter === "LOCKED" && c.admitCardStatus === "UNLOCKED") return false;
    if (statusFilter === "UNLOCKED" && c.admitCardStatus !== "UNLOCKED") return false;
    if (statusFilter === "REVIEW" && !c.reviewRequested) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (
        !c.rollNo.toLowerCase().includes(q) &&
        !c.studentName.toLowerCase().includes(q) &&
        !c.examHall.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const statusBadge = (st: string) => {
    if (st === "CLEARED" || st === "UNLOCKED" || st === "APPROVED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          <CheckCircle2 className="h-3 w-3" />
          {st}
        </span>
      );
    }
    if (st === "PROVISIONAL") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
          PROVISIONAL
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        <Clock className="h-3 w-3" />
        {st}
      </span>
    );
  };

  const myUnitCodes = viewer?.memberships.map((m) => m.unitCode).join(", ") || "ALL UNITS";

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-2xl border bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-900 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-500/30 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-indigo-200">
                Unified University Operations Center
              </span>
              <span className="rounded-md bg-white/10 px-2.5 py-0.5 text-xs text-white/90">
                Active Unit Authority: {myUnitCodes}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              No-Dues &amp; Admit Cards · Proctor Hub · Room Guard · Placement &amp; UGC SLA
            </h1>
            <p className="max-w-3xl text-xs text-slate-300 sm:text-sm">
              Single source of truth connecting Examination (`EXAM`), Accounts (`ACCT`), Central Library (`LIB`), Hostels (`HOSTB`/`HOSTG`), Academic Proctors (`CSE`/`ECE`), Placement (`TNP`), and Registrar (`REG`).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={fetchOverview}
              disabled={loading}
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh Live State
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
            >
              <Link href="/dashboard/institution">
                <Building2 className="mr-1.5 h-4 w-4" />
                Institution Master Setup
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Link href="/dashboard/forms">
                <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                Open Airtable Studio
              </Link>
            </Button>
          </div>
        </div>

        {/* Top KPI Bar */}
        <div className="mt-5 grid gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-[11px] uppercase text-slate-300">
              Admit Cards Unlocked
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-400">
              {clearances.filter((c) => c.admitCardStatus !== "LOCKED_DUES").length} /{" "}
              {clearances.length}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-[11px] uppercase text-slate-300">
              Recta / &lt;75% Attendance
            </div>
            <div className="mt-1 text-2xl font-bold text-amber-300">
              {clearances.filter((c) => c.attendancePct < 75).length} Students
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-[11px] uppercase text-slate-300">
              Pending Gate-Passes
            </div>
            <div className="mt-1 text-2xl font-bold text-sky-300">
              {
                gatePasses.filter(
                  (g) => g.proctorStatus === "PENDING" || g.wardenStatus === "PENDING"
                ).length
              }{" "}
              Requests
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-[11px] uppercase text-slate-300">
              Room Double-Bookings
            </div>
            <div className="mt-1 text-2xl font-bold text-rose-400">
              {roomConflicts.length} Conflict(s)
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-[11px] uppercase text-slate-300">
              Active Placement Drives
            </div>
            <div className="mt-1 text-2xl font-bold text-indigo-300">
              {placementDrives.length} Companies
            </div>
          </div>
        </div>
      </div>

      {/* 5-Tab Navigation Bar */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {(
          [
            {
              id: "NODUES",
              label: "1. Multi-Dept No-Dues & Admit Cards",
              icon: ShieldCheck,
            },
            {
              id: "PROCTOR",
              label: `2. Proctor Mentees & Hostel Gate-Passes (${gatePasses.length})`,
              icon: UserCheck,
            },
            {
              id: "ROOMS",
              label: `3. SmartSeat & ChronoGrid (Rooms, Timetables & Seating) (${roomConflicts.length} Alerts)`,
              icon: DoorOpen,
            },
            {
              id: "PLACEMENT",
              label: "4. Placement (TNP) & Certificate Desk (REG)",
              icon: Briefcase,
            },
            {
              id: "UGC",
              label: "5. UGC e-Samadhaan & Ombudsperson SLA",
              icon: Scale,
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

      {/* TAB 1: MULTI-DEPARTMENT NO-DUES & ADMIT CARD GATEKEEPER */}
      {activeTab === "NODUES" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className=" absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search Roll No, Name, or Hall…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 w-56 pl-8 text-xs"
                  />
                </div>
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="h-9 rounded-md border bg-background px-3 text-xs font-medium"
                >
                  <option value="ALL">All Courses &amp; Branches ({institutionCourses.length || "All"})</option>
                  {(institutionCourses.length > 0
                    ? institutionCourses
                    : [
                        { code: "CSE", name: "B.Tech CSE" },
                        { code: "AIML", name: "B.Tech AIML" },
                        { code: "ECE", name: "B.Tech ECE" },
                      ]
                  ).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 rounded-md border bg-background px-3 text-xs font-medium"
                >
                  <option value="ALL">All Admit Card Statuses</option>
                  <option value="LOCKED">Locked (Pending Dues)</option>
                  <option value="UNLOCKED">Unlocked (Ready)</option>
                  <option value="REVIEW">Student Requested Review</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={busyKey === "libraryStatus"}
                  onClick={() => handleBulkClear("libraryStatus", "Central Library (LIB)")}
                >
                  1-Click Bulk Clear Library
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={busyKey === "accountsStatus"}
                  onClick={() => handleBulkClear("accountsStatus", "Accounts (ACCT)")}
                >
                  1-Click Bulk Clear Accounts
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={busyKey === "proctorStatus"}
                  onClick={() => handleBulkClear("proctorStatus", "Proctor Attendance")}
                >
                  1-Click Bulk Clear Proctor
                </Button>
                <Button
                  size="sm"
                  className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                  disabled={busyKey === "sync-nodues"}
                  onClick={handleSyncNoDuesToAirtable}
                >
                  <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                  Sync Matrix to Inter-Dept Airtable
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="p-3">Student &amp; Roll No</th>
                  <th className="p-3">Attendance &amp; Fee</th>
                  <th className="p-3">1. Accounts (ACCT)</th>
                  <th className="p-3">2. Library (LIB)</th>
                  <th className="p-3">3. Hostel &amp; Labs</th>
                  <th className="p-3">4. Proctor Sign-off</th>
                  <th className="p-3">5. Exam Hall &amp; Seat</th>
                  <th className="p-3">6. Admit Card Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredClearances.map((c) => (
                  <tr
                    key={c.id}
                    className={
                      c.admitCardStatus === "LOCKED_DUES"
                        ? "bg-amber-50/40 dark:bg-amber-950/15"
                        : "hover:bg-accent/20"
                    }
                  >
                    <td className="p-3">
                      <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {c.rollNo}
                      </div>
                      <div className="font-semibold text-foreground">{c.studentName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {c.branchCode} · Sem {c.semester} · Sec {c.section}
                      </div>
                      {c.reviewRequested && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                          🔔 Review Requested: {c.reviewNote}
                        </div>
                      )}
                    </td>

                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <span>Att:</span>
                        <span
                          className={`font-bold ${
                            c.attendancePct < 75 ? "text-red-600" : "text-emerald-600"
                          }`}
                        >
                          {c.attendancePct}%
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Fee Due: ₹{c.feeBalance.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        CGPA: {c.cgpa} ({c.activeBacklogs} Backlogs)
                      </div>
                    </td>

                    {/* Accounts toggle */}
                    <td className="p-3">
                      <select
                        value={c.accountsStatus}
                        disabled={busyKey === c.id}
                        onChange={(e) =>
                          handleUpdateClearance(
                            c.id,
                            { accountsStatus: e.target.value },
                            `Updated Accounts status for ${c.rollNo}`
                          )
                        }
                        className={`rounded border px-2 py-1 text-xs font-semibold ${
                          c.accountsStatus === "CLEARED"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                            : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                        }`}
                      >
                        <option value="CLEARED">CLEARED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="HOLD">HOLD</option>
                      </select>
                      {c.accountsNote && (
                        <div className="mt-1 max-w-[140px] text-[10px] text-amber-700 dark:text-amber-300">
                          {c.accountsNote}
                        </div>
                      )}
                    </td>

                    {/* Library toggle */}
                    <td className="p-3">
                      <select
                        value={c.libraryStatus}
                        disabled={busyKey === c.id}
                        onChange={(e) =>
                          handleUpdateClearance(
                            c.id,
                            { libraryStatus: e.target.value },
                            `Updated Library status for ${c.rollNo}`
                          )
                        }
                        className={`rounded border px-2 py-1 text-xs font-semibold ${
                          c.libraryStatus === "CLEARED"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                            : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                        }`}
                      >
                        <option value="CLEARED">CLEARED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="HOLD">HOLD</option>
                      </select>
                      {c.libraryNote && (
                        <div className="mt-1 max-w-[140px] text-[10px] text-amber-700 dark:text-amber-300">
                          {c.libraryNote}
                        </div>
                      )}
                    </td>

                    {/* Hostel & Labs */}
                    <td className="p-3 space-y-1">
                      <div className="flex items-center gap-1">
                        <span className="w-11 text-[10px] text-muted-foreground">Hostel:</span>
                        <select
                          value={c.hostelStatus}
                          disabled={busyKey === c.id}
                          onChange={(e) =>
                            handleUpdateClearance(
                              c.id,
                              { hostelStatus: e.target.value },
                              `Updated Hostel status for ${c.rollNo}`
                            )
                          }
                          className="rounded border bg-background px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="CLEARED">CLEARED</option>
                          <option value="PENDING">PENDING</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-11 text-[10px] text-muted-foreground">Labs:</span>
                        <select
                          value={c.labStatus}
                          disabled={busyKey === c.id}
                          onChange={(e) =>
                            handleUpdateClearance(
                              c.id,
                              { labStatus: e.target.value },
                              `Updated Lab status for ${c.rollNo}`
                            )
                          }
                          className="rounded border bg-background px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="CLEARED">CLEARED</option>
                          <option value="PENDING">PENDING</option>
                        </select>
                      </div>
                    </td>

                    {/* Proctor */}
                    <td className="p-3">
                      <select
                        value={c.proctorStatus}
                        disabled={busyKey === c.id}
                        onChange={(e) =>
                          handleUpdateClearance(
                            c.id,
                            { proctorStatus: e.target.value },
                            `Updated Proctor sign-off for ${c.rollNo}`
                          )
                        }
                        className={`rounded border px-2 py-1 text-xs font-semibold ${
                          c.proctorStatus === "CLEARED"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                            : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                        }`}
                      >
                        <option value="CLEARED">CLEARED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="HOLD">HOLD</option>
                      </select>
                      <div className="mt-1 text-[10px] text-muted-foreground">
                        {c.proctorName}
                      </div>
                    </td>

                    {/* Exam Hall & Seat */}
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        <Input
                          defaultValue={c.examHall}
                          onBlur={(e) => {
                            if (e.target.value !== c.examHall) {
                              handleUpdateClearance(
                                c.id,
                                { examHall: e.target.value },
                                `Assigned Exam Hall ${e.target.value} to ${c.rollNo}`
                              );
                            }
                          }}
                          className="h-7 w-24 text-xs font-semibold"
                        />
                        <Input
                          defaultValue={c.examSeat}
                          onBlur={(e) => {
                            if (e.target.value !== c.examSeat) {
                              handleUpdateClearance(
                                c.id,
                                { examSeat: e.target.value },
                                `Assigned Seat ${e.target.value} to ${c.rollNo}`
                              );
                            }
                          }}
                          className="h-7 w-24 text-xs"
                        />
                      </div>
                      <div className="mt-1 text-[10px] text-muted-foreground">
                        {c.examDate} · {c.examSitting.slice(0, 19)}
                      </div>
                    </td>

                    {/* Admit Card Status */}
                    <td className="p-3">
                      <div className="flex flex-col items-start gap-1.5">
                        {c.admitCardStatus === "UNLOCKED" ||
                        c.admitCardStatus === "PROVISIONAL" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                            <Unlock className="h-3.5 w-3.5" />
                            {c.admitCardStatus}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                            <Lock className="h-3.5 w-3.5" />
                            LOCKED (DUES)
                          </span>
                        )}

                        {c.admitCardStatus === "LOCKED_DUES" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateClearance(
                                c.id,
                                {
                                  accountsStatus: "CLEARED",
                                  libraryStatus: "CLEARED",
                                  hostelStatus: "CLEARED",
                                  labStatus: "CLEARED",
                                  proctorStatus: "CLEARED",
                                },
                                `Cleared all departments & unlocked Admit Card for ${c.rollNo}!`
                              )
                            }
                            className="rounded border border-indigo-300 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-200"
                          >
                            ✓ 1-Click Clear All &amp; Unlock
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* TAB 2: PROCTOR MENTEES & DIGITAL HOSTEL GATE-PASS / LEAVE PIPELINE */}
      {activeTab === "PROCTOR" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Gate-Pass & Medical Condonation Approval Queue */}
          <Card>
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-indigo-600" />
                  Digital Hostel Gate-Pass &amp; Medical Leave Queue
                </span>
                <Badge variant="secondary">{gatePasses.length} Total</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {gatePasses.map((gp) => (
                <div key={gp.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-600">
                          {gp.passNo}
                        </span>
                        <span className="font-semibold">{gp.studentName}</span>
                        <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                          {gp.rollNo}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {gp.hostelName} (Room {gp.hostelRoom}) ·{" "}
                        <span className="font-medium text-foreground">
                          {gp.passType.replace("_", " ")}
                        </span>
                      </div>
                    </div>
                    {gp.securityQrCode ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                        <QrCode className="h-3.5 w-3.5" />
                        QR Gate-Pass Active
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                        Awaiting Sign-Off
                      </span>
                    )}
                  </div>

                  <div className="rounded-lg border bg-muted/30 p-2.5 text-xs">
                    <div>
                      <strong>Reason:</strong> {gp.reason}
                    </div>
                    <div className="mt-1 text-muted-foreground">
                      <strong>Destination:</strong> {gp.destination} ·{" "}
                      <strong>Dates:</strong> {gp.fromDate} → {gp.toDate} ·{" "}
                      <strong>Parent Contact:</strong> {gp.parentPhone || "N/A"}
                    </div>
                  </div>

                  {/* 3-Stage Pipeline Badges */}
                  <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="rounded border p-2">
                      <div className="font-semibold text-muted-foreground">
                        1. Faculty Proctor
                      </div>
                      <div className="mt-1">{statusBadge(gp.proctorStatus)}</div>
                    </div>
                    <div className="rounded border p-2">
                      <div className="font-semibold text-muted-foreground">
                        2. Hostel Warden
                      </div>
                      <div className="mt-1">{statusBadge(gp.wardenStatus)}</div>
                    </div>
                    <div className="rounded border p-2">
                      <div className="font-semibold text-muted-foreground">
                        3. Main Gate QR
                      </div>
                      <div className="mt-1">
                        {gp.securityQrCode ? (
                          <span className="font-mono text-[10px] font-bold text-emerald-700">
                            {gp.securityQrCode}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Locked</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    {gp.proctorStatus !== "APPROVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        disabled={busyKey === gp.id}
                        onClick={() =>
                          handleDecideGatePass(gp.id, "PROCTOR", "APPROVED")
                        }
                      >
                        Approve as Proctor
                      </Button>
                    )}
                    {gp.wardenStatus !== "APPROVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        disabled={busyKey === gp.id}
                        onClick={() =>
                          handleDecideGatePass(gp.id, "WARDEN", "APPROVED")
                        }
                      >
                        Approve as Warden
                      </Button>
                    )}
                    {(gp.proctorStatus !== "APPROVED" ||
                      gp.wardenStatus !== "APPROVED") && (
                      <Button
                        size="sm"
                        className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                        disabled={busyKey === gp.id}
                        onClick={() =>
                          handleDecideGatePass(gp.id, "BOTH", "APPROVED")
                        }
                      >
                        ✓ Approve Both &amp; Issue QR Pass
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Right: Faculty Proctor Mentee Roster & Recta Early-Warning */}
          <Card>
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-indigo-600" />
                  Faculty Proctor Mentee Roster &amp; Counseling Tracker
                </span>
                <Badge variant="outline">20:1 Proctor Model</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {clearances.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-indigo-600">
                        {m.rollNo}
                      </span>
                      <span className="text-sm font-semibold">{m.studentName}</span>
                      {m.attendancePct < 75 && (
                        <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          ⚠️ Recta / &lt;75% Attendance
                        </span>
                      )}
                    </div>
                    <div className="text-muted-foreground">
                      Proctor: <strong>{m.proctorName}</strong> ({m.proctorEmail}) ·{" "}
                      {m.hostelName} ({m.hostelRoom})
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px]">
                      <span>
                        Attendance: <strong>{m.attendancePct}%</strong>
                      </span>
                      <span>
                        CGPA: <strong>{m.cgpa}</strong>
                      </span>
                      <span>
                        Backlogs: <strong>{m.activeBacklogs}</strong>
                      </span>
                    </div>
                  </div>

                  <div>
                    {m.proctorStatus === "CLEARED" ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                        Proctor Cleared
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                        onClick={() =>
                          handleUpdateClearance(
                            m.id,
                            {
                              proctorStatus: "CLEARED",
                              proctorNote: "Counseled by Proctor & condoned",
                            },
                            `Proctor condoned & cleared ${m.studentName} (${m.rollNo})`
                          )
                        }
                      >
                        Approve Proctor Condonation
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: IRCTC TIMETABLE, ROOM SHIFT & SEAT RESERVATION + CONFLICT GUARD */}
      {activeTab === "ROOMS" && (
        <div className="space-y-6">
          <RailwayRoomBookingStudio />
          {/* Conflict Alert Banner */}
          {roomConflicts.length > 0 ? (
            <Card className="border-rose-300 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="h-5 w-5 text-rose-600" />
                  {roomConflicts.length} Active Campus Room Double-Booking Conflict(s) Detected!
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {roomConflicts.map((conf) => (
                  <div
                    key={conf.key}
                    className="rounded-xl border border-rose-200 bg-background p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-rose-700 dark:text-rose-300">
                        Room {conf.roomNo} · Date: {conf.date} · Slot: {conf.timeSlot}
                      </div>
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                        {conf.allocations.length} Overlapping Bookings
                      </span>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {conf.allocations.map((al) => (
                        <div
                          key={al.id}
                          className="flex flex-col justify-between rounded-lg border p-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono font-bold text-indigo-800">
                                Unit: {al.unitCode}
                              </span>
                              <span className="text-muted-foreground">
                                {al.studentCount} students
                              </span>
                            </div>
                            <div className="mt-1.5 font-semibold">{al.title}</div>
                            <div className="text-muted-foreground">
                              Booked by {al.bookedBy} ({al.purpose})
                            </div>
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={busyKey === al.id}
                              onClick={() => handleResolveConflict(al.id, "NB-205")}
                            >
                              Move to NB-205
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={busyKey === al.id}
                              onClick={() => handleResolveConflict(al.id, "CS-204")}
                            >
                              Move to CS-204
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20">
              <CardContent className="flex items-center gap-3 p-4 text-sm text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Zero room or exam hall conflicts across all 27 campus units!
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Book a Room Form */}
            <Card className="lg:col-span-1">
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  Book Exam Hall / Classroom / Lab (Conflict-Guarded)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handleBookRoom} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Room No *</Label>
                      <Input
                        required
                        placeholder="e.g. CS-201"
                        value={newRoomNo}
                        onChange={(e) => setNewRoomNo(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Department / Unit</Label>
                      <Input
                        value={newRoomUnit}
                        onChange={(e) => setNewRoomUnit(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Building</Label>
                    <Input
                      value={newRoomBuilding}
                      onChange={(e) => setNewRoomBuilding(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Date</Label>
                      <Input
                        value={newRoomDate}
                        onChange={(e) => setNewRoomDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Time Slot</Label>
                      <select
                        value={newRoomSlot}
                        onChange={(e) => setNewRoomSlot(e.target.value)}
                        className="h-10 w-full rounded-md border bg-background px-2 text-xs"
                      >
                        <option value="10:00 AM - 12:00 Noon">
                          10:00 AM - 12:00 Noon (1st Sitting)
                        </option>
                        <option value="02:00 PM - 04:00 PM">
                          02:00 PM - 04:00 PM (2nd Sitting)
                        </option>
                        <option value="04:15 PM - 05:45 PM">
                          04:15 PM - 05:45 PM (Recta / Extra Lab)
                        </option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Purpose</Label>
                      <select
                        value={newRoomPurpose}
                        onChange={(e) => setNewRoomPurpose(e.target.value)}
                        className="h-10 w-full rounded-md border bg-background px-2 text-xs"
                      >
                        <option value="EXAM_SITTING">Exam Sitting Arrangement</option>
                        <option value="RECTA_REMEDIAL">Recta / Remedial Class</option>
                        <option value="CLASSROOM_LECTURE">Regular Lecture / Lab</option>
                        <option value="PLACEMENT_DRIVE">Placement Drive</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Students Count</Label>
                      <Input
                        type="number"
                        value={newRoomCount}
                        onChange={(e) => setNewRoomCount(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Session / Exam Title *</Label>
                    <Input
                      required
                      placeholder="e.g. CSE 5th Sem Mid-Term Sitting"
                      value={newRoomTitle}
                      onChange={(e) => setNewRoomTitle(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-indigo-600 text-white hover:bg-indigo-700"
                    disabled={busyKey === "book-room"}
                  >
                    Verify &amp; Book Room
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* All Room Allocations Ledger */}
            <Card className="lg:col-span-2">
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  Campus-Wide Room &amp; Examination Hall Registry ({roomAllocations.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y p-0">
                {roomAllocations.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono font-bold text-indigo-900">
                          {r.roomNo}
                        </span>
                        <span className="font-semibold">{r.title}</span>
                        <Badge variant="outline">{r.unitCode}</Badge>
                      </div>
                      <div className="mt-1 text-muted-foreground">
                        {r.building} · Date: <strong>{r.date}</strong> · Slot:{" "}
                        <strong>{r.timeSlot}</strong> · {r.studentCount}/{r.capacity} seats
                      </div>
                    </div>
                    <Badge variant="secondary">{r.purpose.replace("_", " ")}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: PLACEMENT (TNP) DRIVE SHORTLISTER & OFFICIAL CERTIFICATE DESK */}
      {activeTab === "PLACEMENT" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left 2 Columns: Placement Drives */}
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="flex items-center gap-2">
                    <Briefcase className="h-5 w-5 text-indigo-600" />
                    Training &amp; Placement (`TNP`) Drive Eligibility Shortlister
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y p-0">
                {placementDrives.map((d) => (
                  <div key={d.id} className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold">{d.companyName}</h3>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                            {d.packageCtc}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {d.roleTitle} · Date: {d.driveDate} · Venue: {d.venueRoom}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                        disabled={busyKey === d.id}
                        onClick={() =>
                          handleExportPlacementAirtable(d.id, d.companyName)
                        }
                      >
                        <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                        Export {d.eligibleCount} Eligible to Airtable Studio
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded border bg-muted/40 px-2 py-0.5">
                        Min CGPA: <strong>{d.minCgpa}</strong>
                      </span>
                      <span className="rounded border bg-muted/40 px-2 py-0.5">
                        Max Backlogs: <strong>{d.maxBacklogs}</strong>
                      </span>
                      <span className="rounded border bg-muted/40 px-2 py-0.5">
                        Min Attendance: <strong>{d.minAttendance}%</strong>
                      </span>
                      <span className="rounded border bg-muted/40 px-2 py-0.5">
                        Branches: <strong>{d.eligibleBranches.join(", ")}</strong>
                      </span>
                      <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800">
                        {d.eligibleCount} Eligible · {d.appliedRollNos.length} Applied
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Create New Placement Drive */}
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-sm">
                  + Launch New Campus Recruitment Drive
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={handleCreateDrive}
                  className="grid gap-3 text-xs sm:grid-cols-4"
                >
                  <div>
                    <Label className="text-xs">Company Name *</Label>
                    <Input
                      required
                      placeholder="e.g. Cognizant GenC Next"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Role Title *</Label>
                    <Input
                      required
                      placeholder="e.g. Full Stack Engineer"
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">CTC Package</Label>
                    <Input
                      value={packageCtc}
                      onChange={(e) => setPackageCtc(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Drive Date</Label>
                    <Input
                      type="date"
                      value={driveDate}
                      onChange={(e) => setDriveDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Min CGPA</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={minCgpa}
                      onChange={(e) => setMinCgpa(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Max Backlogs</Label>
                    <Input
                      type="number"
                      value={maxBacklogs}
                      onChange={(e) => setMaxBacklogs(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Min Attendance %</Label>
                    <Input
                      type="number"
                      value={minAttendance}
                      onChange={(e) => setMinAttendance(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="submit"
                      className="w-full bg-indigo-600 text-white hover:bg-indigo-700"
                      disabled={busyKey === "create-drive"}
                    >
                      <Plus className="mr-1 h-4 w-4" />
                      Publish Drive
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Official Certificate Desk (REG) */}
          <div className="space-y-4 lg:col-span-1">
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="h-5 w-5 text-indigo-600" />
                  Registrar (`REG`) Official Certificate Desk
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <form onSubmit={handleIssueCertificate} className="space-y-3 text-xs">
                  <div>
                    <Label className="text-xs">Student Roll No</Label>
                    <Input
                      value={certRollNo}
                      onChange={(e) => setCertRollNo(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Certificate Type</Label>
                    <select
                      value={certType}
                      onChange={(e) => setCertType(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="BONAFIDE">Bonafide Certificate</option>
                      <option value="INTERNSHIP_NOC">
                        Summer / Industrial Internship NOC
                      </option>
                      <option value="CHARACTER">Character &amp; Conduct Certificate</option>
                      <option value="MIGRATION">Provisional Migration Certificate</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Purpose / Addressed To</Label>
                    <Input
                      value={certPurpose}
                      onChange={(e) => setCertPurpose(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                    disabled={busyKey === "issue-cert"}
                  >
                    Issue QR-Verified Certificate
                  </Button>
                </form>

                <div className="divide-y border-t pt-3">
                  {certificates.map((cert) => (
                    <div key={cert.id} className="space-y-1.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-indigo-600">
                          {cert.certNo}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            cert.status === "ISSUED"
                              ? "bg-emerald-100 text-emerald-800"
                              : cert.status === "REJECTED"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {cert.status}
                        </span>
                      </div>
                      <div className="font-semibold">
                        {cert.studentName} ({cert.rollNo}) — {cert.certType}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {cert.purpose}
                      </div>
                      {cert.status === "PENDING" ? (
                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            size="sm"
                            disabled={busyKey === cert.id}
                            onClick={async () => {
                              setBusyKey(cert.id);
                              try {
                                const r = await fetch("/api/operations/overview", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "decideCertificate",
                                    id: cert.id,
                                    decision: "ISSUED",
                                  }),
                                });
                                const d = await r.json().catch(() => ({}));
                                if (!r.ok) {
                                  alert(d.error || "Forbidden");
                                  return;
                                }
                                showToast(`Signed & released ${cert.certNo}!`);
                                await fetchOverview();
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="h-7 bg-emerald-600 text-[11px] font-bold text-white hover:bg-emerald-700"
                          >
                            ✓ Registrar Sign &amp; Release
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyKey === cert.id}
                            onClick={async () => {
                              setBusyKey(cert.id);
                              try {
                                const r = await fetch("/api/operations/overview", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "decideCertificate",
                                    id: cert.id,
                                    decision: "REJECTED",
                                  }),
                                });
                                if (r.ok) {
                                  showToast(`Declined ${cert.certNo}`);
                                  await fetchOverview();
                                }
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="h-7 text-[11px]"
                          >
                            Decline
                          </Button>
                        </div>
                      ) : (
                        <div className="font-mono text-[10px] text-emerald-700">
                          QR Verify: {cert.verifyCode}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: UGC E-SAMADHAAN STATUTORY SLA & SGRC / OMBUDSPERSON DESK */}
      {activeTab === "UGC" && (
        <div className="space-y-4">
          <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
              <div>
                <div className="font-bold text-indigo-950 dark:text-indigo-200">
                  UGC e-Samadhaan &amp; Student Grievance Redressal Regulations (2023) Compliance Engine
                </div>
                <div className="text-muted-foreground">
                  Enforces 20-working-day SLA for Student Grievances, 15-working-day SLA for Staff, 24x7 immediate escalation for Anti-Ragging (`ARAG`) &amp; `ICC`, and Anonymous Whistleblower identity masking.
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/requests">
                  Open Full Ticketing Queue <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                  <th className="p-3">Docket / Ticket No</th>
                  <th className="p-3">Requester (UGC Shield)</th>
                  <th className="p-3">Category &amp; Owning Unit</th>
                  <th className="p-3">Subject &amp; Details</th>
                  <th className="p-3">Statutory SLA Mandate</th>
                  <th className="p-3">SGRC / Ombudsperson Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ugcTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-accent/20">
                    <td className="p-3">
                      <div className="font-mono font-bold text-indigo-600">
                        {t.ticketNo}
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {t.status} · {t.priority}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold">{t.requesterName}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        Roll: {t.requesterRollNo}
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge variant="outline">{t.ownerUnitCode}</Badge>
                      <div className="mt-1 font-medium">{t.typeName}</div>
                    </td>
                    <td className="p-3 max-w-xs">
                      <div className="font-semibold">{t.title}</div>
                      <div className="line-clamp-2 text-[11px] text-muted-foreground">
                        {t.body}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-amber-800 dark:text-amber-300">
                        {t.statutorySlaLabel}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        Due: {new Date(t.slaDueAt).toLocaleDateString("en-IN")}
                      </div>
                    </td>
                    <td className="p-3">
                      {t.isEscalated ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800">
                          ⚖️ Escalated to Ombudsperson
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 border-rose-300 text-xs text-rose-700 hover:bg-rose-50"
                          disabled={busyKey === t.id}
                          onClick={() =>
                            handleEscalateOmbudsperson(t.id, t.ticketNo)
                          }
                        >
                          Escalate to SGRC / Ombudsperson
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </div>
  );
}
