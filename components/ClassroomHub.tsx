"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  BookOpen,
  Plus,
  Users,
  FileText,
  Upload,
  Download,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  MessageSquare,
  Send,
  Copy,
  Check,
  RefreshCw,
  FolderPlus,
  Award,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Paperclip,
  Link2,
  Trash2,
  UserPlus,
  GraduationCap,
  ClipboardList,
  HelpCircle,
  FileSpreadsheet,
  Eye,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface AcademicUnitOption {
  id: string;
  name: string;
  code: string;
}

export interface ClassroomSummary {
  id: string;
  name: string;
  subjectCode: string | null;
  section: string | null;
  room: string | null;
  semester: number | null;
  description: string | null;
  joinCode: string;
  bannerTheme: string;
  unit: { id: string; name: string; code: string } | null;
  createdBy: { id: string; name: string; email: string };
  memberCount: number;
  itemCount: number;
  myRole: "TEACHER" | "CO_TEACHER" | "STUDENT" | null;
  canManage: boolean;
  upcomingWork: {
    id: string;
    title: string;
    type: string;
    dueDate: string | null;
    points: number | null;
    mySubmission?: {
      id: string;
      status: "ASSIGNED" | "TURNED_IN" | "GRADED" | "RETURNED";
      grade: number | null;
      isLate: boolean;
      turnedInAt: string | null;
    } | null;
    turnedInCount?: number;
  }[];
}

interface AttachmentItem {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  url: string | null;
  createdAt: string;
}

interface CommentItem {
  id: string;
  itemId: string;
  submissionId: string | null;
  authorId: string;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: string;
}

interface SubmissionItem {
  id: string;
  itemId: string;
  studentId: string;
  status: "ASSIGNED" | "TURNED_IN" | "GRADED" | "RETURNED";
  textResponse: string | null;
  isLate: boolean;
  turnedInAt: string | null;
  grade: number | null;
  feedback: string | null;
  updatedAt: string;
  student?: {
    id: string;
    name: string;
    email: string;
    studentProfile?: {
      rollNo: string;
      section: string | null;
      currentSemester: number;
    } | null;
  };
  files: AttachmentItem[];
}

interface ClassroomItemFull {
  id: string;
  classroomId: string;
  topicId: string | null;
  topic: { id: string; name: string } | null;
  authorId: string;
  author: { id: string; name: string; email: string; role: string };
  type:
    | "ANNOUNCEMENT"
    | "ASSIGNMENT"
    | "QUIZ_ASSIGNMENT"
    | "MATERIAL"
    | "QUESTION";
  title: string;
  description: string;
  points: number | null;
  dueDate: string | null;
  allowLateTurnIn: boolean;
  isPinned: boolean;
  createdAt: string;
  attachments: AttachmentItem[];
  comments: CommentItem[];
  submissions: SubmissionItem[];
}

interface EnrollmentMember {
  id: string;
  role: "TEACHER" | "CO_TEACHER" | "STUDENT";
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    attendance?: { percentage: number; term: string }[];
    studentProfile?: {
      rollNo: string;
      currentSemester: number;
      section: string | null;
      cgpa?: number;
      activeBacklogs?: number;
      proctorName?: string | null;
      branch?: { code: string; name: string } | null;
    } | null;
  };
}

interface ClassroomDetail {
  id: string;
  name: string;
  subjectCode: string | null;
  section: string | null;
  room: string | null;
  semester: number | null;
  description: string | null;
  joinCode: string;
  bannerTheme: string;
  allowStudentPosts: boolean;
  allowStudentComments: boolean;
  unit: { id: string; name: string; code: string } | null;
  createdBy: { id: string; name: string; email: string };
  topics: { id: string; name: string; sortOrder: number }[];
  enrollments: EnrollmentMember[];
  items: ClassroomItemFull[];
}

const BANNER_THEMES: Record<
  string,
  { bg: string; badge: string; label: string }
