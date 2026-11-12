"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  GitBranch,
  GraduationCap,
  Loader2,
  Megaphone,
  Paperclip,
  Plane,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Tag,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MentionTextarea } from "@/components/MentionTextarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Markdown } from "@/components/Markdown";
import { PriorityBadge } from "@/components/PriorityBadge";
import { useToast } from "@/components/ui/use-toast";
import { cn, formatBytes } from "@/lib/utils";
import { verdictMeta } from "@/lib/compliance";
import { PRIORITIES, UNIT_TYPES, UNIT_TYPE_LABEL } from "@/types";
import type {
  CohortTargetInput,
  DependencyEdge,
  ImpactReport,
  Priority,
  Severity,
  UnitOption,
  UnitType,
} from "@/types";

const SEVERITY_STYLE: Record<Severity, string> = {
  INFO: "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200",
  LOW: "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200",
  MEDIUM:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200",
  HIGH: "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200",
};

interface ImpactCheckResult {
  report: ImpactReport;
  mode: "advisory" | "enforce";
  enabled: boolean;
  canOverride: boolean;
}

const PRIORITY_RING: Record<Priority, string> = {
  LOW: "data-[on=true]:ring-slate-400 data-[on=true]:bg-slate-50 dark:data-[on=true]:bg-slate-800",
  NORMAL: "data-[on=true]:ring-blue-400 data-[on=true]:bg-blue-50 dark:data-[on=true]:bg-blue-950",
  HIGH: "data-[on=true]:ring-amber-400 data-[on=true]:bg-amber-50 dark:data-[on=true]:bg-amber-950",
  URGENT: "data-[on=true]:ring-red-400 data-[on=true]:bg-red-50 dark:data-[on=true]:bg-red-950",
};

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB
const ALL = "ALL";

interface ConflictItem {
  noticeId: string;
  noticeTitle: string;
  candidateLabel: string;
  existingLabel: string;
  description: string;
}

/** A missing-prerequisite warning, computed deterministically from the graph. */
interface DependencyWarning {
  dependentId: string;
  dependentName: string;
  prerequisiteId: string;
  prerequisiteName: string;
  note: string | null;
}

