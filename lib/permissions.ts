import { auth } from "@/lib/auth";
import { getUserMemberships } from "@/lib/units";
import type { GlobalRole, UnitRole } from "@prisma/client";

/**
 * Part 3 — Permissions & Authorization (spec §2–§4).
 *
 * Capabilities, not role-checks: permissions are named here, granted to
 * positions in ONE place, and every route asks `can(user, cap, ctx)`.
 * Deny by default. This layer complements — does not replace — the data
 * scoping in lib/requests.ts (`requestAccessWhere`): scoping decides which
 * rows you can READ; capabilities decide which actions you can PERFORM.
 */

// ---------------------------------------------------------------------------
// §2 The capability catalog
// ---------------------------------------------------------------------------

export type Capability =
  // Notices
  | "notice.draft" // create a draft within a unit
  | "notice.publish" // publish a unit-scoped notice
  | "notice.publish_global" // publish institution-wide
  | "notice.edit_any" // edit/corrigendum on others' notices
  // Requests / tickets
  | "request.process" // pick up, set in-progress, note, hold/unblock
  | "request.assign" // assign to a unit member
  | "request.resolve" // mark resolved
  | "request.reject" // decline (reason required)
  | "request.reroute" // move to another unit
  | "record.release" // sign off on official records (certificates, transcripts)
  // Configuration
  | "unit.configure" // create/edit units + dependency graph
  | "requesttype.manage" // edit the request-type catalog
  | "sla.adjust" // change a unit's SLA budgets
  | "sla.run" // trigger the SLA sweep
  | "member.manage" // manage memberships within a unit
  | "member.manage_any" // manage memberships across all units
  // Oversight
  | "analytics.view_unit"
  | "analytics.view_institution"
  | "escalation.handle"
  | "confidential.handle" // resolved dynamically — see §4
  // The Guardian (Phase 4 §6) — even overriding the AI is permissioned
  | "notice.publish_despite_warning" // publish over a HIGH guardian finding
  | "knowledge.manage" // rulebook, calendar, hard-rule flags
  | "guardian.view_reports" // findings analytics (IQAC dashboard)
  // The Representative & the promulgation clock (Phase 5 §6)
  | "rule.promulgate" // manage rule lifecycle + bindings + announce
  | "rule.make_effective_despite_warning" // force a rule effective when not PROMULGATED (recorded)
  | "representative.view" // see the Representative's cohort briefs
  // Rule deliberation & adoption (Phase 6 §5)
  | "proposal.create" // raise a RuleProposal (any unit member)
  | "proposal.deliberate" // comment + signal on a proposal's involved units
  | "proposal.adopt" // accountable adoption — authority must cover the scope
  // The interoperable accountability layer (Phase 7 §6)
  | "integration.manage" // configure sources, field mappings, secrets
  | "integration.view_sync" // sync health / observability
  | "accountability.export" // IQAC accreditation evidence export
  // Joint decisions — cross-unit decisions with follow-through
  | "decision.raise" // put a matter to other units (any unit member)
  | "decision.respond" // record a unit's position (its Head or Deputy)
  | "decision.conclude" // conclude a matter — see canConcludeDecision
  | "decision.act" // report an action item done (members of the owning unit)
  // Shared resource desk
  | "resource.manage" // list / edit / retire a unit's shareable resources
  | "resource.book" // request a resource on behalf of a unit (any member)
  | "resource.approve" // approve or decline requests for a unit's resources
  // Department-to-department requests
  | "unitrequest.raise" // ask another unit for something, on behalf of your unit
  | "unitrequest.handle" // pick up, reply to and complete requests sent to your unit
  | "unitrequest.decline"; // refuse a request sent to your unit (Head or Deputy)

// ---------------------------------------------------------------------------
// §3 The grant map (position → capabilities). A user's effective capabilities
// = global-role grants ∪ the grants from their UnitRole in the acted-on unit.
// ---------------------------------------------------------------------------

