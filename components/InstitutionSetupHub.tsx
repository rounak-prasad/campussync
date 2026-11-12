"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  GraduationCap,
  BookOpen,
  Users,
  Layers,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Upload,
  Sparkles,
  RefreshCw,
  Landmark,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";

interface InstitutionProfile {
  id: string;
  universityName: string;
  shortCode: string;
  academicYear: string;
  activeTerm: string;
  cityState: string;
  defaultGroupSize: number;
  defaultGroupsPerSem: number;
}

interface CourseItem {
  id: string;
  code: string;
  name: string;
  degree: string;
  schoolName: string;
  totalSemesters: number;
  groupsPerSemester: number;
  defaultBuilding: string;
  homeRoomPrefix: string;
}

interface RoomItem {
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

interface SubjectItem {
  id: string;
  courseCode: string;
  semester: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
}

interface UnitItem {
  id: string;
  code: string;
  name: string;
  type: string;
  location: string | null;
  email: string | null;
}

interface StudentItem {
  id: string;
  rollNo: string;
  name: string;
  email: string;
  courseCode: string;
  courseName: string;
  semester: number;
  section: string;
  isHosteller: boolean;
}

export function InstitutionSetupHub() {
  const [activeTab, setActiveTab] = useState<
    "COURSES" | "ROOMS" | "SUBJECTS" | "UNITS" | "STUDENTS" | "PROFILE"
  >("COURSES");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showCsvWizard, setShowCsvWizard] = useState(false);
  const [csvTarget, setCsvTarget] = useState<"COURSES" | "ROOMS" | "SUBJECTS" | "STUDENTS">("ROOMS");
  const [csvRawText, setCsvRawText] = useState(
    "RoomNo,Building,Floor,RoomType,BenchCols,BenchesPerCol,SeatsPerBench\nAIML-201,AI & Data Science Block,2nd Floor,LECTURE_HALL,3,5,4\nAIML-202,AI & Data Science Block,2nd Floor,LECTURE_HALL,3,5,4\nBIO-101,Biotech Research Block,1st Floor,LAB,2,6,3"
  );