export function NoticeForm({
  units,
  dependencies,
  initialTitle = "",
  initialContent = "",
  initialUnitIds = [],
  initialPriority = "NORMAL",
  initialPublic = false,
  initialTags = [],
  canPublish = true,
  canPublishGlobal = true,
  detailBasePath = "/admin/notices",
}: {
  units: UnitOption[];
  dependencies: DependencyEdge[];
  initialTitle?: string;
  initialContent?: string;
  initialUnitIds?: string[];
  initialPriority?: Priority;
  initialPublic?: boolean;
  initialTags?: string[];
  /** Part 3: notice.publish in one of the user's units (Deputy/Head). */
  canPublish?: boolean;
  /** Part 3: notice.publish_global (Leadership) — gates the public board. */
  canPublishGlobal?: boolean;
  /** Where to send the author after creation (role-dependent). */
  detailBasePath?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [title, setTitle] = React.useState(initialTitle);
  const [content, setContent] = React.useState(initialContent);
  const [priority, setPriority] = React.useState<Priority>(initialPriority);
  const [deadline, setDeadline] = React.useState("");
  const [selected, setSelected] = React.useState<string[]>(initialUnitIds);
  const [isPublic, setIsPublic] = React.useState(
    canPublishGlobal ? initialPublic : false
  );
  const [tags, setTags] = React.useState<string[]>(initialTags);
  const [tagInput, setTagInput] = React.useState("");
  const [templateOpen, setTemplateOpen] = React.useState(false);
  const [templateName, setTemplateName] = React.useState("");
  const [savingTemplate, setSavingTemplate] = React.useState(false);
  const [files, setFiles] = React.useState<File[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const mayPublish = canPublish || canPublishGlobal;
  const [publishMode, setPublishMode] = React.useState<
    "now" | "draft" | "schedule"
  >(mayPublish ? "now" : "draft");
  const [scheduleAt, setScheduleAt] = React.useState("");

  const [checking, setChecking] = React.useState(false);
  const [conflictOpen, setConflictOpen] = React.useState(false);
  const [conflictSummary, setConflictSummary] = React.useState("");
  const [conflictItems, setConflictItems] = React.useState<ConflictItem[]>([]);
  const [pendingDates, setPendingDates] = React.useState<unknown[]>([]);
  const [feasibility, setFeasibility] = React.useState<{
    severity: string;
    message: string;
    suggestedGuidance: string;
  } | null>(null);
  const [impact, setImpact] = React.useState<ImpactCheckResult | null>(null);
  const [overrideReason, setOverrideReason] = React.useState("");
  const [hardship, setHardship] = React.useState<{
    summary: string;
    otherCount: number;
    blocking: {
      id: string;
      noticeTitle: string;
      reasonLabel: string;
      canComplyBy: string | null;
      note: string | null;
      verdict: string;
      confidence: number | null;
    }[];
  } | null>(null);

  const [unitQuery, setUnitQuery] = React.useState("");

  // ---- Cohort audience (structured: branch / semester / section / batch) ----
  const branches = React.useMemo(
    () => units.filter((u) => u.type === "ACADEMIC"),
    [units]
  );
  const [cohorts, setCohorts] = React.useState<CohortTargetInput[]>([]);
  const [cBranch, setCBranch] = React.useState<string>(ALL);
  const [cSemester, setCSemester] = React.useState<string>(ALL);
  const [cSection, setCSection] = React.useState("");
  const [cBatch, setCBatch] = React.useState("");

  const unitById = React.useMemo(() => {
    const m = new Map<string, UnitOption>();
    units.forEach((u) => m.set(u.id, u));
    return m;
  }, [units]);

  const addCohort = () => {
    const row: CohortTargetInput = {
      branchUnitId: cBranch === ALL ? null : cBranch,
      semester: cSemester === ALL ? null : Number(cSemester),
      section: cSection.trim() ? cSection.trim().toUpperCase() : null,
      batchYear: /^\d{4}$/.test(cBatch.trim()) ? Number(cBatch.trim()) : null,
    };
    if (!row.branchUnitId && !row.semester && !row.section && !row.batchYear) {
      toast({
        title: "Pick at least one cohort field",
        description: "Leaving everything as “All” already reaches everyone.",
        variant: "destructive",
      });
      return;
    }
    const key = JSON.stringify(row);
    if (cohorts.some((c) => JSON.stringify(c) === key)) return;
    setCohorts((prev) => [...prev, row].slice(0, 30));
    setCSection("");
    setCBatch("");
  };

  const cohortLabel = (c: CohortTargetInput) => {
    const parts: string[] = [];
    parts.push(
      c.branchUnitId
        ? unitById.get(c.branchUnitId)?.code ?? "Branch"
        : "All branches"
    );
    if (c.semester) parts.push(`Sem ${c.semester}`);
    if (c.section) parts.push(`Sec ${c.section}`);
    if (c.batchYear) parts.push(`Batch ${c.batchYear}`);
    return parts.join(" · ");
  };

  // ---- Target picker, grouped by UnitType (spec §7) ----
  const toggleUnit = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const q = unitQuery.trim().toLowerCase();
  const visibleUnits = q
    ? units.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.code.toLowerCase().includes(q) ||
          (u.location ?? "").toLowerCase().includes(q)
      )
    : units;

  const grouped = React.useMemo(() => {
    const byType = new Map<UnitType, UnitOption[]>();
    for (const t of UNIT_TYPES) byType.set(t, []);
    for (const u of visibleUnits) byType.get(u.type)?.push(u);
    return UNIT_TYPES.map((t) => ({ type: t, items: byType.get(t) ?? [] })).filter(
      (g) => g.items.length > 0
    );
  }, [visibleUnits]);

  const selectGroup = (items: UnitOption[]) =>
    setSelected((prev) =>
      Array.from(new Set([...prev, ...items.map((u) => u.id)]))
    );
  const clearGroup = (items: UnitOption[]) => {
    const ids = new Set(items.map((u) => u.id));
    setSelected((prev) => prev.filter((id) => !ids.has(id)));
  };
  const selectAllVisible = () => selectGroup(visibleUnits);

  // ---- Dependency hint (deterministic — reads the standing graph, no AI) ----
  const dependencyWarnings: DependencyWarning[] = React.useMemo(() => {
    const sel = new Set(selected);
    const out: DependencyWarning[] = [];
    for (const edge of dependencies) {
      if (edge.type !== "PREREQUISITE") continue;
      if (!sel.has(edge.dependentId)) continue;
      if (sel.has(edge.prerequisiteId)) continue;
      const dep = unitById.get(edge.dependentId);
      const pre = unitById.get(edge.prerequisiteId);
      if (!dep || !pre) continue;
      out.push({
        dependentId: dep.id,
        dependentName: dep.name,
        prerequisiteId: pre.id,
        prerequisiteName: pre.name,
        note: edge.note,
      });
    }
    return out;
  }, [selected, dependencies, unitById]);

  const addMissingPrerequisites = () =>
    setSelected((prev) =>
      Array.from(
        new Set([...prev, ...dependencyWarnings.map((w) => w.prerequisiteId)])
      )
    );

  // ---- Audience tags (free-text extra labels; structured audience above) ----
  const addTag = (raw: string) => {
    raw
      .split(",")
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .forEach((t) =>
        setTags((prev) =>
          prev.some((x) => x.toLowerCase() === t.toLowerCase())
            ? prev
            : [...prev, t].slice(0, 30)
        )
      );
    setTagInput("");
  };
  const removeTag = (t: string) =>
    setTags((prev) => prev.filter((x) => x !== t));
  const onTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === "Backspace" && !tagInput && tags.length) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  // ---- Save the current form as a reusable template ----
  const saveTemplate = async () => {
    const name = templateName.trim();
    if (!name) {
      toast({ title: "Give the template a name", variant: "destructive" });
      return;
    }
    if (!title.trim()) {
      toast({ title: "Add a title before saving a template", variant: "destructive" });
      return;
    }
    setSavingTemplate(true);
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          title: title.trim(),
          content,
          priority,
          isPublic,
          unitIds: selected,
          audienceTags: tags,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save template");
      }
      setTemplateOpen(false);
      setTemplateName("");
      toast({
        title: "Template saved",
        description: "Reuse it any time from the Templates page.",
      });
    } catch (err) {
      toast({
        title: "Could not save template",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "destructive",
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  const onSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    const tooBig = picked.find((f) => f.size > MAX_FILE_SIZE);
    if (tooBig) {
      toast({
        title: `"${tooBig.name}" is larger than 8 MB`,
        variant: "destructive",
      });
      e.target.value = "";
      return;
    }
    setFiles((prev) => [...prev, ...picked]);
    e.target.value = "";
  };

  const removeFile = (index: number) =>
    setFiles((prev) => prev.filter((_, i) => i !== index));

  const addSuggestedGuidance = () => {
    if (!feasibility?.suggestedGuidance) return;
    setContent((c) =>
      c.trim()
        ? `${c.trim()}\n\n${feasibility.suggestedGuidance}`
        : feasibility.suggestedGuidance
    );
    setConflictOpen(false);
    toast({
      title: "Guidance added to the notice",
      description: "Review the content, then publish again.",
    });
  };

  const publish = async (extractedDates: unknown[]) => {
    setConflictOpen(false);
    setSubmitting(true);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          content,
          priority,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          unitIds: selected,
          cohorts,
          isPublic,
          audienceTags: tags,
          extractedDates,
          mode: publishMode,
          publishAt:
            publishMode === "schedule" && scheduleAt
              ? new Date(scheduleAt).toISOString()
              : null,
          // Phase 4: the guardian report the author saw + their override reason.
          impactReport: impact?.report ?? null,
          overrideReason: overrideReason.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create notice");
      }
      const data = (await res.json()) as { id: string };

      // Upload attachments (if any) to the freshly created notice.
      if (files.length > 0) {
        try {
          const fd = new FormData();
          files.forEach((f) => fd.append("files", f));
          const up = await fetch(`/api/notices/${data.id}/attachments`, {
            method: "POST",
            body: fd,
          });
          if (!up.ok) {
            const e = await up.json().catch(() => ({}));
            toast({
              title: "Notice published, but attachments failed",
              description: e.error || "Some files could not be uploaded.",
              variant: "destructive",
            });
          }
        } catch {
          toast({
            title: "Notice published, but attachments failed to upload",
            variant: "destructive",
          });
        }
      }

      // Re-index dates from content + attachments (incl. scanned) so the
      // conflict guard remembers them. Fire-and-forget; never blocks redirect.
      fetch(`/api/notices/${data.id}/index-dates`, { method: "POST" }).catch(
        () => {}
      );

      const verb =
        publishMode === "draft"
          ? "saved as draft"
          : publishMode === "schedule"
            ? "scheduled"
            : "published";
      toast({
        title: `Notice ${verb}`,
        description:
          publishMode === "now"
            ? "Targeted units have been notified."
            : publishMode === "schedule"
              ? "It will publish automatically at the chosen time."
              : "Publish it from the notice page when you're ready.",
      });
      router.push(`${detailBasePath}/${data.id}`);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not create notice",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "destructive",
      });
      setSubmitting(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ title: "Title is required", variant: "destructive" });
      return;
    }
    if (selected.length === 0) {
      toast({
        title: "Select at least one target unit",
        variant: "destructive",
      });
      return;
    }

    if (publishMode === "schedule" && !scheduleAt) {
      toast({
        title: "Pick a date & time to schedule",
        variant: "destructive",
      });
      return;
    }
    // Drafts are not published, so skip the pre-publish reviews.
    if (publishMode === "draft") {
      await publish([]);
      return;
    }

    // Run both pre-publish reviews in parallel: date conflicts + feasibility.
    // The dependency hint is computed locally (deterministic) and joins them.
    setChecking(true);
    const deadlineISO = deadline ? new Date(deadline).toISOString() : null;
    setImpact(null);
    setOverrideReason("");
    try {
      const [conflictData, feasData, hardshipData, impactData] = await Promise.all([
        fetch("/api/notices/check-conflicts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, deadline: deadlineISO }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch("/api/notices/assess-feasibility", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: title.trim(),
            content,
            deadline: deadlineISO,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch("/api/notices/check-hardships", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deadline: deadlineISO }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        // Phase 4: the guardian's cited impact pass (deterministic + hybrid RAG).
        fetch("/api/notices/impact-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            content,
            deadline: deadlineISO,
            unitIds: selected,
            cohorts,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const candidateDates =
        conflictData && Array.isArray(conflictData.candidateDates)
          ? conflictData.candidateDates
          : [];
      const hasConflict = Boolean(conflictData?.hasConflict);
      const feasFlagged = Boolean(feasData?.flagged);
      const hardshipFlagged = Boolean(hardshipData?.hasHardships);
      const hasDependencyGap = dependencyWarnings.length > 0;
      const impactRes: ImpactCheckResult | null =
        impactData && impactData.report ? (impactData as ImpactCheckResult) : null;
      setImpact(impactRes);
      const guardianFlagged = Boolean(
        impactRes && impactRes.report.findings.length > 0
      );

      setPendingDates(candidateDates);
      setConflictSummary(hasConflict ? conflictData.summary || "" : "");
      setConflictItems(
        hasConflict && Array.isArray(conflictData.conflicts)
          ? conflictData.conflicts
          : []
      );
      setFeasibility(
        feasFlagged
          ? {
              severity: feasData.severity,
              message: feasData.message || "",
              suggestedGuidance: feasData.suggestedGuidance || "",
            }
          : null
      );
      setHardship(
        hardshipFlagged
          ? {
              summary: hardshipData.summary || "",
              otherCount: hardshipData.otherCount || 0,
              blocking: Array.isArray(hardshipData.blocking)
                ? hardshipData.blocking
                : [],
            }
          : null
      );

      if (hasConflict || feasFlagged || hardshipFlagged || hasDependencyGap || guardianFlagged) {
        setConflictOpen(true);
        setChecking(false);
        return; // wait for the author to confirm or cancel
      }

      setChecking(false);
      await publish(candidateDates);
    } catch {
      setChecking(false);
      await publish([]);
    }
  };

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_400px]">
      {/* ---- Form fields ---- */}
      <div className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="title">
            Title <span className="text-red-500">*</span>
          </Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Fee Form Submission Deadline"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="content">
            Content (markdown supported — type @ to tag a past notice)
          </Label>
          <MentionTextarea
            id="content"
            value={content}
            onChange={setContent}
            placeholder="Describe the notice. Type @ to tag a past notice. Use **bold**, *italic*, - lists."
            className="min-h-[200px]"
          />
        </div>

        <div className="space-y-2">
          <Label>Priority</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRIORITIES.map((p) => (
              <button
                type="button"
                key={p}
                data-on={priority === p}
                onClick={() => setPriority(p)}
                className={cn(
                  "flex items-center justify-center rounded-md border px-3 py-2 ring-2 ring-transparent transition",
                  PRIORITY_RING[p]
                )}
              >
                <PriorityBadge priority={p} />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="deadline">Deadline (optional)</Label>
          <Input
            id="deadline"
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>

        {/* ---- Target units, grouped by type ---- */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>
              Target Units <span className="text-red-500">*</span>
            </Label>
            <span className="text-xs text-muted-foreground">
              {selected.length} selected
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={unitQuery}
                onChange={(e) => setUnitQuery(e.target.value)}
                placeholder="Search units…"
                className="h-9 pl-9"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={selectAllVisible}
            >
              Select all{unitQuery ? " shown" : ""}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelected([])}
              disabled={selected.length === 0}
            >
              Clear
            </Button>
          </div>
          <div className="max-h-96 space-y-4 overflow-auto rounded-md border p-3">
            {grouped.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                No units match “{unitQuery}”.
              </p>
            ) : (
              grouped.map((g) => {
                const allOn = g.items.every((u) => selected.includes(u.id));
                return (
                  <div key={g.type}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {UNIT_TYPE_LABEL[g.type]}
                      </span>
                      <button
                        type="button"
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                        onClick={() =>
                          allOn ? clearGroup(g.items) : selectGroup(g.items)
                        }
                      >
                        {allOn ? "Clear group" : "Select group"}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {g.items.map((u) => {
                        const checked = selected.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            className={cn(
                              "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
                              checked
                                ? "border-primary bg-accent"
                                : "hover:bg-accent/50"
                            )}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 accent-primary"
                              checked={checked}
                              onChange={() => toggleUnit(u.id)}
                            />
                            <span>
                              <span className="block text-sm font-medium">
                                {u.name}
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {u.code}
                                {u.location ? ` · ${u.location}` : ""}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Dependency hint — deterministic read of the coordination graph */}
          {dependencyWarnings.length > 0 && (
            <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950">
              <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                <GitBranch className="h-4 w-4" />
                Coordination check: prerequisites not targeted
              </div>
              <ul className="space-y-1 text-amber-900 dark:text-amber-200">
                {dependencyWarnings.map((w, i) => (
                  <li key={i}>
                    <span className="font-medium">{w.dependentName}</span> depends
                    on <span className="font-medium">{w.prerequisiteName}</span>
                    {w.note ? (
                      <span className="text-amber-800/80 dark:text-amber-300/80">
                        {" "}
                        — {w.note}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-amber-400 bg-white dark:bg-transparent"
                onClick={addMissingPrerequisites}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add missing prerequisite unit
                {new Set(dependencyWarnings.map((w) => w.prerequisiteId)).size === 1
                  ? ""
                  : "s"}
              </Button>
            </div>
          )}
        </div>

        <label
          className={cn(
            "flex items-center gap-3 rounded-md border p-3",
            canPublishGlobal ? "cursor-pointer" : "cursor-not-allowed opacity-60"
          )}
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={isPublic}
            disabled={!canPublishGlobal}
            onChange={(e) => setIsPublic(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium">
              Make visible to students on the public board
            </span>
            <span className="block text-xs text-muted-foreground">
              {canPublishGlobal
                ? "Students can view this notice and the units' readiness without logging in."
                : "Institution-wide (public-board) notices need Leadership authority (notice.publish_global)."}
            </span>
          </span>
        </label>

        {/* ---- Structured student audience (cohorts) ---- */}
        <div className="space-y-2">
          <Label className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4" />
            Student audience (optional)
          </Label>
          <p className="text-xs text-muted-foreground">
            Target exact cohorts — branch, semester, section, batch. Leave empty
            to reach all students. “All” on a field means it doesn&apos;t filter.
          </p>
          {cohorts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {cohorts.map((c, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium"
                >
                  {cohortLabel(c)}
                  <button
                    type="button"
                    onClick={() =>
                      setCohorts((prev) => prev.filter((_, j) => j !== i))
                    }
                    className="text-muted-foreground transition-colors hover:text-foreground"
                    aria-label="Remove cohort"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-[1fr_130px_90px_110px_auto]">
            <Select value={cBranch} onValueChange={setCBranch}>
              <SelectTrigger>
                <SelectValue placeholder="Branch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All branches</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={cSemester} onValueChange={setCSemester}>
              <SelectTrigger>
                <SelectValue placeholder="Semester" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All sems</SelectItem>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => (
                  <SelectItem key={s} value={String(s)}>
                    Sem {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={cSection}
              onChange={(e) => setCSection(e.target.value)}
              placeholder="Sec"
              maxLength={10}
            />
            <Input
              value={cBatch}
              onChange={(e) => setCBatch(e.target.value)}
              placeholder="Batch yr"
              maxLength={4}
            />
            <Button type="button" variant="outline" size="sm" onClick={addCohort}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="audience-tags" className="flex items-center gap-2">
            <Tag className="h-4 w-4" />
            Audience tags (optional extra labels)
          </Label>
          <p className="text-xs text-muted-foreground">
            Free-text labels like <span className="font-medium">Hostellers</span>{" "}
            or <span className="font-medium">Scholarship</span> for anything the
            structured cohorts don&apos;t cover. Press Enter or comma to add.
          </p>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => removeTag(t)}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={`Remove ${t}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <Input
            id="audience-tags"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={onTagKeyDown}
            onBlur={() => tagInput.trim() && addTag(tagInput)}
            placeholder="Type a tag and press Enter…"
          />
        </div>

        <div className="space-y-2">
          <Label>Attachments (optional)</Label>
          <input
            type="file"
            multiple
            onChange={onSelectFiles}
            className="block w-full cursor-pointer rounded-md border text-sm text-muted-foreground file:mr-3 file:cursor-pointer file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:bg-primary/90"
          />
          {files.length > 0 && (
            <ul className="space-y-1">
              {files.map((f, i) => (
                <li
                  key={`${f.name}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{f.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      ({formatBytes(f.size)})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={`Remove ${f.name}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            Share PDFs, forms, images, etc. Up to 8 MB per file.
          </p>
        </div>

        <div className="space-y-2">
          <Label>When to publish</Label>
          <div className="flex flex-wrap gap-2">
            {(mayPublish ? (["now", "draft", "schedule"] as const) : (["draft"] as const)).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPublishMode(m)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-sm transition-colors",
                  publishMode === m
                    ? "border-primary bg-accent font-medium"
                    : "hover:bg-accent/50"
                )}
              >
                {m === "now"
                  ? "Publish now"
                  : m === "draft"
                    ? "Save as draft"
                    : "Schedule"}
              </button>
            ))}
          </div>
          {!mayPublish && (
            <p className="text-xs text-muted-foreground">
              You can prepare drafts; publishing needs Deputy/Head authority in a
              targeted unit (a Head publishes from the notice page).
            </p>
          )}
          {publishMode === "schedule" && (
            <Input
              type="datetime-local"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
              className="max-w-xs"
            />
          )}
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={submitting || checking}>
            {(submitting || checking) && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            {checking
              ? "Checking dates…"
              : publishMode === "draft"
                ? "Save draft"
                : publishMode === "schedule"
                  ? "Schedule notice"
                  : "Publish Notice"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setTemplateName(title.trim());
              setTemplateOpen(true);
            }}
            disabled={submitting || checking}
          >
            <Save className="mr-2 h-4 w-4" />
            Save as template
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
            disabled={submitting || checking}
          >
            Cancel
          </Button>
        </div>
      </div>

      {/* ---- Live preview ---- */}
      <div className="lg:sticky lg:top-20 lg:h-fit">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Live Preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <PriorityBadge priority={priority} />
              {isPublic && (
                <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300">
                  Public
                </span>
              )}
            </div>
            <h3 className="text-xl font-semibold leading-tight">
              {title || "Untitled notice"}
            </h3>
            {deadline && (
              <p className="text-sm text-muted-foreground">
                Deadline: {new Date(deadline).toLocaleString()}
              </p>
            )}
            <div className="rounded-md border bg-muted/30 p-3">
              {content ? (
                <Markdown content={content} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Content preview appears here as you type…
                </p>
              )}
            </div>
            <div className="text-sm">
              <span className="font-medium">Targets: </span>
              {selected.length
                ? units
                    .filter((u) => selected.includes(u.id))
                    .map((u) => u.name)
                    .join(", ")
                : "None selected"}
            </div>
            {cohorts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium">Student audience:</span>
                {cohorts.map((c, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium"
                  >
                    {cohortLabel(c)}
                  </span>
                ))}
              </div>
            )}
            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium">Audience:</span>
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
            {files.length > 0 && (
              <div className="text-sm">
                <span className="font-medium">Attachments: </span>
                {files.length} file{files.length === 1 ? "" : "s"}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pre-publish review: dependency gaps + date conflicts + feasibility */}
      <Dialog open={conflictOpen} onOpenChange={setConflictOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              Before you publish
            </DialogTitle>
            <DialogDescription>
              Please review the points below so units can coordinate and students
              aren&apos;t overloaded or left without enough time to comply.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {impact && impact.report.findings.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <ShieldAlert className="h-4 w-4" />
                  Guardian impact report
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-xs",
                      impact.report.verdict === "BLOCK_RECOMMENDED"
                        ? SEVERITY_STYLE.HIGH
                        : impact.report.verdict === "WARNING"
                          ? SEVERITY_STYLE.MEDIUM
                          : SEVERITY_STYLE.LOW
                    )}
                  >
                    {impact.report.verdict.replace("_", " ")}
                  </span>
                  {impact.report.degraded && (
                    <span className="text-xs font-normal text-muted-foreground">
                      (AI offline — deterministic checks only)
                    </span>
                  )}
                </div>
                <ul className="space-y-1.5">
                  {impact.report.findings.map((f, i) => (
                    <li
                      key={i}
                      className={cn("rounded-md border p-2.5 text-sm", SEVERITY_STYLE[f.severity])}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide">
                          {f.severity} · {f.type.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-0.5">{f.message}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {f.evidence.map((e, j) => (
                          <span
                            key={j}
                            title={e.snippet}
                            className="inline-flex items-center rounded-full border bg-background/60 px-2 py-0.5 text-[11px] font-medium"
                          >
                            {e.kind}: {e.ref.length > 24 ? `${e.ref.slice(0, 24)}…` : e.ref}
                          </span>
                        ))}
                      </div>
                      {f.suggestedFix && (
                        <p className="mt-1 text-xs italic">Fix: {f.suggestedFix}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {dependencyWarnings.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <GitBranch className="h-4 w-4" />
                  Unchecked coordination dependencies
                </div>
                <ul className="space-y-1 text-sm">
                  {dependencyWarnings.map((w, i) => (
                    <li key={i} className="rounded-md border p-2">
                      <span className="font-medium">{w.dependentName}</span>{" "}
                      depends on{" "}
                      <span className="font-medium">{w.prerequisiteName}</span>,
                      which isn&apos;t targeted.
                      {w.note && (
                        <span className="text-muted-foreground"> — {w.note}</span>
                      )}
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addMissingPrerequisites}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add them as targets
                </Button>
              </div>
            )}

            {(conflictSummary || conflictItems.length > 0) && (
              <div className="space-y-2">
                <div className="text-sm font-semibold">Date conflicts</div>
                {conflictSummary && (
                  <p className="whitespace-pre-wrap rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    {conflictSummary}
                  </p>
                )}
                {conflictItems.length > 0 && (
                  <ul className="space-y-1 text-sm">
                    {conflictItems.map((c, i) => (
                      <li key={i} className="rounded-md border p-2">
                        <span className="font-medium">{c.noticeTitle}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          — {c.description}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {feasibility && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Plane className="h-4 w-4" />
                  Feasibility for students
                </div>
                <p
                  className={cn(
                    "whitespace-pre-wrap rounded-md border p-3 text-sm",
                    feasibility.severity === "critical"
                      ? "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
                      : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
                  )}
                >
                  {feasibility.message}
                </p>
                {feasibility.suggestedGuidance && (
                  <div className="rounded-md border bg-muted/40 p-3 text-sm">
                    <div className="mb-1 text-xs font-medium text-muted-foreground">
                      Suggested guidance to add
                    </div>
                    <p className="italic">{feasibility.suggestedGuidance}</p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-2"
                      onClick={addSuggestedGuidance}
                    >
                      Add to notice content
                    </Button>
                  </div>
                )}
              </div>
            )}

            {hardship && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Megaphone className="h-4 w-4" />
                  Student hardship history
                </div>
                {hardship.summary && (
                  <p className="whitespace-pre-wrap rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    {hardship.summary}
                  </p>
                )}
                <ul className="space-y-1 text-sm">
                  {hardship.blocking.map((h) => {
                    const meta = verdictMeta(h.verdict);
                    return (
                      <li key={h.id} className="rounded-md border p-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">{h.reasonLabel}</span>
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold",
                              meta.className
                            )}
                          >
                            {meta.label}
                            {typeof h.confidence === "number"
                              ? ` · ${h.confidence}%`
                              : ""}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {h.canComplyBy
                            ? `Can comply by ${h.canComplyBy}`
                            : "No date given"}{" "}
                          · on “{h.noticeTitle}”
                        </div>
                        {h.note && (
                          <div className="mt-0.5 text-xs italic text-muted-foreground">
                            “{h.note}”
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {hardship.otherCount > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Plus {hardship.otherCount} other verified hardship
                    {hardship.otherCount === 1 ? "" : "s"} on record.
                  </p>
                )}
              </div>
            )}
          </div>

          {(() => {
            const hasHigh = Boolean(
              impact?.report.findings.some((f) => f.severity === "HIGH")
            );
            const blocked = Boolean(
              hasHigh && impact?.mode === "enforce" && !impact?.canOverride
            );
            return (
              <>
                {hasHigh && !blocked && (
                  <div className="space-y-1">
                    <Label htmlFor="override-reason" className="text-xs">
                      Override reason (goes on the permanent record)
                    </Label>
                    <Input
                      id="override-reason"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Why publish despite the HIGH finding(s)?"
                    />
                  </div>
                )}
                {blocked && (
                  <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                    Guardian enforce mode: HIGH findings can only be overridden
                    by Leadership or the unit Head
                    (notice.publish_despite_warning).
                  </p>
                )}
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setConflictOpen(false)}
                    disabled={submitting}
                  >
                    Go back &amp; edit
                  </Button>
                  {!blocked && (
                    <Button
                      variant="destructive"
                      onClick={() => publish(pendingDates)}
                      disabled={submitting}
                    >
                      {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {hasHigh ? "Override & publish" : "Publish anyway"}
                    </Button>
                  )}
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Save the current notice as a reusable template */}
      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Save className="h-5 w-5" />
              Save as template
            </DialogTitle>
            <DialogDescription>
              Store this notice&apos;s title, content, priority, target units and
              audience tags so you can spin up a new notice from it in one click
              — e.g. the semester fee notice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="template-name">Template name</Label>
            <Input
              id="template-name"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveTemplate();
                }
              }}
              placeholder="e.g. Semester Fee Submission"
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Saves {selected.length} unit{selected.length === 1 ? "" : "s"}
              {tags.length
                ? ` and ${tags.length} audience tag${tags.length === 1 ? "" : "s"}`
                : ""}
              . Attachments and cohorts aren&apos;t stored in templates.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTemplateOpen(false)}
              disabled={savingTemplate}
            >
              Cancel
            </Button>
            <Button onClick={saveTemplate} disabled={savingTemplate}>
              {savingTemplate && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Save template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
