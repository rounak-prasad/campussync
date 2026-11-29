import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPermissionUser } from "@/lib/permissions";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { nextUnitRequestRef } from "@/lib/unit-requests";
import { notifyMany } from "@/lib/notify";
import { triggerPusher } from "@/lib/pusher-server";
import { channels as realtimeChannels, events } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getPermissionUser();
  if (!user || user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureWorkspaceTables();
  const { searchParams } = new URL(req.url);
  const requestedSlug = searchParams.get("slug");

  const [allChannels, units] = await Promise.all([
    prisma.workroomChannel.findMany({
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { messages: true } } },
    }),
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  const activeChannel =
    allChannels.find((c) => c.slug === requestedSlug) || allChannels[0] || null;

  const messages = activeChannel
    ? await prisma.workroomMessage.findMany({
        where: { channelId: activeChannel.id },
        orderBy: { createdAt: "asc" },
        take: 80,
      })
    : [];

  return NextResponse.json({
    channels: allChannels.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      badge: c.badge,
      messageCount: c._count.messages,
    })),
    activeChannel: activeChannel
      ? {
          id: activeChannel.id,
          slug: activeChannel.slug,
          name: activeChannel.name,
          description: activeChannel.description,
          badge: activeChannel.badge,
        }
      : null,
    messages: messages.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
    units,
    myPrimaryUnitCode: user.memberships[0]?.code || "ADMIN",
  });
}

export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user || user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureWorkspaceTables();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "sendMessage");
  const actorName = user.name || "University Staff";
  const myUnitCode = user.memberships[0]?.code || "STAFF";

  // 1. Create a new Workroom Channel
  if (action === "createChannel") {
    const rawName = String(body.name || "").trim();
    if (!rawName) {
      return NextResponse.json({ error: "Channel name is required." }, { status: 400 });
    }
    const slug = rawName
      .toLowerCase()
      .replace(/^#+/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36);
    const created = await prisma.workroomChannel.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        name: rawName.startsWith("#") ? rawName : `#${slug}`,
        description:
          String(body.description || "").trim() ||
          `Dedicated coordination channel created by ${actorName} (${myUnitCode}).`,
        badge: String(body.badge || myUnitCode).toUpperCase(),
      },
    });
    return NextResponse.json({ channel: created }, { status: 201 });
  }

  // 2. Post a Message (with automatic @UNIT detection & live Pusher broadcast)
  if (action === "sendMessage") {
    const channelId = String(body.channelId || "");
    const text = String(body.body || "").trim();
    if (!channelId || !text) {
      return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
    }

    const ch = await prisma.workroomChannel.findUnique({ where: { id: channelId } });
    if (!ch) return NextResponse.json({ error: "Channel not found." }, { status: 404 });

    // Extract @UNIT mention (e.g. @EXAM, @ACCT, @LIB, @CSE) and #REF (e.g. REQ-2026-0001, FILE-CGU-2026-0001)
    const mentionMatch = text.match(/@([A-Za-z_]{2,10})/);
    const refMatch = text.match(/\b((?:REQ|IDR|DEC|FILE|ALLOC|GP)-[A-Z0-9-]+)\b/i);
    const mentionedUnitCode = mentionMatch ? mentionMatch[1].toUpperCase() : null;
    const linkedRef = refMatch ? refMatch[1].toUpperCase() : null;

    const msg = await prisma.workroomMessage.create({
      data: {
        channelId,
        authorId: user.id,
        authorName: actorName,
        authorRoleTitle: user.memberships[0]?.role || user.role,
        unitCode: myUnitCode,
        body: text,
        mentionedUnitCode,
        linkedRef,
        isPinned: Boolean(body.isPinned),
      },
    });

    const serialized = { ...msg, createdAt: msg.createdAt.toISOString() };
    await triggerPusher(
      realtimeChannels.workroom(ch.slug),
      events.workroomMessage,
      serialized
    ).catch(() => {});

    // If a valid @UNIT was tagged, notify all members of that department immediately!
    if (mentionedUnitCode) {
      const targetUnit = await prisma.unit.findUnique({
        where: { code: mentionedUnitCode },
        select: { id: true, code: true },
      });
      if (targetUnit) {
        const members = await prisma.membership.findMany({
          where: { unitId: targetUnit.id, userId: { not: user.id } },
          select: { userId: true },
        });
        await notifyMany(
          members.map((m) => m.userId),
          {
            kind: "CHAT",
            title: `${actorName} (${myUnitCode}) tagged @${targetUnit.code} in ${ch.name}`,
            body: text.slice(0, 220),
            url: `/dashboard/chat?slug=${ch.slug}`,
            unitCode: myUnitCode,
          },
          "HIGH"
        ).catch(() => {});
      }
    }

    return NextResponse.json({ message: serialized }, { status: 201 });
  }

  // 3. 1-Click Convert Chat Message into a Formal Tracked Inter-Department Request (UnitRequest)
  if (action === "convertToUnitRequest") {
    const messageId = String(body.messageId || "");
    const toUnitCode = String(body.toUnitCode || "").toUpperCase();
    const msg = await prisma.workroomMessage.findUnique({ where: { id: messageId } });
    if (!msg) return NextResponse.json({ error: "Message not found." }, { status: 404 });

    const allUnits = await prisma.unit.findMany({ where: { isActive: true } });
    const toUnit =
      allUnits.find((u) => u.code === (toUnitCode || msg.mentionedUnitCode || "REG")) ||
      allUnits.find((u) => u.code === "REG") ||
      allUnits[0];
    const fromUnitId =
      user.memberships[0]?.unitId ||
      allUnits.find((u) => u.id !== toUnit?.id)?.id ||
      allUnits[0]?.id;

    if (!toUnit || !fromUnitId) {
      return NextResponse.json({ error: "Units not configured." }, { status: 400 });
    }

    const createdReq = await prisma.$transaction(async (tx) => {
      const refNo = await nextUnitRequestRef(tx);
      const ur = await tx.unitRequest.create({
        data: {
          refNo,
          fromUnitId,
          toUnitId: toUnit.id,
          raisedById: user.id,
          title: msg.body.slice(0, 110),
          details: `Converted from Workroom message by ${actorName}:\n\n"${msg.body}"`,
          priority: "NORMAL",
          neededBy: new Date(Date.now() + 48 * 3600_000),
          messages: {
            create: {
              authorName: actorName,
              unitCode: myUnitCode,
              kind: "STATUS",
              body: `Created directly from Department Workroom chat.`,
            },
          },
        },
      });
      await tx.workroomMessage.update({
        where: { id: msg.id },
        data: { convertedTaskRef: refNo },
      });
      return ur;
    });

    const targetMembers = await prisma.membership.findMany({
      where: { unitId: toUnit.id, userId: { not: user.id } },
      select: { userId: true },
    });
    await notifyMany(
      targetMembers.map((m) => m.userId),
      {
        kind: "UNIT_REQUEST",
        title: `New Dept Task ${createdReq.refNo} (from Workroom Chat)`,
        body: msg.body.slice(0, 200),
        url: `/dashboard/unit-requests?open=${createdReq.id}`,
        unitCode: myUnitCode,
      },
      "ROUTINE"
    ).catch(() => {});

    return NextResponse.json({
      refNo: createdReq.refNo,
      toUnitCode: toUnit.code,
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