// Institution-wide grants from the global role.
const GLOBAL_ROLE_CAPS: Record<GlobalRole, Capability[]> = {
  STUDENT: [], // request creation is requester-based (see §5)
  STAFF: [], // all power comes from unit membership
  LEADERSHIP: [
    // Registrar / VC / Principal: cross-unit authority
    "notice.publish_global",
    "notice.edit_any",
    "request.resolve",
    "request.reject",
    "request.reroute",
    "request.assign",
    "analytics.view_unit",
    "analytics.view_institution",
    "escalation.handle",
    "notice.publish_despite_warning", // Phase 4: may override a HIGH finding
    "guardian.view_reports",
    // Phase 5: the Registrar promulgates rules and is briefed by the Representative
    "rule.promulgate",
    "rule.make_effective_despite_warning",
    "representative.view",
    // Phase 6: Leadership may propose, deliberate and adopt at any scope
    "proposal.create",
    "proposal.deliberate",
    "proposal.adopt",
    // Phase 7: Leadership sees sync health and exports accreditation evidence
    "integration.view_sync",
    "accountability.export",
    // Joint decisions: Leadership may raise a matter and settle any of them
    "decision.raise",
    "decision.conclude",
    "resource.book",
    "unitrequest.raise",
    // NOTE: no unit.configure, and no confidential.handle unless a committee member
  ],
  SUPER_ADMIN: [
    // platform configuration, NOT content authority
    "unit.configure",
    "requesttype.manage",
    "member.manage_any",
    "sla.run",
    "knowledge.manage", // Phase 4: loads the rulebook/calendar (with IQAC)
    "rule.promulgate", // Phase 5: platform admin manages the rule lifecycle
    "integration.manage", // Phase 7: configure ERP/SIS sources + field mappings
    "resource.manage", // platform config: may list resources for any unit
    "integration.view_sync",
    "analytics.view_unit",
    "analytics.view_institution",
    // deliberately NOT: notice.publish_global, record.release, confidential.handle
    // (platform admin ≠ academic/records authority — a separation-of-duties choice)
  ],
};

// Grants from a membership's UnitRole, scoped to THAT unit.
const UNIT_ROLE_CAPS: Record<UnitRole, Capability[]> = {
  STAFF: [
    "notice.draft",
    "request.process",
    "proposal.create",
    "proposal.deliberate",
    "decision.raise",
    "decision.act",
    "resource.book",
    "unitrequest.raise",
    "unitrequest.handle",
  ],
  DEPUTY: [
    "notice.draft",
    "notice.publish",
    "request.process",
    "request.resolve",
    "request.assign",
    "analytics.view_unit",
    "proposal.create", // Phase 6: any unit member may propose & deliberate
    "proposal.deliberate",
    "decision.raise",
    "decision.respond", // a Deputy may speak for the unit
    "decision.act",
    "resource.book",
    "resource.manage",
    "resource.approve",
    "unitrequest.raise",
    "unitrequest.handle",
    "unitrequest.decline",
  ],
  HEAD: [
    "notice.draft",
    "notice.publish",
    "request.process",
    "request.resolve",
    "request.assign",
    "request.reject",
    "request.reroute",
    "record.release",
    "member.manage",
    "sla.adjust",
    "analytics.view_unit",
    "notice.publish_despite_warning", // Phase 4: override within their own unit
    "representative.view", // Phase 5: a unit Head is briefed before unit decisions
    "proposal.create", // Phase 6
    "proposal.deliberate",
    "proposal.adopt", // Phase 6: a Head adopts proposals scoped to their unit
    "decision.raise",
    "decision.respond",
    "decision.conclude", // only by consensus — see canConcludeDecision
    "decision.act",
    "resource.book",
    "resource.manage",
    "resource.approve",
    "unitrequest.raise",
    "unitrequest.handle",
    "unitrequest.decline",
  ],
  MEMBER: [
    // committee participant (ICC/anti-ragging)
    "request.process",
    "request.resolve",
    "proposal.create",
    "proposal.deliberate",
    "decision.raise",
    "decision.act",
    "resource.book",
    "unitrequest.raise",
    "unitrequest.handle",
  ],
};

// ---------------------------------------------------------------------------
// §4 The can() contract
// ---------------------------------------------------------------------------

export interface PermissionUser {
  id: string;
  role: GlobalRole;
  name: string | null;
  memberships: { unitId: string; code: string; role: UnitRole }[];
}

// Phase 4 §6: the IQAC committee co-owns institutional memory. Membership in
// this unit (by code) grants the guardian's curation/analytics capabilities.
const IQAC_UNIT_CODE = process.env.GUARDIAN_IQAC_CODE || "IQAC";

export type Ctx = {
  unit?: { id: string };
  request?: { ownerUnitId: string; isConfidential: boolean };
};

export function can(user: PermissionUser, cap: Capability, ctx?: Ctx): boolean {
  // Phase 4 §6: knowledge.manage / guardian.view_reports also flow from IQAC
  // committee membership (in addition to the global grants below).
  if (
    (cap === "knowledge.manage" ||
      cap === "guardian.view_reports" ||
      cap === "accountability.export") && // Phase 7 §5: IQAC owns accreditation evidence
    user.memberships.some((m) => m.code === IQAC_UNIT_CODE)
  ) {
    return true;
  }

  // Confidential handling is membership-based, never role-based.
  if (cap === "confidential.handle") {
    const ownerUnitId = ctx?.request?.ownerUnitId;
    return (
      !!ownerUnitId && user.memberships.some((m) => m.unitId === ownerUnitId)
    );
  }

  const caps = new Set<Capability>(GLOBAL_ROLE_CAPS[user.role]);
  const unitId = ctx?.unit?.id ?? ctx?.request?.ownerUnitId;
  if (unitId) {
    const m = user.memberships.find((mm) => mm.unitId === unitId);
    if (m) UNIT_ROLE_CAPS[m.role].forEach((c) => caps.add(c));
  }

  // A confidential request additionally requires committee membership for
  // EVERY action — the read filter and this write filter agree.
  if (
    ctx?.request?.isConfidential &&
    !user.memberships.some((m) => m.unitId === ctx.request!.ownerUnitId)
  ) {
    return false;
  }
  return caps.has(cap);
}

