import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageClassroom } from "@/lib/classroom";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureWorkspaceTables();
  const now = new Date();
  const activeSession = await prisma.classroomCheckInCode.findFirst({
    where: {
      classroomId: params.id,
      isActive: true,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!activeSession) {
    return NextResponse.json({ activeCheckIn: null });
  }

  const isTeacher = await canManageClassroom(
    { id: session.user.id, role: session.user.role },
    params.id
  );

  return NextResponse.json({
    activeCheckIn: {
      id: activeSession.id,
      // Only instructors see the projected OTP code on their dashboard; students must type it from the classroom board!
      otpCode: isTeacher ? activeSession.otpCode : null,
      lectureDate: activeSession.lectureDate,
      topicCovered: activeSession.topicCovered,
      expiresAt: activeSession.expiresAt.toISOString(),
      checkedInCount: activeSession.checkedInStudentIds.length,
      alreadyCheckedIn: activeSession.checkedInStudentIds.includes(session.user.id),
    },
  });
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureWorkspaceTables();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  // 1. Instructor starts a 10-minute Live 4-Digit OTP Check-In
  if (action === "startOtpSession") {
    const allowed = await canManageClassroom(
      { id: session.user.id, role: session.user.role },
      params.id
    );
    if (!allowed) {
      return NextResponse.json({ error: "Only course instructors can start OTP check-in." }, { status: 403 });
    }

    await prisma.classroomCheckInCode.updateMany({
      where: { classroomId: params.id, isActive: true },
      data: { isActive: false },
    });

    const otpCode = String(Math.floor(1000 + Math.random() * 9000));
    const created = await prisma.classroomCheckInCode.create({
      data: {
        classroomId: params.id,
        otpCode,
        lectureDate: String(body.lectureDate || new Date().toISOString().slice(0, 10)),
        topicCovered: String(body.topicCovered || "Live Lecture Session").trim(),
        expiresAt: new Date(Date.now() + 10 * 60_000),
        isActive: true,
        checkedInStudentIds: [],
        createdByName: session.user.name || "Professor",
      },
    });

    return NextResponse.json({
      session: {
        id: created.id,
        otpCode: created.otpCode,
        expiresAt: created.expiresAt.toISOString(),
        checkedInCount: 0,
      },
    });
  }

  // 2. Student submits the 4-digit OTP projected in class
  if (action === "studentSubmitOtp") {
    const code = String(body.otpCode || "").trim();
    const active = await prisma.classroomCheckInCode.findFirst({
      where: {
        classroomId: params.id,
        isActive: true,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!active) {
      return NextResponse.json(
        { error: "No active OTP attendance window is open right now." },
        { status: 400 }
      );
    }
    if (active.otpCode !== code) {
      return NextResponse.json(
        { error: "Incorrect 4-digit OTP code. Please check the classroom screen." },
        { status: 400 }
      );
    }

    if (!active.checkedInStudentIds.includes(session.user.id)) {
      const nextIds = [...active.checkedInStudentIds, session.user.id];
      await prisma.classroomCheckInCode.update({
        where: { id: active.id },
        data: { checkedInStudentIds: nextIds },
      });

      // Immediately boost/update student's live AttendanceSummary
      const existing = await prisma.attendanceSummary.findFirst({
        where: { studentId: session.user.id },
        orderBy: { syncedAt: "desc" },
      });
      const term = existing?.term || "Odd 2026-27";
      const nextPct = Math.round(Math.min(100, (existing?.percentage ?? 84) + 1.5) * 10) / 10;
      await prisma.attendanceSummary.upsert({
        where: { studentId_term: { studentId: session.user.id, term } },
        update: { percentage: nextPct, syncedAt: new Date() },
        create: { studentId: session.user.id, term, percentage: nextPct },
      });
    }

    return NextResponse.json({ ok: true, percentageUpdated: true });
  }

  // 3. Instructor closes OTP window & syncs checked-in students into rollCallMap
  if (action === "closeOtpSession") {
    const allowed = await canManageClassroom(
      { id: session.user.id, role: session.user.role },
      params.id
    );
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const active = await prisma.classroomCheckInCode.findFirst({
      where: { classroomId: params.id, isActive: true },
      orderBy: { createdAt: "desc" },
    });
    if (active) {
      await prisma.classroomCheckInCode.update({
        where: { id: active.id },
        data: { isActive: false },
      });
    }
    return NextResponse.json({
      closed: true,
      checkedInStudentIds: active?.checkedInStudentIds ?? [],
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