> = {
  indigo: {
    bg: "from-indigo-600 via-blue-600 to-indigo-800",
    badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200",
    label: "Indigo Blue",
  },
  emerald: {
    bg: "from-emerald-600 via-teal-600 to-emerald-800",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
    label: "Emerald Green",
  },
  amber: {
    bg: "from-amber-600 via-orange-600 to-amber-800",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
    label: "Amber Gold",
  },
  rose: {
    bg: "from-rose-600 via-pink-600 to-rose-800",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
    label: "Crimson Rose",
  },
  cyan: {
    bg: "from-cyan-600 via-sky-600 to-blue-800",
    badge: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200",
    label: "Ocean Cyan",
  },
  violet: {
    bg: "from-violet-600 via-purple-600 to-indigo-900",
    badge: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
    label: "Royal Violet",
  },
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "Link";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function itemTypeMeta(type: ClassroomItemFull["type"]) {
  switch (type) {
    case "ASSIGNMENT":
      return {
        label: "Assignment",
        icon: ClipboardList,
        color: "bg-blue-600 text-white",
      };
    case "QUIZ_ASSIGNMENT":
      return {
        label: "Quiz Assignment",
        icon: Award,
        color: "bg-purple-600 text-white",
      };
    case "MATERIAL":
      return {
        label: "Study Material",
        icon: BookOpen,
        color: "bg-emerald-600 text-white",
      };
    case "QUESTION":
      return {
        label: "Question",
        icon: HelpCircle,
        color: "bg-amber-600 text-white",
      };
    default:
      return {
        label: "Announcement",
        icon: MessageSquare,
        color: "bg-slate-600 text-white",
      };
  }
}

export function ClassroomHub({
  initialClassId,
  isStudentPortal = false,
}: {
  initialClassId?: string | null;
  isStudentPortal?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [academicUnits, setAcademicUnits] = useState<AcademicUnitOption[]>([]);
  const [viewer, setViewer] = useState<{
    id: string;
    name: string;
    email: string;
    role: string;
    studentProfile?: {
      rollNo: string;
      branchUnitId: string;
      currentSemester: number;
      section: string | null;
    } | null;
  } | null>(null);

  // Navigation state
  const [homeView, setHomeView] = useState<"CLASSES" | "TODO">("CLASSES");
  const [selectedClassId, setSelectedClassId] = useState<string | null>(
    initialClassId || null
  );
  const [activeTab, setActiveTab] = useState<
    "STREAM" | "CLASSWORK" | "PEOPLE" | "GRADES" | "ATTENDANCE"
  >("STREAM");
  const [lectureDate, setLectureDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [lectureTopic, setLectureTopic] = useState<string>(
    "Module 3: Dynamic Programming & Shortest Paths"
  );
  const [rollCallMap, setRollCallMap] = useState<
    Record<string, "PRESENT" | "ABSENT" | "LATE" | "MEDICAL">
  >({});
  const [postRollCallToStream, setPostRollCallToStream] = useState(true);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [syncingRectaAirtable, setSyncingRectaAirtable] = useState(false);
  const [activeOtpSession, setActiveOtpSession] = useState<{
    id: string;
    otpCode: string | null;
    lectureDate: string;
    topicCovered: string;
    expiresAt: string;
    checkedInCount: number;
    alreadyCheckedIn: boolean;
  } | null>(null);
  const [studentOtpInput, setStudentOtpInput] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [activeDetail, setActiveDetail] = useState<ClassroomDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [canManageCurrent, setCanManageCurrent] = useState(false);

  // Modals & Drawers
  const [showCreateClassModal, setShowCreateClassModal] = useState(false);
  const [showJoinClassModal, setShowJoinClassModal] = useState(false);
  const [showCreateItemModal, setShowCreateItemModal] = useState(false);
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>("ALL");
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Create Classroom Form state
  const [newClassName, setNewClassName] = useState("");
  const [newSubjectCode, setNewSubjectCode] = useState("");
  const [newSection, setNewSection] = useState("");
  const [newRoom, setNewRoom] = useState("");
  const [newSemester, setNewSemester] = useState("5");
  const [newUnitId, setNewUnitId] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newBannerTheme, setNewBannerTheme] = useState("indigo");
  const [autoEnrollCohort, setAutoEnrollCohort] = useState(true);
  const [submittingClass, setSubmittingClass] = useState(false);

  // Join Class Form state
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joiningClass, setJoiningClass] = useState(false);

  // Stream quick announcement state
  const [streamText, setStreamText] = useState("");
  const [streamFiles, setStreamFiles] = useState<File[]>([]);
  const [streamLinkUrl, setStreamLinkUrl] = useState("");
  const [streamLinkTitle, setStreamLinkTitle] = useState("");
  const [streamLinks, setStreamLinks] = useState<{ title: string; url: string }[]>([]);
  const [postingStream, setPostingStream] = useState(false);

  // Create Classwork Item Modal state
  const [cwType, setCwType] = useState<ClassroomItemFull["type"]>("ASSIGNMENT");
  const [cwTitle, setCwTitle] = useState("");
  const [cwDescription, setCwDescription] = useState("");
  const [cwTopicId, setCwTopicId] = useState("");
  const [cwNewTopicName, setCwNewTopicName] = useState("");
  const [cwPoints, setCwPoints] = useState("100");
  const [cwDueDate, setCwDueDate] = useState("");
  const [cwAllowLate, setCwAllowLate] = useState(true);
  const [cwFiles, setCwFiles] = useState<File[]>([]);
  const [cwLinkTitle, setCwLinkTitle] = useState("");
  const [cwLinkUrl, setCwLinkUrl] = useState("");
  const [cwLinks, setCwLinks] = useState<{ title: string; url: string }[]>([]);
  const [creatingCw, setCreatingCw] = useState(false);

  // Student Turn-In state per item
  const [turnInText, setTurnInText] = useState<Record<string, string>>({});
  const [turnInFiles, setTurnInFiles] = useState<Record<string, File[]>>({});
  const [turnInLinkUrl, setTurnInLinkUrl] = useState<Record<string, string>>({});
  const [submittingTurnIn, setSubmittingTurnIn] = useState<string | null>(null);

  // Teacher Grading state per submission (`${itemId}_${studentId}`)
  const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});
  const [feedbackInputs, setFeedbackInputs] = useState<Record<string, string>>({});
  const [savingGradeKey, setSavingGradeKey] = useState<string | null>(null);

  // Comments state per item
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [postingCommentId, setPostingCommentId] = useState<string | null>(null);

  // People tab invite state
  const [inviteIdentifier, setInviteIdentifier] = useState("");
  const [inviteRole, setInviteRole] = useState<"STUDENT" | "CO_TEACHER">("STUDENT");
  const [invitingMember, setInvitingMember] = useState(false);
  const [syncingRoster, setSyncingRoster] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const fetchClassrooms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/classrooms");
      if (!res.ok) throw new Error("Failed to load classrooms");
      const data = await res.json();
      setClassrooms(data.classrooms || []);
      setAcademicUnits(data.academicUnits || []);
      setViewer(data.viewer || null);
      if (data.academicUnits?.length > 0 && !newUnitId) {
        setNewUnitId(data.academicUnits[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [newUnitId]);

  const fetchClassroomDetail = useCallback(async (classId: string) => {
    setDetailLoading(true);
    try {
      const [res, otpRes] = await Promise.all([
        fetch(`/api/classrooms/${classId}`),
        fetch(`/api/classrooms/${classId}/checkin`),
      ]);
      if (otpRes.ok) {
        const otpData = await otpRes.json();
        setActiveOtpSession(otpData.activeCheckIn || null);
      }
      if (!res.ok) throw new Error("Failed to load classroom");
      const data = await res.json();
      setActiveDetail(data.classroom);
      setCanManageCurrent(Boolean(data.canManage));
    } catch (err) {
      console.error(err);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClassrooms();
  }, [fetchClassrooms]);

  useEffect(() => {
    if (selectedClassId) {
      fetchClassroomDetail(selectedClassId);
    } else {
      setActiveDetail(null);
    }
  }, [selectedClassId, fetchClassroomDetail]);

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    showToast(`Copied class code: ${code}`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    setSubmittingClass(true);
    try {
      const res = await fetch("/api/classrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newClassName,
          subjectCode: newSubjectCode,
          section: newSection,
          room: newRoom,
          semester: newSemester ? Number(newSemester) : null,
          unitId: newUnitId || null,
          description: newDescription,
          bannerTheme: newBannerTheme,
          autoEnrollCohort,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Could not create classroom");
        return;
      }
      setShowCreateClassModal(false);
      setNewClassName("");
      setNewSubjectCode("");
      setNewSection("");
      setNewRoom("");
      setNewDescription("");
      showToast(
        `Created "${data.classroom.name}" (${data.enrolledStudents || 0} cohort students auto-enrolled)`
      );
      await fetchClassrooms();
      setSelectedClassId(data.classroom.id);
    } finally {
      setSubmittingClass(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setJoiningClass(true);
    try {
      const res = await fetch("/api/classrooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joinCode: joinCodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Invalid class code");
        return;
      }
      setShowJoinClassModal(false);
      setJoinCodeInput("");
      showToast(`Joined "${data.classroomName}"!`);
      await fetchClassrooms();
      setSelectedClassId(data.classroomId);
    } finally {
      setJoiningClass(false);
    }
  };

  const handlePostStreamAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || (!streamText.trim() && streamFiles.length === 0)) return;
    setPostingStream(true);
    try {
      const form = new FormData();
      form.append("type", "ANNOUNCEMENT");
      form.append(
        "title",
        streamText.trim().slice(0, 80) || "Class Announcement"
      );
      form.append("description", streamText.trim());
      if (streamLinks.length > 0) {
        form.append("links", JSON.stringify(streamLinks));
      }
      streamFiles.forEach((f) => form.append("files", f));

      const res = await fetch(`/api/classrooms/${selectedClassId}/items`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to post announcement");
        return;
      }
      setStreamText("");
      setStreamFiles([]);
      setStreamLinks([]);
      showToast("Posted to class stream & notified students");
      await fetchClassroomDetail(selectedClassId);
    } finally {
      setPostingStream(false);
    }
  };

  const handleCreateClassworkItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !cwTitle.trim()) return;
    setCreatingCw(true);
    try {
      const form = new FormData();
      form.append("type", cwType);
      form.append("title", cwTitle.trim());
      form.append("description", cwDescription.trim());
      if (cwTopicId && cwTopicId !== "__NEW__") {
        form.append("topicId", cwTopicId);
      } else if (cwNewTopicName.trim()) {
        form.append("topicName", cwNewTopicName.trim());
      }
      if (
        cwType === "ASSIGNMENT" ||
        cwType === "QUIZ_ASSIGNMENT" ||
        cwType === "QUESTION"
      ) {
        form.append("points", cwPoints || "100");
        if (cwDueDate) form.append("dueDate", cwDueDate);
        form.append("allowLateTurnIn", String(cwAllowLate));
      }
      if (cwLinks.length > 0) {
        form.append("links", JSON.stringify(cwLinks));
      }
      cwFiles.forEach((f) => form.append("files", f));

      const res = await fetch(`/api/classrooms/${selectedClassId}/items`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to create classwork");
        return;
      }
      setShowCreateItemModal(false);
      setCwTitle("");
      setCwDescription("");
      setCwFiles([]);
      setCwLinks([]);
      setCwNewTopicName("");
      showToast(`Published "${cwTitle}" & notified enrolled students!`);
      await fetchClassroomDetail(selectedClassId);
    } finally {
      setCreatingCw(false);
    }
  };

  const handleStudentTurnIn = async (
    itemId: string,
    action: "TURN_IN" | "UNSUBMIT" = "TURN_IN"
  ) => {
    if (!selectedClassId) return;
    setSubmittingTurnIn(itemId);
    try {
      const form = new FormData();
      form.append("action", action);
      form.append("textResponse", turnInText[itemId] || "");
      const linkVal = (turnInLinkUrl[itemId] || "").trim();
      if (linkVal) {
        form.append(
          "links",
          JSON.stringify([{ title: linkVal, url: linkVal }])
        );
      }
      (turnInFiles[itemId] || []).forEach((f) => form.append("files", f));

      const res = await fetch(
        `/api/classrooms/${selectedClassId}/items/${itemId}/submissions`,
        {
          method: "POST",
          body: form,
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to update submission");
        return;
      }
      setTurnInFiles((prev) => ({ ...prev, [itemId]: [] }));
      setTurnInLinkUrl((prev) => ({ ...prev, [itemId]: "" }));
      showToast(
        action === "UNSUBMIT"
          ? "Submission withdrawn — you can attach new files and turn in again."
          : "Work turned in!"
      );
      await fetchClassroomDetail(selectedClassId);
    } finally {
      setSubmittingTurnIn(null);
    }
  };

  const handleTeacherGrade = async (itemId: string, studentId: string) => {
    if (!selectedClassId) return;
    const key = `${itemId}_${studentId}`;
    setSavingGradeKey(key);
    try {
      const gradeVal = gradeInputs[key];
      const feedbackVal = feedbackInputs[key];
      const res = await fetch(
        `/api/classrooms/${selectedClassId}/items/${itemId}/submissions`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            grade: gradeVal !== undefined && gradeVal !== "" ? Number(gradeVal) : null,
            feedback: feedbackVal ?? "",
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to save grade");
        return;
      }
      showToast("Grade & feedback returned to student!");
      await fetchClassroomDetail(selectedClassId);
    } finally {
      setSavingGradeKey(null);
    }
  };

  const handleAddComment = async (itemId: string) => {
    if (!selectedClassId) return;
    const text = (commentInputs[itemId] || "").trim();
    if (!text) return;
    setPostingCommentId(itemId);
    try {
      const res = await fetch(`/api/classrooms/${selectedClassId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, body: text }),
      });
      if (res.ok) {
        setCommentInputs((prev) => ({ ...prev, [itemId]: "" }));
        await fetchClassroomDetail(selectedClassId);
      }
    } finally {
      setPostingCommentId(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!selectedClassId) return;
    const res = await fetch(
      `/api/classrooms/${selectedClassId}/items?itemId=${itemId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      showToast("Item deleted");
      await fetchClassroomDetail(selectedClassId);
    }
  };

  const handleSyncRoster = async () => {
    if (!selectedClassId) return;
    setSyncingRoster(true);
    try {
      const res = await fetch(`/api/classrooms/${selectedClassId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncCohort" }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Synced cohort roster: ${data.addedCount} new students added (${data.totalMatched} matched)`
        );
        await fetchClassroomDetail(selectedClassId);
      }
    } finally {
      setSyncingRoster(false);
    }
  };

  const handleSaveLectureAttendance = async () => {
    if (!selectedClassId || !activeDetail) return;
    setSavingAttendance(true);
    try {
      const students = activeDetail.enrollments.filter((e) => e.role === "STUDENT");
      const records = students.map((s) => ({
        studentId: s.user.id,
        status: rollCallMap[s.user.id] || "PRESENT",
      }));
      const res = await fetch(`/api/classrooms/${selectedClassId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "recordLectureAttendance",
          lectureDate,
          topicCovered: lectureTopic,
          records,
          postSummaryToStream: postRollCallToStream,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Recorded lecture attendance for ${data.updatedCount} students (${data.rectaRiskCount} below 75% Recta threshold)!`
        );
        await fetchClassroomDetail(selectedClassId);
      }
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSyncRectaToAirtable = async () => {
    if (!selectedClassId) return;
    setSyncingRectaAirtable(true);
    try {
      const res = await fetch(`/api/classrooms/${selectedClassId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncRectaToAirtable" }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          `Published "${data.title}" (${data.rowCount} students) to Inter-Department Airtable Studio!`
        );
      }
    } finally {
      setSyncingRectaAirtable(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !inviteIdentifier.trim()) return;
    setInvitingMember(true);
    try {
      const res = await fetch(`/api/classrooms/${selectedClassId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "enrollMember",
          identifier: inviteIdentifier.trim(),
          role: inviteRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Could not enroll user");
        return;
      }
      setInviteIdentifier("");
      showToast(`Added ${data.user.name} as ${inviteRole}`);
      await fetchClassroomDetail(selectedClassId);
    } finally {
      setInvitingMember(false);
    }
  };

  const handleExportGradebookCsv = () => {
    if (!activeDetail) return;
    const gradableItems = activeDetail.items.filter(
      (i) =>
        i.type === "ASSIGNMENT" ||
        i.type === "QUIZ_ASSIGNMENT" ||
        i.type === "QUESTION"
    );
    const students = activeDetail.enrollments.filter((e) => e.role === "STUDENT");

    const headers = [
      "Roll No",
      "Student Name",
      "Email",
      "Section",
      ...gradableItems.map((i) => `${i.title} (${i.points ?? 100})`),
      "Average %",
    ];

    const rows = students.map((s) => {
      const roll = s.user.studentProfile?.rollNo || "-";
      const sec = s.user.studentProfile?.section || "-";
      let earned = 0;
      let possible = 0;

      const scores = gradableItems.map((item) => {
        const sub = item.submissions.find((sb) => sb.studentId === s.user.id);
        if (!sub) return "Missing";
        if (sub.grade != null) {
          earned += sub.grade;
          possible += item.points ?? 100;
          return String(sub.grade);
        }
        return sub.status === "TURNED_IN" ? "Turned In (Ungraded)" : "Assigned";
      });

      const avg =
        possible > 0 ? `${((earned / possible) * 100).toFixed(1)}%` : "-";
      return [roll, s.user.name, s.user.email, sec, ...scores, avg];
    });

    const csv = [headers, ...rows]
      .map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${
      activeDetail.subjectCode || activeDetail.name
    }_Gradebook.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // All upcoming / to-do items across all classrooms
  const allToDoItems = useMemo(() => {
    const list: {
      classroomId: string;
      classroomName: string;
      subjectCode: string | null;
      bannerTheme: string;
      itemId: string;
      title: string;
      type: string;
      dueDate: string | null;
      points: number | null;
      status: string;
      grade: number | null;
      isLate: boolean;
      turnedInCount?: number;
    }[] = [];

    for (const c of classrooms) {
      for (const w of c.upcomingWork) {
        const sub = w.mySubmission;
        const isPastDue = w.dueDate
          ? new Date(w.dueDate).getTime() < Date.now()
          : false;
        let status = "ASSIGNED";
        if (sub?.status === "GRADED" || sub?.status === "RETURNED") {
          status = "GRADED";
        } else if (sub?.status === "TURNED_IN") {
          status = "TURNED_IN";
        } else if (isPastDue) {
          status = "MISSING";
        }
        list.push({
          classroomId: c.id,
          classroomName: c.name,
          subjectCode: c.subjectCode,
          bannerTheme: c.bannerTheme,
          itemId: w.id,
          title: w.title,
          type: w.type,
          dueDate: w.dueDate,
          points: w.points,
          status,
          grade: sub?.grade ?? null,
          isLate: sub?.isLate ?? false,
          turnedInCount: w.turnedInCount,
        });
      }
    }
    return list;
  }, [classrooms]);

  const canCreateClasses =
    viewer?.role && viewer.role !== "STUDENT";

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          {toastMessage}
        </div>
      )}

      {/* Top Classroom Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-3">
          {selectedClassId && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedClassId(null);
                setActiveTab("STREAM");
              }}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              All Classes
            </Button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
              <h1 className="text-2xl font-bold tracking-tight">
                {activeDetail ? activeDetail.name : "CampusSync Classroom"}
              </h1>
              {activeDetail?.subjectCode && (
                <span className="rounded-md bg-indigo-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                  {activeDetail.subjectCode}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {activeDetail
                ? `${activeDetail.unit?.name || "General Course"}${
                    activeDetail.semester ? ` · Semester ${activeDetail.semester}` : ""
                  }${activeDetail.section ? ` · Sec ${activeDetail.section}` : ""}`
                : "Google Classroom-style course hub — share lecture notes, post assignments, turn in work, and track grades in one place."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!selectedClassId && (
            <div className="flex rounded-lg border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setHomeView("CLASSES")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  homeView === "CLASSES"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Classes ({classrooms.length})
              </button>
              <button
                type="button"
                onClick={() => setHomeView("TODO")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  homeView === "TODO"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {viewer?.role === "STUDENT" ? "To-Do & Deadlines" : "Assignment Tracker"}{" "}
                ({allToDoItems.length})
              </button>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowJoinClassModal(true)}
          >
            <UserPlus className="mr-1.5 h-4 w-4" />
            Join Class by Code
          </Button>

          {canCreateClasses && (
            <Button
              size="sm"
              onClick={() => setShowCreateClassModal(true)}
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Create Class
            </Button>
          )}
        </div>
      </div>

      {/* VIEW 1: ALL CLASSES GRID OR TO-DO LIST */}
      {!selectedClassId && (
        <>
          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-64 animate-pulse rounded-xl border bg-muted/40"
                />
              ))}
            </div>
          ) : homeView === "TODO" ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium uppercase text-muted-foreground">
                      Assigned / Upcoming
                    </div>
                    <div className="mt-1 text-2xl font-bold text-blue-600">
                      {allToDoItems.filter((i) => i.status === "ASSIGNED").length}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium uppercase text-muted-foreground">
                      Missing / Past Due
                    </div>
                    <div className="mt-1 text-2xl font-bold text-red-600">
                      {allToDoItems.filter((i) => i.status === "MISSING").length}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium uppercase text-muted-foreground">
                      Turned In & Graded
                    </div>
                    <div className="mt-1 text-2xl font-bold text-emerald-600">
                      {
                        allToDoItems.filter(
                          (i) => i.status === "TURNED_IN" || i.status === "GRADED"
                        ).length
                      }
                    </div>
                  </CardContent>
                </Card>
              </div>

              {allToDoItems.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center text-sm text-muted-foreground">
                    No assignments or quizzes posted across your classrooms yet.
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {allToDoItems.map((item) => (
                    <Card
                      key={item.itemId}
                      className="cursor-pointer transition-colors hover:bg-accent/40"
                      onClick={() => {
                        setSelectedClassId(item.classroomId);
                        setActiveTab("CLASSWORK");
                        setExpandedItemId(item.itemId);
                      }}
                    >
                      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                              {item.subjectCode || item.classroomName}
                            </span>
                            <span className="font-semibold">{item.title}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.classroomName} ·{" "}
                            {item.dueDate
                              ? `Due ${new Date(item.dueDate).toLocaleString("en-IN", {
                                  day: "2-digit",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}`
                              : "No due date"}{" "}
                            · {item.points ?? 100} pts
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {viewer?.role === "STUDENT" ? (
                            item.status === "GRADED" ? (
                              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                Graded: {item.grade}/{item.points ?? 100}
                              </span>
                            ) : item.status === "TURNED_IN" ? (
                              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                                Turned In{item.isLate ? " (Late)" : ""}
                              </span>
                            ) : item.status === "MISSING" ? (
                              <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">
                                Missing
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                Assigned
                              </span>
                            )
                          ) : (
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                              {item.turnedInCount ?? 0} Turned In
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          ) : classrooms.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                  <BookOpen className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">
                  No classrooms joined or created yet
                </h3>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  {canCreateClasses
                    ? "Create a digital classroom for your subject, auto-enroll your branch & semester cohort in one click, and start sharing lecture files and assignments."
                    : "Enter a 7-character class code from your professor to join a subject classroom, or sign in with your student roll profile for automatic cohort enrollment."}
                </p>
                <div className="mt-5 flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setShowJoinClassModal(true)}
                  >
                    <UserPlus className="mr-1.5 h-4 w-4" />
                    Join with Class Code
                  </Button>
                  {canCreateClasses && (
                    <Button
                      onClick={() => setShowCreateClassModal(true)}
                      className="bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      Create First Classroom
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {classrooms.map((cls) => {
                const theme =
                  BANNER_THEMES[cls.bannerTheme] || BANNER_THEMES.indigo;
                return (
                  <Card
                    key={cls.id}
                    className="group flex flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    {/* Google Classroom style Banner Header */}
                    <div
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setActiveTab("STREAM");
                      }}
                      className={`relative cursor-pointer bg-gradient-to-r ${theme.bg} p-5 text-white`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {cls.subjectCode && (
                              <span className="rounded bg-white/20 px-2 py-0.5 font-mono text-xs font-bold backdrop-blur-sm">
                                {cls.subjectCode}
                              </span>
                            )}
                            {cls.unit && (
                              <span className="rounded bg-black/20 px-2 py-0.5 text-xs font-medium">
                                {cls.unit.code}
                              </span>
                            )}
                          </div>
                          <h2 className="mt-1.5 truncate text-lg font-bold group-hover:underline">
                            {cls.name}
                          </h2>
                          <p className="truncate text-xs text-white/85">
                            {[
                              cls.semester ? `Sem ${cls.semester}` : null,
                              cls.section ? `Sec ${cls.section}` : null,
                              cls.room ? `Room ${cls.room}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "All Cohorts"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex items-center justify-between text-xs text-white/90">
                        <span className="font-medium">
                          Prof. {cls.createdBy.name}
                        </span>
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px]">
                          Code: {cls.joinCode}
                        </span>
                      </div>
                    </div>

                    {/* Upcoming Work Preview inside Card (Google Classroom signature feature) */}
                    <CardContent className="flex flex-1 flex-col justify-between p-4">
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Upcoming & Active Work
                        </div>
                        {cls.upcomingWork.length === 0 ? (
                          <p className="py-2 text-xs text-muted-foreground">
                            Woohoo, no work due soon!
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {cls.upcomingWork.slice(0, 2).map((w) => (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => {
                                  setSelectedClassId(cls.id);
                                  setActiveTab("CLASSWORK");
                                  setExpandedItemId(w.id);
                                }}
                                className="flex w-full items-center justify-between rounded-md border bg-muted/30 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent"
                              >
                                <span className="truncate font-medium">
                                  {w.title}
                                </span>
                                <span className="ml-2 shrink-0 text-[11px] text-muted-foreground">
                                  {w.dueDate
                                    ? new Date(w.dueDate).toLocaleDateString(
                                        "en-IN",
                                        { day: "2-digit", month: "short" }
                                      )
                                    : `${w.points ?? 100}p`}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {cls.memberCount}
                          </span>
                          <span className="flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5" />
                            {cls.itemCount} posts
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setSelectedClassId(cls.id);
                              setActiveTab("STREAM");
                            }}
                          >
                            Stream
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setSelectedClassId(cls.id);
                              setActiveTab("CLASSWORK");
                            }}
                          >
                            Classwork
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW 2: INSIDE A SELECTED CLASSROOM */}
      {selectedClassId && (
        <>
          {detailLoading || !activeDetail ? (
            <div className="h-72 animate-pulse rounded-xl border bg-muted/40" />
          ) : (
            <div className="space-y-6">
              {/* Google Classroom 4-Tab Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b">
                <div className="flex gap-1">
                  {(
                    [
                      { id: "STREAM", label: "Stream" },
                      {
                        id: "CLASSWORK",
                        label: `Classwork (${
                          activeDetail.items.filter(
                            (i) => i.type !== "ANNOUNCEMENT"
                          ).length
                        })`,
                      },
                      {
                        id: "PEOPLE",
                        label: `People (${activeDetail.enrollments.length})`,
                      },
                      {
                        id: "GRADES",
                        label: canManageCurrent ? "Grades & Matrix" : "My Grades",
                      },
                      {
                        id: "ATTENDANCE",
                        label: "Attendance & Recta Sync",
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                        activeTab === t.id
                          ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {canManageCurrent && (
                  <div className="flex items-center gap-2 pb-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleSyncRoster}
                      disabled={syncingRoster}
                    >
                      <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${
                          syncingRoster ? "animate-spin" : ""
                        }`}
                      />
                      Sync Branch & Sem Roster
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setActiveTab("CLASSWORK");
                        setShowCreateItemModal(true);
                      }}
                      className="bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      Create Classwork / File
                    </Button>
                  </div>
                )}
              </div>

              {/* TAB 1: STREAM */}
              {activeTab === "STREAM" && (
                <div className="space-y-6">
                  {/* Student 60-Second Live OTP Attendance Banner */}
                  {!canManageCurrent && activeOtpSession && (
                    <Card className="border-emerald-400 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30">
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
                            ⚡ Live Classroom Roll-Call Open ({activeOtpSession.topicCovered})
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {activeOtpSession.alreadyCheckedIn
                              ? "✓ Your attendance is marked PRESENT and synced to your University ERP record!"
                              : "Enter the 4-digit OTP projected on your professor's classroom screen to mark yourself Present."}
                          </p>
                        </div>
                        {!activeOtpSession.alreadyCheckedIn && (
                          <div className="flex items-center gap-2">
                            <Input
                              maxLength={4}
                              placeholder="4-digit OTP"
                              value={studentOtpInput}
                              onChange={(e) => setStudentOtpInput(e.target.value)}
                              className="h-9 w-32 bg-background font-mono text-center font-bold tracking-widest"
                            />
                            <Button
                              size="sm"
                              disabled={otpBusy || studentOtpInput.trim().length < 4}
                              onClick={async () => {
                                if (!selectedClassId) return;
                                setOtpBusy(true);
                                try {
                                  const r = await fetch(`/api/classrooms/${selectedClassId}/checkin`, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      action: "studentSubmitOtp",
                                      otpCode: studentOtpInput.trim(),
                                    }),
                                  });
                                  const d = await r.json().catch(() => ({}));
                                  if (!r.ok) {
                                    alert(d.error || "Invalid OTP");
                                    return;
                                  }
                                  setStudentOtpInput("");
                                  showToast("Marked PRESENT! Live attendance synced.");
                                  await fetchClassroomDetail(selectedClassId);
                                } finally {
                                  setOtpBusy(false);
                                }
                              }}
                              className="bg-emerald-600 font-bold text-white hover:bg-emerald-700"
                            >
                              Check In Present
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* Course Banner */}
                  <div
                    className={`rounded-2xl bg-gradient-to-r ${
                      (
                        BANNER_THEMES[activeDetail.bannerTheme] ||
                        BANNER_THEMES.indigo
                      ).bg
                    } p-6 text-white shadow-md sm:p-8`}
                  >
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          {activeDetail.subjectCode && (
                            <span className="rounded-md bg-white/20 px-2.5 py-0.5 font-mono text-xs font-bold">
                              {activeDetail.subjectCode}
                            </span>
                          )}
                          {activeDetail.unit && (
                            <span className="rounded-md bg-black/20 px-2.5 py-0.5 text-xs">
                              {activeDetail.unit.name} ({activeDetail.unit.code})
                            </span>
                          )}
                          {activeDetail.semester && (
                            <span className="rounded-md bg-black/20 px-2.5 py-0.5 text-xs">
                              Semester {activeDetail.semester}
                            </span>
                          )}
                          {activeDetail.section && (
                            <span className="rounded-md bg-black/20 px-2.5 py-0.5 text-xs">
                              Section {activeDetail.section}
                            </span>
                          )}
                          {activeDetail.room && (
                            <span className="rounded-md bg-black/20 px-2.5 py-0.5 text-xs">
                              Room {activeDetail.room}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
                          {activeDetail.name}
                        </h2>
                        {activeDetail.description && (
                          <p className="mt-1 max-w-2xl text-sm text-white/90">
                            {activeDetail.description}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-white/80">
                          Instructor: Prof. {activeDetail.createdBy.name} (
                          {activeDetail.createdBy.email})
                        </p>
                      </div>

                      <div className="rounded-xl bg-black/25 p-3 backdrop-blur-sm">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                          Class Join Code
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="font-mono text-lg font-bold tracking-wider">
                            {activeDetail.joinCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(activeDetail.joinCode)}
                            className="rounded bg-white/20 p-1.5 hover:bg-white/30"
                            title="Copy class code"
                          >
                            {copiedCode === activeDetail.joinCode ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Stream 2-Column Layout: Left Sidebar (Upcoming) + Right Feed */}
                  <div className="grid gap-6 lg:grid-cols-4">
                    {/* Left Column: Upcoming Deadlines & Quick Materials */}
                    <div className="space-y-4 lg:col-span-1">
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-semibold">
                            Upcoming Deadlines
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2.5 text-xs">
                          {activeDetail.items.filter(
                            (i) =>
                              i.type !== "ANNOUNCEMENT" &&
                              i.type !== "MATERIAL" &&
                              i.dueDate
                          ).length === 0 ? (
                            <p className="text-muted-foreground">
                              No upcoming deadlines right now.
                            </p>
                          ) : (
                            activeDetail.items
                              .filter(
                                (i) =>
                                  i.type !== "ANNOUNCEMENT" &&
                                  i.type !== "MATERIAL" &&
                                  i.dueDate
                              )
                              .slice(0, 4)
                              .map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setActiveTab("CLASSWORK");
                                    setExpandedItemId(item.id);
                                  }}
                                  className="block w-full rounded-md border p-2.5 text-left transition-colors hover:bg-accent"
                                >
                                  <div className="font-semibold">
                                    {item.title}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                                    Due{" "}
                                    {new Date(item.dueDate!).toLocaleDateString(
                                      "en-IN",
                                      {
                                        day: "2-digit",
                                        month: "short",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      }
                                    )}
                                  </div>
                                </button>
                              ))
                          )}
                          <Button
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs"
                            onClick={() => setActiveTab("CLASSWORK")}
                          >
                            View all classwork →
                          </Button>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-semibold">
                            Course Topics
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-wrap gap-1.5">
                          {activeDetail.topics.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setSelectedTopicFilter(t.id);
                                setActiveTab("CLASSWORK");
                              }}
                              className="rounded-md border bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-accent"
                            >
                              {t.name}
                            </button>
                          ))}
                        </CardContent>
                      </Card>
                    </div>

                    {/* Right Column: Stream Composer & Posts */}
                    <div className="space-y-4 lg:col-span-3">
                      {(canManageCurrent || activeDetail.allowStudentPosts) && (
                        <Card>
                          <CardContent className="p-4">
                            <form
                              onSubmit={handlePostStreamAnnouncement}
                              className="space-y-3"
                            >
                              <textarea
                                rows={3}
                                value={streamText}
                                onChange={(e) => setStreamText(e.target.value)}
                                placeholder={
                                  canManageCurrent
                                    ? "Announce something to your class, share lecture notes, or post a quick update…"
                                    : "Share a question or resource with your class…"
                                }
                                className="w-full rounded-lg border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />

                              {/* Attached files / links preview */}
                              {(streamFiles.length > 0 ||
                                streamLinks.length > 0) && (
                                <div className="flex flex-wrap gap-2">
                                  {streamFiles.map((f, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs"
                                    >
                                      <Paperclip className="h-3 w-3 text-indigo-600" />
                                      {f.name} ({formatBytes(f.size)})
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setStreamFiles((prev) =>
                                            prev.filter((_, i) => i !== idx)
                                          )
                                        }
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </span>
                                  ))}
                                  {streamLinks.map((l, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs"
                                    >
                                      <Link2 className="h-3 w-3 text-indigo-600" />
                                      {l.title}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setStreamLinks((prev) =>
                                            prev.filter((_, i) => i !== idx)
                                          )
                                        }
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-accent">
                                    <Upload className="h-3.5 w-3.5 text-indigo-600" />
                                    Attach Files (PDF, Slides, Code, Docs)
                                    <input
                                      type="file"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        if (e.target.files) {
                                          setStreamFiles((prev) => [
                                            ...prev,
                                            ...Array.from(e.target.files!),
                                          ]);
                                        }
                                      }}
                                    />
                                  </label>

                                  <div className="flex items-center gap-1">
                                    <Input
                                      placeholder="Paste Drive / Reference URL…"
                                      value={streamLinkUrl}
                                      onChange={(e) =>
                                        setStreamLinkUrl(e.target.value)
                                      }
                                      className="h-8 w-48 text-xs"
                                    />
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-8 text-xs"
                                      onClick={() => {
                                        if (!streamLinkUrl.trim()) return;
                                        setStreamLinks((prev) => [
                                          ...prev,
                                          {
                                            title:
                                              streamLinkTitle.trim() ||
                                              streamLinkUrl.trim(),
                                            url: streamLinkUrl.trim(),
                                          },
                                        ]);
                                        setStreamLinkUrl("");
                                        setStreamLinkTitle("");
                                      }}
                                    >
                                      + Add Link
                                    </Button>
                                  </div>
                                </div>

                                <Button
                                  type="submit"
                                  size="sm"
                                  disabled={
                                    postingStream ||
                                    (!streamText.trim() &&
                                      streamFiles.length === 0)
                                  }
                                  className="bg-indigo-600 text-white hover:bg-indigo-700"
                                >
                                  <Send className="mr-1.5 h-3.5 w-3.5" />
                                  {postingStream ? "Posting…" : "Post to Stream"}
                                </Button>
                              </div>
                            </form>
                          </CardContent>
                        </Card>
                      )}

                      {/* Stream Items Feed */}
                      {activeDetail.items.length === 0 ? (
                        <Card>
                          <CardContent className="py-12 text-center text-sm text-muted-foreground">
                            No posts or assignments in this classroom yet.
                          </CardContent>
                        </Card>
                      ) : (
                        activeDetail.items.map((item) => {
                          const meta = itemTypeMeta(item.type);
                          const Icon = meta.icon;
                          return (
                            <Card key={item.id} className="overflow-hidden">
                              <CardContent className="p-5">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3">
                                    <div
                                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meta.color}`}
                                    >
                                      <Icon className="h-5 w-5" />
                                    </div>
                                    <div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                          {meta.label}
                                        </span>
                                        {item.topic && (
                                          <span className="rounded bg-muted px-2 py-0.5 text-xs">
                                            {item.topic.name}
                                          </span>
                                        )}
                                        {item.points != null && (
                                          <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-200">
                                            {item.points} pts
                                          </span>
                                        )}
                                        {item.dueDate && (
                                          <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                            Due{" "}
                                            {new Date(
                                              item.dueDate
                                            ).toLocaleDateString("en-IN", {
                                              day: "2-digit",
                                              month: "short",
                                              hour: "2-digit",
                                              minute: "2-digit",
                                            })}
                                          </span>
                                        )}
                                      </div>
                                      <h3 className="mt-1 text-base font-bold">
                                        {item.title}
                                      </h3>
                                      <p className="text-xs text-muted-foreground">
                                        Posted by {item.author.name} ·{" "}
                                        {new Date(
                                          item.createdAt
                                        ).toLocaleString("en-IN", {
                                          day: "2-digit",
                                          month: "short",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    {item.type !== "ANNOUNCEMENT" && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          setActiveTab("CLASSWORK");
                                          setExpandedItemId(item.id);
                                        }}
                                      >
                                        {canManageCurrent
                                          ? `Submissions (${item.submissions.length})`
                                          : "Open Assignment"}
                                      </Button>
                                    )}
                                    {(canManageCurrent ||
                                      item.authorId === viewer?.id) && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteItem(item.id)}
                                        className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                                        title="Delete post"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {item.description && (
                                  <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                                    {item.description}
                                  </div>
                                )}

                                {/* Attachments Grid */}
                                {item.attachments.length > 0 && (
                                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                                    {item.attachments.map((att) => {
                                      const href =
                                        att.url ||
                                        `/api/classrooms/files/${att.id}?kind=item`;
                                      return (
                                        <div
                                          key={att.id}
                                          className="flex items-center justify-between rounded-lg border bg-muted/20 p-2.5 text-xs"
                                        >
                                          <div className="flex min-w-0 items-center gap-2">
                                            <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                                            <div className="min-w-0">
                                              <div className="truncate font-semibold">
                                                {att.filename}
                                              </div>
                                              <div className="text-[11px] text-muted-foreground">
                                                {formatBytes(att.size)}
                                              </div>
                                            </div>
                                          </div>
                                          <div className="ml-2 flex shrink-0 items-center gap-1">
                                            {!att.url && (
                                              <a
                                                href={`${href}&inline=1`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="rounded p-1.5 hover:bg-accent"
                                                title="Preview file"
                                              >
                                                <Eye className="h-3.5 w-3.5" />
                                              </a>
                                            )}
                                            <a
                                              href={href}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="rounded p-1.5 hover:bg-accent"
                                              title="Download / Open"
                                            >
                                              {att.url ? (
                                                <ExternalLink className="h-3.5 w-3.5" />
                                              ) : (
                                                <Download className="h-3.5 w-3.5" />
                                              )}
                                            </a>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Class Comments Thread */}
                                <div className="mt-4 border-t pt-3">
                                  {item.comments.length > 0 && (
                                    <div className="mb-3 space-y-2">
                                      {item.comments.map((c) => (
                                        <div
                                          key={c.id}
                                          className="rounded-lg bg-muted/40 px-3 py-2 text-xs"
                                        >
                                          <div className="flex items-center justify-between">
                                            <span className="font-semibold">
                                              {c.authorName}{" "}
                                              {c.authorRole !== "STUDENT" && (
                                                <span className="ml-1 rounded bg-indigo-100 px-1.5 py-0.2 text-[10px] text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                                                  Faculty
                                                </span>
                                              )}
                                            </span>
                                            <span className="text-[10px] text-muted-foreground">
                                              {new Date(
                                                c.createdAt
                                              ).toLocaleString("en-IN", {
                                                day: "2-digit",
                                                month: "short",
                                                hour: "2-digit",
                                                minute: "2-digit",
                                              })}
                                            </span>
                                          </div>
                                          <p className="mt-1 text-muted-foreground">
                                            {c.body}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex gap-2">
                                    <Input
                                      placeholder="Add class comment…"
                                      value={commentInputs[item.id] || ""}
                                      onChange={(e) =>
                                        setCommentInputs((prev) => ({
                                          ...prev,
                                          [item.id]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          handleAddComment(item.id);
                                        }
                                      }}
                                      className="h-8 text-xs"
                                    />
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      className="h-8 px-3 text-xs"
                                      disabled={postingCommentId === item.id}
                                      onClick={() => handleAddComment(item.id)}
                                    >
                                      Send
                                    </Button>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CLASSWORK (Assignments, Quizzes, Study Materials, Student Turn-In & Teacher Grading) */}
              {activeTab === "CLASSWORK" && (
                <div className="grid gap-6 lg:grid-cols-4">
                  {/* Left Sidebar: Topics Filter */}
                  <div className="space-y-2 lg:col-span-1">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Filter by Topic
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTopicFilter("ALL")}
                      className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${
                        selectedTopicFilter === "ALL"
                          ? "bg-indigo-600 text-white"
                          : "hover:bg-accent"
                      }`}
                    >
                      All Classwork
                    </button>
                    {activeDetail.topics.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTopicFilter(t.id)}
                        className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${
                          selectedTopicFilter === t.id
                            ? "bg-indigo-600 text-white"
                            : "hover:bg-accent"
                        }`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>

                  {/* Right Content: Classwork Items */}
                  <div className="space-y-4 lg:col-span-3">
                    {activeDetail.items
                      .filter(
                        (i) =>
                          i.type !== "ANNOUNCEMENT" &&
                          (selectedTopicFilter === "ALL" ||
                            i.topicId === selectedTopicFilter)
                      )
                      .map((item) => {
                        const meta = itemTypeMeta(item.type);
                        const Icon = meta.icon;
                        const isExpanded = expandedItemId === item.id;
                        const isGradable =
                          item.type === "ASSIGNMENT" ||
                          item.type === "QUIZ_ASSIGNMENT" ||
                          item.type === "QUESTION";
                        const mySub = item.submissions[0] || null;
                        const enrolledStudents = activeDetail.enrollments.filter(
                          (e) => e.role === "STUDENT"
                        );

                        return (
                          <Card key={item.id} className="overflow-hidden">
                            <div
                              onClick={() =>
                                setExpandedItemId(isExpanded ? null : item.id)
                              }
                              className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-accent/40"
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`flex h-10 w-10 items-center justify-center rounded-full ${meta.color}`}
                                >
                                  <Icon className="h-5 w-5" />
                                </div>
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold">
                                      {item.title}
                                    </span>
                                    {item.topic && (
                                      <span className="rounded bg-muted px-2 py-0.5 text-xs">
                                        {item.topic.name}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {meta.label}
                                    {item.points != null
                                      ? ` · ${item.points} points`
                                      : ""}
                                    {item.dueDate
                                      ? ` · Due ${new Date(
                                          item.dueDate
                                        ).toLocaleString("en-IN", {
                                          day: "2-digit",
                                          month: "short",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}`
                                      : " · No due date"}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {!canManageCurrent && isGradable && (
                                  <div>
                                    {mySub?.status === "GRADED" ? (
                                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                        Graded: {mySub.grade}/{item.points ?? 100}
                                      </span>
                                    ) : mySub?.status === "TURNED_IN" ? (
                                      <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                                        Turned In{mySub.isLate ? " (Late)" : ""}
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                        Assigned
                                      </span>
                                    )}
                                  </div>
                                )}

                                {canManageCurrent && isGradable && (
                                  <div className="flex items-center gap-3 text-xs">
                                    <div className="text-center">
                                      <div className="text-base font-bold text-blue-600">
                                        {
                                          item.submissions.filter(
                                            (s) =>
                                              s.status === "TURNED_IN" ||
                                              s.status === "GRADED"
                                          ).length
                                        }
                                      </div>
                                      <div className="text-[10px] uppercase text-muted-foreground">
                                        Turned In
                                      </div>
                                    </div>
                                    <div className="text-center">
                                      <div className="text-base font-bold text-emerald-600">
                                        {
                                          item.submissions.filter(
                                            (s) => s.status === "GRADED"
                                          ).length
                                        }
                                      </div>
                                      <div className="text-[10px] uppercase text-muted-foreground">
                                        Graded
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Expanded Details, Attachments, Student Turn-In OR Teacher Grading */}
                            {isExpanded && (
                              <CardContent className="space-y-5 border-t bg-muted/10 p-5">
                                {item.description && (
                                  <div className="whitespace-pre-wrap text-sm">
                                    {item.description}
                                  </div>
                                )}

                                {/* Professor's Attached Files */}
                                {item.attachments.length > 0 && (
                                  <div className="space-y-2">
                                    <div className="text-xs font-semibold uppercase text-muted-foreground">
                                      Attached Course Files & Reference Links
                                    </div>
                                    <div className="grid gap-2.5 sm:grid-cols-2">
                                      {item.attachments.map((att) => {
                                        const href =
                                          att.url ||
                                          `/api/classrooms/files/${att.id}?kind=item`;
                                        return (
                                          <div
                                            key={att.id}
                                            className="flex items-center justify-between rounded-lg border bg-background p-3 text-xs shadow-sm"
                                          >
                                            <div className="flex min-w-0 items-center gap-2">
                                              <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                                              <div className="min-w-0">
                                                <div className="truncate font-semibold">
                                                  {att.filename}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                  {formatBytes(att.size)}
                                                </div>
                                              </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                              {!att.url && (
                                                <a
                                                  href={`${href}&inline=1`}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  className="rounded border px-2 py-1 text-[11px] font-medium hover:bg-accent"
                                                >
                                                  Preview
                                                </a>
                                              )}
                                              <a
                                                href={href}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700"
                                              >
                                                {att.url ? "Open Link" : "Download"}
                                              </a>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* STUDENT TURN-IN WORKSPACE (Google Classroom "Your Work" card) */}
                                {!canManageCurrent && isGradable && (
                                  <div className="rounded-xl border bg-background p-4 shadow-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                                      <div>
                                        <h4 className="font-bold">Your Work</h4>
                                        <p className="text-xs text-muted-foreground">
                                          Upload your completed assignment files, attach a Drive/GitHub link, or write your response below.
                                        </p>
                                      </div>
                                      {mySub?.grade != null && (
                                        <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-right dark:bg-emerald-950">
                                          <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                                            Score: {mySub.grade} /{" "}
                                            {item.points ?? 100}
                                          </div>
                                          {mySub.feedback && (
                                            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                              Feedback: &ldquo;{mySub.feedback}&rdquo;
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* Already uploaded submission files */}
                                    {mySub?.files && mySub.files.length > 0 && (
                                      <div className="mt-3 space-y-1.5">
                                        <div className="text-xs font-semibold text-muted-foreground">
                                          Submitted Files:
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                          {mySub.files.map((f) => (
                                            <a
                                              key={f.id}
                                              href={
                                                f.url ||
                                                `/api/classrooms/files/${f.id}?kind=submission`
                                              }
                                              target="_blank"
                                              rel="noreferrer"
                                              className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-3 py-1.5 text-xs font-medium hover:bg-accent"
                                            >
                                              <Paperclip className="h-3.5 w-3.5 text-indigo-600" />
                                              {f.filename}
                                            </a>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    <div className="mt-3 space-y-3">
                                      <textarea
                                        rows={3}
                                        placeholder="Write your answer, code explanation, or submission note…"
                                        value={
                                          turnInText[item.id] !== undefined
                                            ? turnInText[item.id]
                                            : mySub?.textResponse || ""
                                        }
                                        onChange={(e) =>
                                          setTurnInText((prev) => ({
                                            ...prev,
                                            [item.id]: e.target.value,
                                          }))
                                        }
                                        className="w-full rounded-lg border bg-background p-2.5 text-xs"
                                      />

                                      <div className="flex flex-wrap items-center gap-2">
                                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-accent">
                                          <Upload className="h-3.5 w-3.5 text-indigo-600" />
                                          Add Submission File(s)
                                          <input
                                            type="file"
                                            multiple
                                            className="hidden"
                                            onChange={(e) => {
                                              if (e.target.files) {
                                                setTurnInFiles((prev) => ({
                                                  ...prev,
                                                  [item.id]: [
                                                    ...(prev[item.id] || []),
                                                    ...Array.from(
                                                      e.target.files!
                                                    ),
                                                  ],
                                                }));
                                              }
                                            }}
                                          />
                                        </label>

                                        <Input
                                          placeholder="Or paste Drive / GitHub link…"
                                          value={turnInLinkUrl[item.id] || ""}
                                          onChange={(e) =>
                                            setTurnInLinkUrl((prev) => ({
                                              ...prev,
                                              [item.id]: e.target.value,
                                            }))
                                          }
                                          className="h-8 w-60 text-xs"
                                        />
                                      </div>

                                      {(turnInFiles[item.id] || []).length >
                                        0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                          {(turnInFiles[item.id] || []).map(
                                            (f, i) => (
                                              <span
                                                key={i}
                                                className="rounded border bg-indigo-50 px-2 py-0.5 text-xs text-indigo-900"
                                              >
                                                Ready: {f.name}
                                              </span>
                                            )
                                          )}
                                        </div>
                                      )}

                                      <div className="flex justify-end gap-2">
                                        {mySub?.status === "TURNED_IN" && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={
                                              submittingTurnIn === item.id
                                            }
                                            onClick={() =>
                                              handleStudentTurnIn(
                                                item.id,
                                                "UNSUBMIT"
                                              )
                                            }
                                          >
                                            Unsubmit
                                          </Button>
                                        )}
                                        <Button
                                          size="sm"
                                          disabled={submittingTurnIn === item.id}
                                          onClick={() =>
                                            handleStudentTurnIn(
                                              item.id,
                                              "TURN_IN"
                                            )
                                          }
                                          className="bg-indigo-600 text-white hover:bg-indigo-700"
                                        >
                                          <CheckCircle2 className="mr-1.5 h-4 w-4" />
                                          {submittingTurnIn === item.id
                                            ? "Submitting…"
                                            : mySub?.status === "TURNED_IN"
                                            ? "Resubmit Work"
                                            : "Turn In Assignment"}
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* PROFESSOR SUBMISSIONS & GRADING DRAWER */}
                                {canManageCurrent && isGradable && (
                                  <div className="rounded-xl border bg-background p-4 shadow-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                                      <div>
                                        <h4 className="font-bold">
                                          Student Submissions & Grading
                                        </h4>
                                        <p className="text-xs text-muted-foreground">
                                          Review uploaded student files, assign marks out of {item.points ?? 100}, and return feedback.
                                        </p>
                                      </div>
                                    </div>

                                    {enrolledStudents.length === 0 ? (
                                      <p className="py-6 text-center text-xs text-muted-foreground">
                                        No students enrolled yet. Click &ldquo;Sync Branch & Sem Roster&rdquo; above to auto-enroll your cohort.
                                      </p>
                                    ) : (
                                      <div className="mt-3 divide-y">
                                        {enrolledStudents.map((stu) => {
                                          const sub = item.submissions.find(
                                            (s) => s.studentId === stu.user.id
                                          );
                                          const key = `${item.id}_${stu.user.id}`;
                                          const currentGrade =
                                            gradeInputs[key] !== undefined
                                              ? gradeInputs[key]
                                              : sub?.grade != null
                                              ? String(sub.grade)
                                              : "";
                                          const currentFeedback =
                                            feedbackInputs[key] !== undefined
                                              ? feedbackInputs[key]
                                              : sub?.feedback || "";

                                          return (
                                            <div
                                              key={stu.user.id}
                                              className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                                            >
                                              <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                                                    {stu.user.studentProfile
                                                      ?.rollNo || "No Roll"}
                                                  </span>
                                                  <span className="text-sm font-semibold">
                                                    {stu.user.name}
                                                  </span>
                                                  {sub?.status === "GRADED" ? (
                                                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                                      Graded ({sub.grade}/
                                                      {item.points ?? 100})
                                                    </span>
                                                  ) : sub?.status ===
                                                    "TURNED_IN" ? (
                                                    <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                                      Turned In
                                                      {sub.isLate
                                                        ? " (Late)"
                                                        : ""}
                                                    </span>
                                                  ) : (
                                                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                                                      Not Turned In
                                                    </span>
                                                  )}
                                                </div>

                                                {sub?.textResponse && (
                                                  <p className="rounded bg-muted/50 p-2 text-xs">
                                                    {sub.textResponse}
                                                  </p>
                                                )}

                                                {sub?.files &&
                                                  sub.files.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                                      {sub.files.map((f) => (
                                                        <a
                                                          key={f.id}
                                                          href={
                                                            f.url ||
                                                            `/api/classrooms/files/${f.id}?kind=submission`
                                                          }
                                                          target="_blank"
                                                          rel="noreferrer"
                                                          className="inline-flex items-center gap-1 rounded border bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
                                                        >
                                                          <Download className="h-3 w-3" />
                                                          {f.filename}
                                                        </a>
                                                      ))}
                                                    </div>
                                                  )}
                                              </div>

                                              <div className="flex flex-wrap items-center gap-2">
                                                <div className="flex items-center gap-1">
                                                  <Input
                                                    type="number"
                                                    placeholder="Score"
                                                    value={currentGrade}
                                                    onChange={(e) =>
                                                      setGradeInputs((prev) => ({
                                                        ...prev,
                                                        [key]: e.target.value,
                                                      }))
                                                    }
                                                    className="h-8 w-20 text-xs"
                                                  />
                                                  <span className="text-xs text-muted-foreground">
                                                    / {item.points ?? 100}
                                                  </span>
                                                </div>
                                                <Input
                                                  placeholder="Feedback comment…"
                                                  value={currentFeedback}
                                                  onChange={(e) =>
                                                    setFeedbackInputs(
                                                      (prev) => ({
                                                        ...prev,
                                                        [key]: e.target.value,
                                                      })
                                                    )
                                                  }
                                                  className="h-8 w-44 text-xs"
                                                />
                                                <Button
                                                  size="sm"
                                                  className="h-8 text-xs"
                                                  disabled={
                                                    savingGradeKey === key
                                                  }
                                                  onClick={() =>
                                                    handleTeacherGrade(
                                                      item.id,
                                                      stu.user.id
                                                    )
                                                  }
                                                >
                                                  {savingGradeKey === key
                                                    ? "Saving…"
                                                    : "Return"}
                                                </Button>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </CardContent>
                            )}
                          </Card>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* TAB 3: PEOPLE (Teachers & Enrolled Students + 1-Click Cohort Sync) */}
              {activeTab === "PEOPLE" && (
                <div className="mx-auto max-w-4xl space-y-6">
                  {canManageCurrent && (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">
                          Add People or Sync Cohort Roster
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <form
                          onSubmit={handleInviteMember}
                          className="flex flex-wrap items-end gap-3"
                        >
                          <div className="flex-1 space-y-1">
                            <Label className="text-xs">
                              Student Roll No (e.g. 2201010045) or Email Address
                            </Label>
                            <Input
                              placeholder="Enter Roll No or college email…"
                              value={inviteIdentifier}
                              onChange={(e) =>
                                setInviteIdentifier(e.target.value)
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Role</Label>
                            <select
                              value={inviteRole}
                              onChange={(e) =>
                                setInviteRole(
                                  e.target.value as "STUDENT" | "CO_TEACHER"
                                )
                              }
                              className="h-10 rounded-md border bg-background px-3 text-sm"
                            >
                              <option value="STUDENT">Student</option>
                              <option value="CO_TEACHER">
                                Co-Teacher / Faculty
                              </option>
                            </select>
                          </div>
                          <Button type="submit" disabled={invitingMember}>
                            <UserPlus className="mr-1.5 h-4 w-4" />
                            {invitingMember ? "Adding…" : "Add to Classroom"}
                          </Button>
                        </form>
                      </CardContent>
                    </Card>
                  )}

                  {/* Teachers Section */}
                  <Card>
                    <CardHeader className="border-b pb-3">
                      <CardTitle className="text-lg text-indigo-600 dark:text-indigo-400">
                        Teachers & Faculty
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="divide-y p-0">
                      {activeDetail.enrollments
                        .filter(
                          (e) =>
                            e.role === "TEACHER" || e.role === "CO_TEACHER"
                        )
                        .map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between px-5 py-3.5 text-sm"
                          >
                            <div>
                              <div className="font-semibold">{t.user.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {t.user.email}
                              </div>
                            </div>
                            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                              {t.role === "TEACHER"
                                ? "Course Instructor"
                                : "Co-Teacher"}
                            </span>
                          </div>
                        ))}
                    </CardContent>
                  </Card>

                  {/* Students Section */}
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                      <CardTitle className="text-lg text-indigo-600 dark:text-indigo-400">
                        Classmates & Enrolled Students
                      </CardTitle>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {
                          activeDetail.enrollments.filter(
                            (e) => e.role === "STUDENT"
                          ).length
                        }{" "}
                        students
                      </span>
                    </CardHeader>
                    <CardContent className="divide-y p-0">
                      {activeDetail.enrollments
                        .filter((e) => e.role === "STUDENT")
                        .map((s) => (
                          <div
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">
                                  {s.user.name}
                                </span>
                                {s.user.studentProfile?.rollNo && (
                                  <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                                    {s.user.studentProfile.rollNo}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {s.user.email}
                              </div>
                            </div>
                            {s.user.studentProfile && (
                              <div className="text-xs text-muted-foreground">
                                {s.user.studentProfile.branch?.code || ""} · Sem{" "}
                                {s.user.studentProfile.currentSemester}
                                {s.user.studentProfile.section
                                  ? ` · Sec ${s.user.studentProfile.section}`
                                  : ""}
                              </div>
                            )}
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* TAB 4: GRADES & MATRIX */}
              {activeTab === "GRADES" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold">
                        {canManageCurrent
                          ? "Class Gradebook Matrix"
                          : "My Coursework & Grades"}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {canManageCurrent
                          ? "Track submission status and scores across every assignment and export the gradebook to CSV."
                          : "View your submission status, returned scores, and professor feedback across all coursework."}
                      </p>
                    </div>
                    {canManageCurrent && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleExportGradebookCsv}
                      >
                        <FileSpreadsheet className="mr-1.5 h-4 w-4 text-emerald-600" />
                        Export Gradebook CSV
                      </Button>
                    )}
                  </div>

                  {canManageCurrent ? (
                    <Card className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b bg-muted/40">
                            <th className="p-3 font-semibold">Roll No</th>
                            <th className="p-3 font-semibold">Student Name</th>
                            {activeDetail.items
                              .filter(
                                (i) =>
                                  i.type === "ASSIGNMENT" ||
                                  i.type === "QUIZ_ASSIGNMENT" ||
                                  i.type === "QUESTION"
                              )
                              .map((i) => (
                                <th key={i.id} className="p-3 font-semibold">
                                  <div>{i.title}</div>
                                  <div className="text-[10px] font-normal text-muted-foreground">
                                    Out of {i.points ?? 100}
                                  </div>
                                </th>
                              ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {activeDetail.enrollments
                            .filter((e) => e.role === "STUDENT")
                            .map((s) => (
                              <tr key={s.id} className="hover:bg-accent/20">
                                <td className="p-3 font-mono font-semibold">
                                  {s.user.studentProfile?.rollNo || "-"}
                                </td>
                                <td className="p-3 font-medium">
                                  {s.user.name}
                                </td>
                                {activeDetail.items
                                  .filter(
                                    (i) =>
                                      i.type === "ASSIGNMENT" ||
                                      i.type === "QUIZ_ASSIGNMENT" ||
                                      i.type === "QUESTION"
                                  )
                                  .map((item) => {
                                    const sub = item.submissions.find(
                                      (sb) => sb.studentId === s.user.id
                                    );
                                    return (
                                      <td key={item.id} className="p-3">
                                        {sub?.grade != null ? (
                                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                            {sub.grade} / {item.points ?? 100}
                                          </span>
                                        ) : sub?.status === "TURNED_IN" ? (
                                          <span className="text-blue-600">
                                            Turned In
                                          </span>
                                        ) : (
                                          <span className="text-muted-foreground">
                                            —
                                          </span>
                                        )}
                                      </td>
                                    );
                                  })}
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </Card>
                  ) : (
                    <div className="space-y-3">
                      {activeDetail.items
                        .filter(
                          (i) =>
                            i.type === "ASSIGNMENT" ||
                            i.type === "QUIZ_ASSIGNMENT" ||
                            i.type === "QUESTION"
                        )
                        .map((item) => {
                          const sub = item.submissions[0];
                          return (
                            <Card key={item.id}>
                              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                                <div>
                                  <div className="font-semibold">
                                    {item.title}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {item.dueDate
                                      ? `Due ${new Date(
                                          item.dueDate
                                        ).toLocaleDateString("en-IN")}`
                                      : "No due date"}
                                  </div>
                                  {sub?.feedback && (
                                    <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                                      Professor Feedback: &ldquo;{sub.feedback}&rdquo;
                                    </div>
                                  )}
                                </div>
                                <div>
                                  {sub?.grade != null ? (
                                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                                      {sub.grade} / {item.points ?? 100}
                                    </span>
                                  ) : sub?.status === "TURNED_IN" ? (
                                    <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                                      Turned In (Awaiting Grade)
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                                      Assigned
                                    </span>
                                  )}
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: LIVE LECTURE ATTENDANCE & RECTA AIRTABLE BRIDGE */}
              {activeTab === "ATTENDANCE" && (
                <div className="space-y-4">
                  <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <h3 className="text-base font-bold text-indigo-950 dark:text-indigo-200">
                          Live Lecture Roll Call &amp; Automatic Recta (&lt;75%) Airtable Bridge
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Mark daily lecture attendance in 1 click to update student ERP percentages in real time and push &lt;75% Recta / Remedial cohorts directly into the Department Airtable Studio.
                        </p>
                      </div>
                      {canManageCurrent && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleSyncRectaToAirtable}
                            disabled={syncingRectaAirtable}
                          >
                            <FileSpreadsheet className="mr-1.5 h-4 w-4 text-emerald-600" />
                            {syncingRectaAirtable
                              ? "Syncing to Airtable…"
                              : "1-Click Push Recta & Attendance to Airtable"}
                          </Button>
                          <Button asChild size="sm" variant="secondary">
                            <Link href="/dashboard/forms">Open Airtable Studio →</Link>
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {canManageCurrent && (
                    <Card className="border-emerald-300 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20">
                      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                        <div>
                          <div className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                            ⚡ 60-Second Projector OTP Check-In (Zero Roll-Call Time)
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Display a live 4-digit code on the classroom projector. Students tap it on <code>/student/classroom</code> and auto-populate Present below!
                          </p>
                        </div>
                        {activeOtpSession?.otpCode ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <div className="rounded-xl border-2 border-emerald-600 bg-white px-4 py-1.5 text-center dark:bg-slate-900">
                              <div className="text-[10px] font-bold uppercase text-muted-foreground">
                                Projector OTP
                              </div>
                              <div className="font-mono text-2xl font-extrabold tracking-widest text-emerald-700 dark:text-emerald-400">
                                {activeOtpSession.otpCode}
                              </div>
                            </div>
                            <div className="text-xs font-semibold">
                              {activeOtpSession.checkedInCount} checked in
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => selectedClassId && fetchClassroomDetail(selectedClassId)}
                            >
                              Refresh Count
                            </Button>
                            <Button
                              size="sm"
                              disabled={otpBusy}
                              onClick={async () => {
                                if (!selectedClassId) return;
                                setOtpBusy(true);
                                try {
                                  const r = await fetch(`/api/classrooms/${selectedClassId}/checkin`, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "closeOtpSession" }),
                                  });
                                  const d = await r.json().catch(() => ({}));
                                  if (r.ok && Array.isArray(d.checkedInStudentIds)) {
                                    const checkedSet = new Set<string>(d.checkedInStudentIds);
                                    const next: Record<string, "PRESENT" | "ABSENT" | "LATE" | "MEDICAL"> = {};
                                    activeDetail.enrollments
                                      .filter((e) => e.role === "STUDENT")
                                      .forEach((s) => {
                                        next[s.user.id] = checkedSet.has(s.user.id) ? "PRESENT" : "ABSENT";
                                      });
                                    setRollCallMap(next);
                                    setActiveOtpSession(null);
                                    showToast(`Closed OTP window: ${checkedSet.size} Present, remaining pre-marked Absent.`);
                                  }
                                } finally {
                                  setOtpBusy(false);
                                }
                              }}
                              className="bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              Close OTP &amp; Fill Sheet
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            disabled={otpBusy}
                            onClick={async () => {
                              if (!selectedClassId) return;
                              setOtpBusy(true);
                              try {
                                const r = await fetch(`/api/classrooms/${selectedClassId}/checkin`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "startOtpSession",
                                    lectureDate,
                                    topicCovered: lectureTopic,
                                  }),
                                });
                                if (r.ok) {
                                  showToast("Live 4-digit OTP generated! Show it to your class.");
                                  await fetchClassroomDetail(selectedClassId);
                                }
                              } finally {
                                setOtpBusy(false);
                              }
                            }}
                            className="bg-emerald-600 font-bold text-white hover:bg-emerald-700"
                          >
                            Launch 4-Digit Class OTP
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {canManageCurrent && (
                    <Card>
                      <CardContent className="flex flex-wrap items-end justify-between gap-3 p-4">
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs">Lecture Date</Label>
                            <Input
                              type="date"
                              value={lectureDate}
                              onChange={(e) => setLectureDate(e.target.value)}
                              className="h-9 w-40 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Topic Covered in Class</Label>
                            <Input
                              value={lectureTopic}
                              onChange={(e) => setLectureTopic(e.target.value)}
                              placeholder="e.g. Module 3: Floyd-Warshall & Johnson Algorithm"
                              className="h-9 w-72 text-xs"
                            />
                          </div>
                          <label className="flex items-center gap-1.5 pb-2 text-xs text-muted-foreground">
                            <input
                              type="checkbox"
                              checked={postRollCallToStream}
                              onChange={(e) =>
                                setPostRollCallToStream(e.target.checked)
                              }
                            />
                            Post attendance summary to class stream
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 text-xs"
                            onClick={() => {
                              const next: Record<
                                string,
                                "PRESENT" | "ABSENT" | "LATE" | "MEDICAL"
                              > = {};
                              activeDetail.enrollments
                                .filter((e) => e.role === "STUDENT")
                                .forEach((s) => {
                                  next[s.user.id] = "PRESENT";
                                });
                              setRollCallMap(next);
                            }}
                          >
                            Mark All Present
                          </Button>
                          <Button
                            size="sm"
                            className="h-9 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                            disabled={savingAttendance}
                            onClick={handleSaveLectureAttendance}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            {savingAttendance
                              ? "Saving…"
                              : "Save Lecture Attendance & Update ERP %"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  <Card className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                          <th className="p-3">Roll No</th>
                          <th className="p-3">Student Name</th>
                          <th className="p-3">Proctor / Mentor</th>
                          <th className="p-3">Live ERP Attendance %</th>
                          <th className="p-3">Academic Standing</th>
                          {canManageCurrent && (
                            <th className="p-3">Today&apos;s Roll Call Status</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {activeDetail.enrollments
                          .filter((e) => e.role === "STUDENT")
                          .map((s) => {
                            const attPct =
                              s.user.attendance?.[0]?.percentage ?? 85;
                            const isRecta = attPct < 75;
                            const status = rollCallMap[s.user.id] || "PRESENT";
                            return (
                              <tr
                                key={s.id}
                                className={
                                  isRecta
                                    ? "bg-rose-50/40 dark:bg-rose-950/15"
                                    : "hover:bg-accent/20"
                                }
                              >
                                <td className="p-3 font-mono font-bold text-indigo-600">
                                  {s.user.studentProfile?.rollNo || "-"}
                                </td>
                                <td className="p-3 font-semibold">
                                  {s.user.name}
                                  <div className="text-[11px] font-normal text-muted-foreground">
                                    {s.user.email}
                                  </div>
                                </td>
                                <td className="p-3 text-muted-foreground">
                                  {s.user.studentProfile?.proctorName ||
                                    "Prof. I. Sheikh"}
                                </td>
                                <td className="p-3">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                      isRecta
                                        ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200"
                                        : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                                    }`}
                                  >
                                    {attPct}%
                                  </span>
                                </td>
                                <td className="p-3">
                                  {isRecta ? (
                                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                      <AlertCircle className="h-3 w-3" />
                                      Recta / Remedial Required (&lt;75%)
                                    </span>
                                  ) : (
                                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                      Regular Eligible (≥75%)
                                    </span>
                                  )}
                                </td>
                                {canManageCurrent && (
                                  <td className="p-3">
                                    <div className="flex flex-wrap gap-1.5">
                                      {(
                                        [
                                          {
                                            id: "PRESENT",
                                            label: "Present",
                                            cls: "bg-emerald-600 text-white",
                                          },
                                          {
                                            id: "ABSENT",
                                            label: "Absent",
                                            cls: "bg-rose-600 text-white",
                                          },
                                          {
                                            id: "LATE",
                                            label: "Late",
                                            cls: "bg-amber-600 text-white",
                                          },
                                          {
                                            id: "MEDICAL",
                                            label: "Medical Leave",
                                            cls: "bg-blue-600 text-white",
                                          },
                                        ] as const
                                      ).map((opt) => (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onClick={() =>
                                            setRollCallMap((prev) => ({
                                              ...prev,
                                              [s.user.id]: opt.id,
                                            }))
                                          }
                                          className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                            status === opt.id
                                              ? opt.cls
                                              : "border bg-background text-muted-foreground hover:bg-accent"
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      ))}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </Card>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL 1: CREATE CLASSROOM */}
      {showCreateClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-lg">
            <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
              <CardTitle className="text-lg">Create a New Classroom</CardTitle>
              <button
                type="button"
                onClick={() => setShowCreateClassModal(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateClassroom} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Course / Subject Name *</Label>
                    <Input
                      required
                      placeholder="e.g. Design & Analysis of Algorithms"
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Subject Code</Label>
                    <Input
                      placeholder="e.g. CS30101"
                      value={newSubjectCode}
                      onChange={(e) => setNewSubjectCode(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Branch / Department</Label>
                    <select
                      value={newUnitId}
                      onChange={(e) => setNewUnitId(e.target.value)}
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    >
                      <option value="">All Branches</option>
                      {academicUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.code} — {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Semester</Label>
                    <select
                      value={newSemester}
                      onChange={(e) => setNewSemester(e.target.value)}
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    >
                      <option value="">All Semesters</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>
                          Semester {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Section & Room</Label>
                    <div className="flex gap-1.5">
                      <Input
                        placeholder="Sec A"
                        value={newSection}
                        onChange={(e) => setNewSection(e.target.value)}
                      />
                      <Input
                        placeholder="NB-204"
                        value={newRoom}
                        onChange={(e) => setNewRoom(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Course Overview / Syllabus Summary</Label>
                  <Input
                    placeholder="Optional course description or office hours…"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Banner Theme</Label>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(BANNER_THEMES).map(([k, v]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setNewBannerTheme(k)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          newBannerTheme === k
                            ? "border-indigo-600 bg-indigo-50 text-indigo-800"
                            : ""
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-lg border bg-indigo-50/50 p-3 text-xs dark:bg-indigo-950/30">
                  <input
                    type="checkbox"
                    checked={autoEnrollCohort}
                    onChange={(e) => setAutoEnrollCohort(e.target.checked)}
                  />
                  <span>
                    <strong>Auto-enroll matching Branch & Semester students</strong>{" "}
                    from CampusSync database immediately upon creation
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCreateClassModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingClass}
                    className="bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    {submittingClass ? "Creating…" : "Create Classroom"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL 2: JOIN CLASS BY CODE */}
      {showJoinClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
              <CardTitle className="text-lg">Join Classroom via Code</CardTitle>
              <button
                type="button"
                onClick={() => setShowJoinClassModal(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleJoinByCode} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Ask your professor for the 7-character class code, then enter it below:
                  </Label>
                  <Input
                    required
                    placeholder="e.g. cgu7x9k"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    className="font-mono text-base tracking-wider"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowJoinClassModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={joiningClass}
                    className="bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    {joiningClass ? "Joining…" : "Join Classroom"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL 3: CREATE CLASSWORK (Assignment, Quiz, Study Material, Question) */}
      {showCreateItemModal && activeDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
              <CardTitle className="text-lg">
                Create Classwork or Share Study Material
              </CardTitle>
              <button
                type="button"
                onClick={() => setShowCreateItemModal(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateClassworkItem} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Item Type</Label>
                    <select
                      value={cwType}
                      onChange={(e) =>
                        setCwType(e.target.value as ClassroomItemFull["type"])
                      }
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    >
                      <option value="ASSIGNMENT">Assignment (File/Text Turn-In)</option>
                      <option value="MATERIAL">
                        Study Material / Lecture Notes (Read/Download Only)
                      </option>
                      <option value="QUIZ_ASSIGNMENT">Quiz / Lab Test</option>
                      <option value="QUESTION">Short Discussion Question</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Topic / Module</Label>
                    <select
                      value={cwTopicId}
                      onChange={(e) => setCwTopicId(e.target.value)}
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    >
                      <option value="">No Topic</option>
                      {activeDetail.topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                      <option value="__NEW__">+ Create New Topic…</option>
                    </select>
                  </div>
                </div>

                {cwTopicId === "__NEW__" && (
                  <div className="space-y-1">
                    <Label className="text-xs">New Topic Name</Label>
                    <Input
                      placeholder="e.g. Module 2: Dynamic Programming & Greedy Algorithms"
                      value={cwNewTopicName}
                      onChange={(e) => setCwNewTopicName(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">Title *</Label>
                  <Input
                    required
                    placeholder="e.g. Assignment 1: Implement Dijkstra & Bellman-Ford in C++"
                    value={cwTitle}
                    onChange={(e) => setCwTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Instructions / Lecture Summary
                  </Label>
                  <textarea
                    rows={4}
                    placeholder="Provide detailed instructions, grading rubric, or lecture summary…"
                    value={cwDescription}
                    onChange={(e) => setCwDescription(e.target.value)}
                    className="w-full rounded-md border bg-background p-3 text-sm"
                  />
                </div>

                {(cwType === "ASSIGNMENT" ||
                  cwType === "QUIZ_ASSIGNMENT" ||
                  cwType === "QUESTION") && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Points / Max Marks</Label>
                      <Input
                        type="number"
                        value={cwPoints}
                        onChange={(e) => setCwPoints(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Submission Due Date</Label>
                      <Input
                        type="datetime-local"
                        value={cwDueDate}
                        onChange={(e) => setCwDueDate(e.target.value)}
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={cwAllowLate}
                          onChange={(e) => setCwAllowLate(e.target.checked)}
                        />
                        Allow late turn-in after deadline
                      </label>
                    </div>
                  </div>
                )}

                {/* File uploads & Reference Links */}
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <div className="text-xs font-semibold">
                    Attach Lecture Slides, PDFs, Lab Manuals, or Links
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent">
                      <Upload className="h-3.5 w-3.5 text-indigo-600" />
                      Upload Files
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files) {
                            setCwFiles((prev) => [
                              ...prev,
                              ...Array.from(e.target.files!),
                            ]);
                          }
                        }}
                      />
                    </label>

                    <Input
                      placeholder="Link title (optional)"
                      value={cwLinkTitle}
                      onChange={(e) => setCwLinkTitle(e.target.value)}
                      className="h-8 w-36 text-xs"
                    />
                    <Input
                      placeholder="https://..."
                      value={cwLinkUrl}
                      onChange={(e) => setCwLinkUrl(e.target.value)}
                      className="h-8 w-44 text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => {
                        if (!cwLinkUrl.trim()) return;
                        setCwLinks((prev) => [
                          ...prev,
                          {
                            title: cwLinkTitle.trim() || cwLinkUrl.trim(),
                            url: cwLinkUrl.trim(),
                          },
                        ]);
                        setCwLinkTitle("");
                        setCwLinkUrl("");
                      }}
                    >
                      + Add Link
                    </Button>
                  </div>

                  {(cwFiles.length > 0 || cwLinks.length > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {cwFiles.map((f, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded border bg-background px-2 py-0.5 text-xs"
                        >
                          <Paperclip className="h-3 w-3 text-indigo-600" />
                          {f.name}
                        </span>
                      ))}
                      {cwLinks.map((l, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded border bg-background px-2 py-0.5 text-xs"
                        >
                          <Link2 className="h-3 w-3 text-indigo-600" />
                          {l.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCreateItemModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={creatingCw}
                    className="bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    {creatingCw ? "Publishing…" : "Publish & Notify Students"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