// ---------------------------------------------------------------------------
// Session plumbing: load memberships once per request (cached in
// getUserMemberships) so can() stays synchronous and cheap.
// ---------------------------------------------------------------------------

export async function getPermissionUser(): Promise<PermissionUser | null> {
  const session = await auth();
  if (!session?.user) return null;
  const memberships =
    session.user.role === "STUDENT"
      ? []
      : await getUserMemberships(session.user.id);
  return {
    id: session.user.id,
    role: session.user.role,
    name: session.user.name ?? null,
    memberships: memberships.map((m) => ({
      unitId: m.unitId,
      code: m.unitCode,
      role: m.role,
    })),
  };
}

// ---------------------------------------------------------------------------
// Notice-authoring helpers (route checklist §6 rows 1–3). Publishing
// institution-wide (the public student board) needs notice.publish_global;
// a unit-scoped publish needs notice.publish in at least one targeted unit;
// drafting needs notice.draft likewise (any publish authority implies it).
// ---------------------------------------------------------------------------

export function canAuthorNotice(
  user: PermissionUser,
  targetUnitIds: string[],
  opts: { publish: boolean; isPublic: boolean }
): boolean {
  if (can(user, "notice.publish_global")) return true;
  if (opts.publish && opts.isPublic) return false; // institution-wide needs global
  const cap: Capability = opts.publish ? "notice.publish" : "notice.draft";
  return targetUnitIds.some(
    (id) =>
      can(user, cap, { unit: { id } }) ||
      (!opts.publish && can(user, "notice.publish", { unit: { id } }))
  );
}

// ---------------------------------------------------------------------------
// Phase 6 §5 — proposal helpers. Deliberation is membership-scoped to the
// proposal's involved units; adoption authority must COVER the proposal's
// scope (a Head adopts unit-scoped rules; institution-wide needs Leadership).
// ---------------------------------------------------------------------------

/** May this user deliberate (comment + signal) on a proposal? */
export function canDeliberateProposal(
  user: PermissionUser,
  involvedUnitIds: string[]
): boolean {
  if (can(user, "proposal.adopt")) return true; // Leadership oversees all deliberation
  return involvedUnitIds.some((id) => can(user, "proposal.deliberate", { unit: { id } }));
}

/**
 * May this user ADOPT/REJECT this proposal? Leadership (global proposal.adopt)
 * may decide at any scope. A unit Head may decide a proposal that is scoped to
 * their unit and is NOT institution-wide (no all-branches / cross-unit reach).
 */
export function canAdoptProposal(
  user: PermissionUser,
  proposal: { originUnitId: string | null; institutionWide: boolean }
): boolean {
  // Global proposal.adopt (Leadership) — any scope.
  if (GLOBAL_ROLE_CAPS[user.role].includes("proposal.adopt")) return true;
  // A Head's authority is bounded to their own unit and to unit-scoped rules.
  if (proposal.institutionWide || !proposal.originUnitId) return false;
  return can(user, "proposal.adopt", { unit: { id: proposal.originUnitId } });
}

// ---------------------------------------------------------------------------
// Joint decisions. Leadership may conclude any matter. The Head of the unit
// that raised it may conclude it only by CONSENSUS: every involved unit has
// answered and none objects. An objection therefore sends the matter up to
// Leadership instead of letting one unit overrule another.
// ---------------------------------------------------------------------------

export function canConcludeDecision(
  user: PermissionUser,
  decision: { originUnitId: string; stances: string[] }
): boolean {
  if (GLOBAL_ROLE_CAPS[user.role].includes("decision.conclude")) return true;
  const consensus =
    decision.stances.length > 0 &&
    decision.stances.every((s) => s !== "PENDING" && s !== "OBJECT");
  return consensus && can(user, "decision.conclude", { unit: { id: decision.originUnitId } });
}

/** Optional finance separation-of-duties (§5): flagged type codes via env. */
export function sodFlaggedTypes(): Set<string> {
  return new Set(
    (process.env.FINANCE_SOD_TYPES || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
  );
}
