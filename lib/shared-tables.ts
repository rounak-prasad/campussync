import type { TableAccessLevel } from "@prisma/client";

/**
 * Access resolution for shared data tables (Form & PDF Maker). Lives in lib/
 * because Next.js route files may only export HTTP handlers and route config.
 */
export type ResolvedTableAccess = "OWNER" | "EDIT" | "VIEW" | "NONE";

export function resolveUserTableAccess(opts: {
  userId: string;
  userRole: string;
  userUnitIds: Set<string>;
  table: {
    createdById: string;
    ownerUnitId: string | null;
    isInstitutionWide: boolean;
    shares: { unitId: string; accessLevel: TableAccessLevel }[];
  };
}): ResolvedTableAccess {
  if (
    opts.userRole === "SUPER_ADMIN" ||
    opts.userRole === "LEADERSHIP" ||
    opts.table.createdById === opts.userId ||
    (opts.table.ownerUnitId && opts.userUnitIds.has(opts.table.ownerUnitId))
  ) {
    return "OWNER";
  }

  let hasView = opts.table.isInstitutionWide;
  for (const s of opts.table.shares) {
    if (opts.userUnitIds.has(s.unitId)) {
      if (s.accessLevel === "EDIT") return "EDIT";
      if (s.accessLevel === "VIEW") hasView = true;
    }
  }

  return hasView ? "VIEW" : "NONE";
}
