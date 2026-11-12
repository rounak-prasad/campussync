import { redirect } from "next/navigation";
import { ShieldOff } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { NoticeForm } from "@/components/NoticeForm";
import { PRIORITIES } from "@/types";
import type { Priority } from "@/types";

export const dynamic = "force-dynamic";

// Shared authoring page (Part 3): staff draft within their units, Deputies and
// Heads publish unit-scoped notices, Leadership publishes institution-wide.
// The platform admin configures the system but does not author content —
// a deliberate separation-of-duties choice (spec §3).
export default async function NewNoticePage({
  searchParams,
}: {
  searchParams: {
    title?: string;
    content?: string;
    units?: string;
    departments?: string; // legacy prefill links
    priority?: string;
    public?: string;
    tags?: string;
  };
}) {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  const canPublishGlobal = can(user, "notice.publish_global");
  const canDraftSomewhere =
    canPublishGlobal ||
    user.memberships.some((m) =>
      can(user, "notice.draft", { unit: { id: m.unitId } })
    );
  const canPublishSomewhere = user.memberships.some((m) =>
    can(user, "notice.publish", { unit: { id: m.unitId } })
  );

  if (!canDraftSomewhere) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Alert>
          <ShieldOff className="h-4 w-4" />
          <AlertTitle>
            {user.role === "SUPER_ADMIN"
              ? "Platform admins don't author notices"
              : "No drafting authority"}
          </AlertTitle>
          <AlertDescription>
            {user.role === "SUPER_ADMIN"
              ? "Separation of duties: the platform admin configures units, the catalog and users, but notices are authored by unit staff, published by Deputies/Heads, and institution-wide notices by Leadership."
              : "Drafting a notice needs membership in a unit. Ask an administrator to add you to one."}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const [units, dependencies] = await Promise.all([
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        code: true,
        type: true,
        location: true,
        parentId: true,
      },
    }),
    prisma.unitDependency.findMany({
      select: {
        id: true,
        dependentId: true,
        prerequisiteId: true,
        type: true,
        note: true,
      },
    }),
  ]);

  // Prefill support (e.g. from a saved template).
  const validIds = new Set(units.map((u) => u.id));
  const initialUnitIds = (searchParams.units ?? searchParams.departments ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((id) => id && validIds.has(id));

  const initialPriority: Priority = PRIORITIES.includes(
    searchParams.priority as Priority
  )
    ? (searchParams.priority as Priority)
    : "NORMAL";
  const initialPublic = searchParams.public === "1";
  const initialTags = (searchParams.tags ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Create Notice</h1>
        <p className="text-sm text-muted-foreground">
          {canPublishGlobal
            ? "Leadership authority: publish unit-scoped or institution-wide (public board) notices."
            : canPublishSomewhere
              ? "Deputy/Head authority: publish notices for your unit; the coordination graph flags missing prerequisites before you publish."
              : "Staff authority: prepare drafts for your unit — a Deputy or Head reviews and publishes them."}
        </p>
      </div>
      <NoticeForm
        units={units}
        dependencies={dependencies}
        initialTitle={searchParams.title ?? ""}
        initialContent={searchParams.content ?? ""}
        initialUnitIds={initialUnitIds}
        initialPriority={initialPriority}
        initialPublic={initialPublic && canPublishGlobal}
        initialTags={initialTags}
        canPublish={canPublishSomewhere}
        canPublishGlobal={canPublishGlobal}
        detailBasePath="/notices"
      />
    </div>
  );
}