  const [profile, setProfile] = useState<InstitutionProfile | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);

  // Course Form
  const [cCode, setCCode] = useState("");
  const [cName, setCName] = useState("");
  const [cDegree, setCDegree] = useState("B.Tech");
  const [cSchool, setCSchool] = useState("School of Engineering");
  const [cSems, setCSems] = useState("8");
  const [cGroups, setCGroups] = useState("6");
  const [cBuilding, setCBuilding] = useState("New Academic Block");
  const [bulkCoursesText, setBulkCoursesText] = useState("");

  // Single Room Form
  const [rNo, setRNo] = useState("");
  const [rBuilding, setRBuilding] = useState("New Academic Block");
  const [rFloor, setRFloor] = useState("1st Floor");
  const [rType, setRType] = useState("LECTURE_HALL");
  const [rCols, setRCols] = useState("3");
  const [rRows, setRRows] = useState("5");
  const [rSeats, setRSeats] = useState("4");
  const [rNotes, setRNotes] = useState("");

  // Bulk Room Range Generator Form
  const [bulkPrefix, setBulkPrefix] = useState("AG-");
  const [bulkStart, setBulkStart] = useState("101");
  const [bulkEnd, setBulkEnd] = useState("108");
  const [bulkBuilding, setBulkBuilding] = useState("Agriculture & Science Block");
  const [bulkFloor, setBulkFloor] = useState("1st Floor");
  const [bulkCols, setBulkCols] = useState("3");
  const [bulkRows, setBulkRows] = useState("5");
  const [bulkSeats, setBulkSeats] = useState("4");

  // Subject Form
  const [sCourse, setSCourse] = useState("CSE");
  const [sSem, setSSem] = useState("1");
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sFaculty, setSFaculty] = useState("");

  // Unit Form
  const [uCode, setUCode] = useState("");
  const [uName, setUName] = useState("");
  const [uType, setUType] = useState("ADMIN_OFFICE");
  const [uLoc, setULoc] = useState("");
  const [uEmail, setUEmail] = useState("");

  // Student Form
  const [stuRoll, setStuRoll] = useState("");
  const [stuName, setStuName] = useState("");
  const [stuCourse, setStuCourse] = useState("CSE");
  const [stuSem, setStuSem] = useState("1");
  const [stuGroup, setStuGroup] = useState("1");
  const [stuEmail, setStuEmail] = useState("");
  const [stuHosteller, setStuHosteller] = useState(true);
  const [bulkStudentsText, setBulkStudentsText] = useState("");

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const fetchInstitutionData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/institution");
      if (!res.ok) throw new Error("Failed to load institution registry");
      const data = await res.json();
      setProfile(data.profile || null);
      setCourses(data.courses || []);
      setRooms(data.rooms || []);
      setSubjects(data.subjects || []);
      setUnits(data.units || []);
      setStudents(data.students || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInstitutionData();
  }, [fetchInstitutionData]);

  const postAction = async (
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/institution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "Could not save changes");
        return false;
      }
      showToast(successMsg);
      await fetchInstitutionData();
      return true;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-2xl border bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Landmark className="h-3.5 w-3.5" />
                Single Source of Truth — Master Institution Database
              </span>
              <span className="rounded-md bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                Auto-Synced Across All Dropdowns &amp; Modules
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {profile?.universityName || "C.V. Raman Global University"} — Institution Blueprint &amp; Master Registry
            </h1>
            <p className="max-w-3xl text-xs text-slate-300 sm:text-sm">
              Define your university&apos;s courses, departments, buildings, room bench blueprints, subject catalogs, and student rosters once here. Every dropdown in SmartSeat, ChronoGrid, Airtable Studio, Classroom, No-Dues, and Student Portal automatically synchronizes with this database.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={fetchInstitutionData}
              disabled={loading}
            >
              <RefreshCw
                className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Registry
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
            >
              <Link href="/dashboard/forms">
                Open SmartSeat &amp; Airtable Studio →
              </Link>
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="mt-5 grid gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Courses &amp; Branches
            </div>
            <div className="mt-1 text-2xl font-bold text-amber-300">
              {courses.length} Programs
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Campus Rooms &amp; Benches
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-400">
              {rooms.length} Rooms (
              {rooms.reduce((a, r) => a + r.totalCapacity, 0)} Seats)
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Subject &amp; Faculty Pool
            </div>
            <div className="mt-1 text-2xl font-bold text-sky-300">
              {subjects.length} Subjects
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Departments &amp; Units
            </div>
            <div className="mt-1 text-2xl font-bold text-indigo-300">
              {units.length} Active Units
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Master Student Roster
            </div>
            <div className="mt-1 text-2xl font-bold text-rose-300">
              {students.length} Students
            </div>
          </div>
        </div>
      </div>

      {/* 6-Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {(
          [
            {
              id: "COURSES",
              label: `1. Courses & Programs (${courses.length})`,
              icon: GraduationCap,
            },
            {
              id: "ROOMS",
              label: `2. Buildings, Rooms & Bench Blueprints (${rooms.length})`,
              icon: Building2,
            },
            {
              id: "SUBJECTS",
              label: `3. Subjects & Faculty Catalog (${subjects.length})`,
              icon: BookOpen,
            },
            {
              id: "UNITS",
              label: `4. Offices & Committees (${units.length})`,
              icon: Layers,
            },
            {
              id: "STUDENTS",
              label: `5. Master Student Roster (${students.length})`,
              icon: Users,
            },
            {
              id: "PROFILE",
              label: "6. University Profile",
              icon: Landmark,
            },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active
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

      {/* =================================================================== */}
      {/* UNIVERSAL 1-CLICK CSV / EXCEL SPREADSHEET BULK IMPORT WIZARD        */}
      {/* =================================================================== */}
      <Card className="border-indigo-500/40 bg-indigo-950/5 dark:bg-indigo-950/20">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">
                    Universal 1-Click Excel / CSV Bulk Onboarding Wizard
                  </h3>
                  <Badge className="bg-emerald-600 text-[10px] text-white">
                    REGISTRAR FAST-IMPORT
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Paste rows from Excel/CSV or load a ready-made template to bulk-import Courses, Rooms &amp; Benches, Subjects, or Students in 1 click.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant={showCsvWizard ? "default" : "outline"}
              onClick={() => setShowCsvWizard(!showCsvWizard)}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              {showCsvWizard ? "Hide Bulk CSV Wizard" : "Open 1-Click Bulk CSV Importer"}
            </Button>
          </div>

          {showCsvWizard && (
            <div className="mt-4 space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      {
                        id: "ROOMS",
                        label: "Bulk Rooms & Benches CSV",
                        sample:
                          "RoomNo,Building,Floor,RoomType,BenchCols,BenchesPerCol,SeatsPerBench\nAIML-201,AI & Data Science Block,2nd Floor,LECTURE_HALL,3,5,4\nAIML-202,AI & Data Science Block,2nd Floor,LECTURE_HALL,3,5,4\nBIO-101,Biotech Research Block,1st Floor,LAB,2,6,3",
                      },
                      {
                        id: "COURSES",
                        label: "Bulk Courses / Branches CSV",
                        sample:
                          "Code,FullName,Degree,Semesters,GroupsPerSem,DefaultBuilding\nDSAI,B.Tech in Data Science & AI,B.Tech,8,6,AI & Data Science Block\nBPHARM,Bachelor of Pharmacy,B.Pharm,8,4,Pharmacy & Life Sciences Block",
                      },
                      {
                        id: "SUBJECTS",
                        label: "Bulk Subjects & Faculty CSV",
                        sample:
                          "CourseCode,Semester,SubjectCode,SubjectName,FacultyName\nCSE,5,CS305,Cloud Computing & DevOps,Dr. A. K. Rath\nCSE,5,CS306,Compiler Design,Prof. S. Mohanty\nECE,5,EC305,VLSI Design,Dr. N. Patnaik",
                      },
                      {
                        id: "STUDENTS",
                        label: "Bulk Student Roster CSV",
                        sample:
                          "RollNo,Name,CourseCode,Semester,GroupNo,Email,IsHosteller\n26CSE1055,Vikramaditya Rout,CSE,1,2,vikram.rout@campus.edu,true\n26CSE1056,Shruti Dash,CSE,1,2,shruti.dash@campus.edu,false",
                      },
                    ] as const
                  ).map((preset) => (
                    <Button
                      key={preset.id}
                      type="button"
                      size="sm"
                      variant={csvTarget === preset.id ? "default" : "outline"}
                      onClick={() => {
                        setCsvTarget(preset.id);
                        setCsvRawText(preset.sample);
                      }}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
              </div>

              <Textarea
                rows={4}
                value={csvRawText}
                onChange={(e) => setCsvRawText(e.target.value)}
                className="font-mono text-xs"
                placeholder="Paste comma-separated or tab-separated Excel rows here..."
              />

              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={busy}
                  className="bg-emerald-600 text-white hover:bg-emerald-500"
                  onClick={async () => {
                    const actionMap = {
                      ROOMS: "bulkImportRooms",
                      COURSES: "bulkImportCourses",
                      SUBJECTS: "bulkImportSubjects",
                      STUDENTS: "bulkImportStudents",
                    };
                    await postAction(
                      {
                        action: actionMap[csvTarget],
                        rawText: csvRawText,
                      },
                      `Bulk-imported ${csvTarget} rows into the Master University Database!`
                    );
                  }}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  1-Click Import {csvTarget} CSV into Master Database
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* =================================================================== */}
      {/* TAB 1: COURSES, BRANCHES & ACADEMIC PROGRAMS                        */}
      {/* =================================================================== */}
      {activeTab === "COURSES" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Col: Add / Bulk Import Courses */}
          <div className="space-y-4 lg:col-span-1">
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  + Add or Update University Course / Branch
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await postAction(
                      {
                        action: "upsertCourse",
                        code: cCode,
                        name: cName,
                        degree: cDegree,
                        schoolName: cSchool,
                        totalSemesters: Number(cSems || 8),
                        groupsPerSemester: Number(cGroups || 4),
                        defaultBuilding: cBuilding,
                      },
                      `Saved Course "${cCode.toUpperCase()} — ${cName}" to Master Database (synced across all dropdowns)!`
                    );
                    if (ok) {
                      setCCode("");
                      setCName("");
                    }
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Course Code *</Label>
                      <Input
                        required
                        placeholder="e.g. BPHARM or IT"
                        value={cCode}
                        onChange={(e) => setCCode(e.target.value.toUpperCase())}
                        className="font-mono font-bold"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Degree Type</Label>
                      <Input
                        placeholder="e.g. B.Tech / B.Sc. / MBA"
                        value={cDegree}
                        onChange={(e) => setCDegree(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Full Program Name *</Label>
                    <Input
                      required
                      placeholder="e.g. Bachelor of Pharmacy"
                      value={cName}
                      onChange={(e) => setCName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">School / Faculty Name</Label>
                    <Input
                      value={cSchool}
                      onChange={(e) => setCSchool(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Total Semesters</Label>
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={cSems}
                        onChange={(e) => setCSems(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Groups per Sem (G1..GN)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={cGroups}
                        onChange={(e) => setCGroups(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Default Academic Building</Label>
                    <Input
                      value={cBuilding}
                      onChange={(e) => setCBuilding(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Save Course to Master Registry
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-sm">
                  Bulk Paste Courses (`Code, Name, Degree, Sems, Groups, Building`)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-xs">
                <Textarea
                  rows={4}
                  placeholder={`BPHARM, Bachelor of Pharmacy, B.Pharm, 8, 3, Pharmacy Block\nBBA, Bachelor of Business Admin, BBA, 6, 4, Management Block`}
                  value={bulkCoursesText}
                  onChange={(e) => setBulkCoursesText(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !bulkCoursesText.trim()}
                  onClick={async () => {
                    const ok = await postAction(
                      {
                        action: "bulkImportCourses",
                        rawText: bulkCoursesText,
                      },
                      "Bulk-imported courses into Master Database!"
                    );
                    if (ok) setBulkCoursesText("");
                  }}
                  className="w-full"
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  Import All Pasted Courses
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right 2 Cols: All Courses Table */}
          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Active University Courses &amp; Branches ({courses.length} Synced Across All Dropdowns)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Code</th>
                    <th className="p-3">Program Name</th>
                    <th className="p-3">Degree &amp; School</th>
                    <th className="p-3">Semesters</th>
                    <th className="p-3">Groups / Sem</th>
                    <th className="p-3">Default Building</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {courses.map((c) => (
                    <tr key={c.code} className="hover:bg-accent/20">
                      <td className="p-3 font-mono font-bold text-indigo-600">
                        {c.code}
                      </td>
                      <td className="p-3 font-semibold">{c.name}</td>
                      <td className="p-3">
                        <Badge variant="outline">{c.degree}</Badge>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {c.schoolName}
                        </div>
                      </td>
                      <td className="p-3">{c.totalSemesters} Sems</td>
                      <td className="p-3 font-semibold text-emerald-700">
                        {c.groupsPerSemester} Groups (G1–G{c.groupsPerSemester})
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {c.defaultBuilding}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setCCode(c.code);
                              setCName(c.name);
                              setCDegree(c.degree);
                              setCSchool(c.schoolName);
                              setCSems(String(c.totalSemesters));
                              setCGroups(String(c.groupsPerSemester));
                              setCBuilding(c.defaultBuilding);
                            }}
                          >
                            Edit
                          </Button>
                          <button
                            type="button"
                            onClick={() =>
                              postAction(
                                { action: "deleteCourse", code: c.code },
                                `Deleted course ${c.code}`
                              )
                            }
                            className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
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
      {/* TAB 2: BUILDINGS, ROOMS & CUSTOM BENCH BLUEPRINTS                   */}
      {/* =================================================================== */}
      {activeTab === "ROOMS" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Col: Single Room Add + Bulk Range Generator */}
          <div className="space-y-4 lg:col-span-1">
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  + Add / Update Single Room &amp; Bench Blueprint
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await postAction(
                      {
                        action: "upsertRoom",
                        roomNo: rNo,
                        building: rBuilding,
                        floor: rFloor,
                        roomType: rType,
                        benchColumns: Number(rCols || 3),
                        benchesPerColumn: Number(rRows || 5),
                        seatsPerBench: Number(rSeats || 4),
                        notes: rNotes,
                      },
                      `Saved Room ${rNo.toUpperCase()} (${Number(rCols) * Number(rRows) * Number(rSeats)} seats) to Master Database!`
                    );
                    if (ok) {
                      setRNo("");
                      setRNotes("");
                    }
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Room Number *</Label>
                      <Input
                        required
                        placeholder="e.g. NB-112 or AG-101"
                        value={rNo}
                        onChange={(e) => setRNo(e.target.value.toUpperCase())}
                        className="font-mono font-bold"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Floor</Label>
                      <Input
                        value={rFloor}
                        onChange={(e) => setRFloor(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Building Name *</Label>
                    <Input
                      required
                      value={rBuilding}
                      onChange={(e) => setRBuilding(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-2.5">
                    <div>
                      <Label className="text-[11px]">Bench Cols</Label>
                      <Input
                        type="number"
                        min={1}
                        max={10}
                        value={rCols}
                        onChange={(e) => setRCols(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Rows / Col</Label>
                      <Input
                        type="number"
                        min={1}
                        max={25}
                        value={rRows}
                        onChange={(e) => setRRows(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Seats / Bench</Label>
                      <Input
                        type="number"
                        min={1}
                        max={8}
                        value={rSeats}
                        onChange={(e) => setRSeats(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Notes / Default Usage</Label>
                    <Input
                      placeholder="e.g. Agriculture Lecture Hall"
                      value={rNotes}
                      onChange={(e) => setRNotes(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    Save Room to Database
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Bulk Room Range Generator */}
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  1-Click Bulk Room Generator (Add 10+ Rooms at Once)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postAction(
                      {
                        action: "bulkGenerateRooms",
                        prefix: bulkPrefix,
                        startNum: Number(bulkStart),
                        endNum: Number(bulkEnd),
                        building: bulkBuilding,
                        floor: bulkFloor,
                        benchColumns: Number(bulkCols),
                        benchesPerColumn: Number(bulkRows),
                        seatsPerBench: Number(bulkSeats),
                      },
                      `Generated rooms ${bulkPrefix}${bulkStart} to ${bulkPrefix}${bulkEnd} in ${bulkBuilding}!`
                    );
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs">Prefix</Label>
                      <Input
                        value={bulkPrefix}
                        onChange={(e) =>
                          setBulkPrefix(e.target.value.toUpperCase())
                        }
                        className="font-mono font-bold"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Start No</Label>
                      <Input
                        type="number"
                        value={bulkStart}
                        onChange={(e) => setBulkStart(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">End No</Label>
                      <Input
                        type="number"
                        value={bulkEnd}
                        onChange={(e) => setBulkEnd(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Building Name</Label>
                    <Input
                      value={bulkBuilding}
                      onChange={(e) => setBulkBuilding(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-[11px]">Bench Cols</Label>
                      <Input
                        type="number"
                        value={bulkCols}
                        onChange={(e) => setBulkCols(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Rows / Col</Label>
                      <Input
                        type="number"
                        value={bulkRows}
                        onChange={(e) => setBulkRows(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Seats / Bench</Label>
                      <Input
                        type="number"
                        value={bulkSeats}
                        onChange={(e) => setBulkSeats(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={busy}
                    className="w-full font-bold"
                  >
                    Generate Rooms {bulkPrefix}
                    {bulkStart} – {bulkPrefix}
                    {bulkEnd}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Right 2 Cols: Rooms Table */}
          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                All Campus Rooms &amp; Custom Bench Structures ({rooms.length} Rooms)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Room No</th>
                    <th className="p-3">Building &amp; Floor</th>
                    <th className="p-3">Bench Structure</th>
                    <th className="p-3">Seats / Bench</th>
                    <th className="p-3">Total Capacity</th>
                    <th className="p-3">Notes</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rooms.map((r) => (
                    <tr key={r.roomNo} className="hover:bg-accent/20">
                      <td className="p-3 font-mono font-bold text-indigo-600">
                        {r.roomNo}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{r.building}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {r.floor}
                        </div>
                      </td>
                      <td className="p-3">
                        {r.benchColumns} Cols × {r.benchesPerColumn} Rows ={" "}
                        <strong>{r.totalBenches} Benches</strong>
                      </td>
                      <td className="p-3">
                        <Badge variant="secondary">
                          {r.seatsPerBench}-Seater
                        </Badge>
                      </td>
                      <td className="p-3 font-bold text-emerald-700">
                        {r.totalCapacity} Seats
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {r.notes || "—"}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setRNo(r.roomNo);
                              setRBuilding(r.building);
                              setRFloor(r.floor);
                              setRType(r.roomType);
                              setRCols(String(r.benchColumns));
                              setRRows(String(r.benchesPerColumn));
                              setRSeats(String(r.seatsPerBench));
                              setRNotes(r.notes || "");
                            }}
                          >
                            Edit
                          </Button>
                          <button
                            type="button"
                            onClick={() =>
                              postAction(
                                { action: "deleteRoom", roomNo: r.roomNo },
                                `Deleted room ${r.roomNo}`
                              )
                            }
                            className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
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
      {/* TAB 3: SUBJECTS & FACULTY CATALOG                                   */}
      {/* =================================================================== */}
      {activeTab === "SUBJECTS" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="h-fit lg:col-span-1">
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-base">
                + Add Subject &amp; Faculty Mapping
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: "addSubject",
                      courseCode: sCourse,
                      semester: Number(sSem),
                      subjectCode: sCode,
                      subjectName: sName,
                      facultyName: sFaculty,
                    },
                    `Added ${sCode} (${sName}) to ${sCourse} Sem ${sSem}!`
                  );
                  if (ok) {
                    setSCode("");
                    setSName("");
                    setSFaculty("");
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Course / Branch</Label>
                    <select
                      value={sCourse}
                      onChange={(e) => setSCourse(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs font-bold"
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
                      max={12}
                      value={sSem}
                      onChange={(e) => setSSem(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Subject Code *</Label>
                  <Input
                    required
                    placeholder="e.g. AGRO302 or CS205"
                    value={sCode}
                    onChange={(e) => setSCode(e.target.value.toUpperCase())}
                    className="font-mono font-bold"
                  />
                </div>
                <div>
                  <Label className="text-xs">Subject Name *</Label>
                  <Input
                    required
                    placeholder="e.g. Soil Fertility & Nutrient Management"
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Assigned Teacher / Faculty *</Label>
                  <Input
                    required
                    placeholder="e.g. Dr. B. K. Sahoo"
                    value={sFaculty}
                    onChange={(e) => setSFaculty(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                >
                  Add Subject to Course Catalog
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Master Subject &amp; Faculty Catalog ({subjects.length} Subjects)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Course &amp; Sem</th>
                    <th className="p-3">Subject Code</th>
                    <th className="p-3">Subject Title</th>
                    <th className="p-3">Assigned Faculty</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {subjects.map((s) => (
                    <tr key={s.id} className="hover:bg-accent/20">
                      <td className="p-3">
                        <Badge variant="outline">
                          {s.courseCode} · Sem {s.semester}
                        </Badge>
                      </td>
                      <td className="p-3 font-mono font-bold text-indigo-600">
                        {s.subjectCode}
                      </td>
                      <td className="p-3 font-semibold">{s.subjectName}</td>
                      <td className="p-3 text-muted-foreground">
                        {s.facultyName}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() =>
                            postAction(
                              { action: "deleteSubject", id: s.id },
                              `Removed subject ${s.subjectCode}`
                            )
                          }
                          className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
      {/* TAB 4: OFFICES, SERVICES & COMMITTEES                               */}
      {/* =================================================================== */}
      {activeTab === "UNITS" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="h-fit lg:col-span-1">
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-base">
                + Add Administrative Office / Committee
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: "upsertUnit",
                      code: uCode,
                      name: uName,
                      type: uType,
                      location: uLoc,
                      email: uEmail,
                    },
                    `Saved Unit ${uCode.toUpperCase()} — ${uName}!`
                  );
                  if (ok) {
                    setUCode("");
                    setUName("");
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Unit Code *</Label>
                    <Input
                      required
                      placeholder="e.g. DSW or SEC"
                      value={uCode}
                      onChange={(e) => setUCode(e.target.value.toUpperCase())}
                      className="font-mono font-bold"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Category</Label>
                    <select
                      value={uType}
                      onChange={(e) => setUType(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="ADMIN_OFFICE">Administrative Office</option>
                      <option value="SUPPORT_SERVICE">Support Service</option>
                      <option value="STATUTORY_COMMITTEE">
                        Statutory Committee
                      </option>
                      <option value="ACADEMIC">Academic Department</option>
                    </select>
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Unit / Office Name *</Label>
                  <Input
                    required
                    placeholder="e.g. Dean of Student Welfare"
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Office Location</Label>
                  <Input
                    placeholder="e.g. Student Activity Centre, 1st Floor"
                    value={uLoc}
                    onChange={(e) => setULoc(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Official Email</Label>
                  <Input
                    placeholder="e.g. dsw@campus.edu"
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                >
                  Save Office / Unit
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                All University Units, Offices &amp; Committees ({units.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Code</th>
                    <th className="p-3">Unit Name</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Location &amp; Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {units.map((u) => (
                    <tr key={u.id} className="hover:bg-accent/20">
                      <td className="p-3 font-mono font-bold text-indigo-600">
                        {u.code}
                      </td>
                      <td className="p-3 font-semibold">{u.name}</td>
                      <td className="p-3">
                        <Badge variant="outline">{u.type}</Badge>
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {u.location || "Campus"} {u.email ? `· ${u.email}` : ""}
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
      {/* TAB 5: MASTER STUDENT ROSTER & BULK ONBOARDING                      */}
      {/* =================================================================== */}
      {activeTab === "STUDENTS" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-1">
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base">
                  + Enroll Student into Any Course &amp; Group
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await postAction(
                      {
                        action: "addStudent",
                        rollNo: stuRoll,
                        name: stuName,
                        courseCode: stuCourse,
                        semester: Number(stuSem),
                        groupNo: Number(stuGroup),
                        email: stuEmail,
                        isHosteller: stuHosteller,
                      },
                      `Enrolled ${stuName} (${stuRoll}) into ${stuCourse} Sem ${stuSem} · Group ${stuGroup}!`
                    );
                    if (ok) {
                      setStuRoll("");
                      setStuName("");
                      setStuEmail("");
                    }
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Roll Number *</Label>
                      <Input
                        required
                        placeholder="e.g. 2502020001"
                        value={stuRoll}
                        onChange={(e) => setStuRoll(e.target.value)}
                        className="font-mono font-bold"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Course / Branch *</Label>
                      <select
                        value={stuCourse}
                        onChange={(e) => setStuCourse(e.target.value)}
                        className="h-9 w-full rounded-md border bg-background px-2 text-xs font-bold"
                      >
                        {courses.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Student Full Name *</Label>
                    <Input
                      required
                      placeholder="e.g. Ananya Mohapatra"
                      value={stuName}
                      onChange={(e) => setStuName(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Semester</Label>
                      <Input
                        type="number"
                        min={1}
                        max={10}
                        value={stuSem}
                        onChange={(e) => setStuSem(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Group No (1..10)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={stuGroup}
                        onChange={(e) => setStuGroup(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">College Email (Optional)</Label>
                    <Input
                      placeholder="Auto-generated if left blank"
                      value={stuEmail}
                      onChange={(e) => setStuEmail(e.target.value)}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={stuHosteller}
                      onChange={(e) => setStuHosteller(e.target.checked)}
                    />
                    Hostel Resident
                  </label>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                  >
                    Enroll Student &amp; Sync No-Dues / SmartSeat
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-sm">
                  Bulk Paste Students (`RollNo, Name, CourseCode, Sem, GroupNo`)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-xs">
                <Textarea
                  rows={4}
                  placeholder={`2502020001, Ananya Mohapatra, BSC_AG, 3, 1\n2507020071, Siddharth Dash, BSC_FSC, 3, 1`}
                  value={bulkStudentsText}
                  onChange={(e) => setBulkStudentsText(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !bulkStudentsText.trim()}
                  onClick={async () => {
                    const ok = await postAction(
                      {
                        action: "bulkImportStudents",
                        rawText: bulkStudentsText,
                      },
                      "Bulk-imported students into Master Roster!"
                    );
                    if (ok) setBulkStudentsText("");
                  }}
                  className="w-full"
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  Import Pasted Students
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-x-auto lg:col-span-2">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Master Student Roster ({students.length} Students)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <th className="p-3">Roll No</th>
                    <th className="p-3">Student Name</th>
                    <th className="p-3">Course / Program</th>
                    <th className="p-3">Semester &amp; Group</th>
                    <th className="p-3">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {students.map((s) => (
                    <tr key={s.rollNo} className="hover:bg-accent/20">
                      <td className="p-3 font-mono font-bold text-indigo-600">
                        {s.rollNo}
                      </td>
                      <td className="p-3 font-semibold">{s.name}</td>
                      <td className="p-3">
                        <Badge variant="outline">{s.courseCode}</Badge>{" "}
                        <span className="text-muted-foreground">
                          {s.courseName}
                        </span>
                      </td>
                      <td className="p-3 font-medium">
                        Sem {s.semester} · {s.section}
                      </td>
                      <td className="p-3 text-muted-foreground">{s.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 6: UNIVERSITY PROFILE                                           */}
      {/* =================================================================== */}
      {activeTab === "PROFILE" && profile && (
        <Card className="max-w-2xl">
          <CardHeader className="border-b pb-3">
            <CardTitle className="text-base">
              Institution Identity &amp; Academic Session Defaults
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postAction(
                  {
                    action: "updateProfile",
                    ...profile,
                  },
                  "Updated University Profile!"
                );
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Label className="text-xs">University / Institution Name</Label>
                  <Input
                    value={profile.universityName}
                    onChange={(e) =>
                      setProfile({ ...profile, universityName: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Short Code</Label>
                  <Input
                    value={profile.shortCode}
                    onChange={(e) =>
                      setProfile({ ...profile, shortCode: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Academic Year</Label>
                  <Input
                    value={profile.academicYear}
                    onChange={(e) =>
                      setProfile({ ...profile, academicYear: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Active Term Label</Label>
                  <Input
                    value={profile.activeTerm}
                    onChange={(e) =>
                      setProfile({ ...profile, activeTerm: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">City &amp; State</Label>
                  <Input
                    value={profile.cityState}
                    onChange={(e) =>
                      setProfile({ ...profile, cityState: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Default Students per Group</Label>
                  <Input
                    type="number"
                    value={profile.defaultGroupSize}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        defaultGroupSize: Number(e.target.value || 60),
                      })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Default Groups per Semester</Label>
                  <Input
                    type="number"
                    value={profile.defaultGroupsPerSem}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        defaultGroupsPerSem: Number(e.target.value || 10),
                      })
                    }
                  />
                </div>
              </div>
              <Button
                type="submit"
                disabled={busy}
                className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
              >
                <Save className="mr-1.5 h-4 w-4" />
                Save University Profile
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
