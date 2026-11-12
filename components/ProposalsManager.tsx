"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Gavel,
  Loader2,
  MessageSquare,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { cn, formatDateTime } from "@/lib/utils";
import type { ImpactReport, StudentBrief } from "@/types";

export interface ProposalListItem {
  id: string;
  title: string;
  summary: string;
  status: string;
  bindsStudents: boolean;
  createdAt: string;
  decidedAt: string | null;
  proposerName: string;
  originUnit: { code: string; name: string } | null;
  signalsCount: number;
  commentsCount: number;
  involvementsCount: number;
}

export interface UnitItem {
  id: string;
  code: string;
  name: string;
  type: string;
}

interface ProposalDetail {
  id: string;
  title: string;
  summary: string;
  proposedContent: string;
  status: string;
  bindsStudents: boolean;
  institutionWide: boolean;
  proposer: string;
  originUnit: { id: string; code: string; name: string } | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionRationale: string | null;
  adoptedRule: { id: string; sourceRef: string; lifecycle: string } | null;
  involvements: {
    unit: { id: string; code: string; name: string };
    acknowledgedAt: string | null;
  }[];
  cohortScope: {
    branchUnitId: string | null;
    semester: number | null;
    section: string | null;
  }[];
  comments: { authorName: string; body: string; createdAt: string }[];
  signalTally: { SUPPORT: number; OBJECT: number; ABSTAIN: number };
  signals?: {
    userName: string;
    stance: string;
    rationale: string | null;
    createdAt: string;
  }[];
  mySignal: { stance: string; rationale: string | null } | null;
  permissions: { canDeliberate: boolean; canAdopt: boolean };
  impact: ImpactReport | null;
  brief: StudentBrief | null;
}

const NONE = "NONE";

export function ProposalsManager({
  proposals,
  units,
  myUnitIds,
}: {
  proposals: ProposalListItem[];
  units: UnitItem[];
  myUnitIds: string[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  // Create Proposal Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [proposedContent, setProposedContent] = React.useState("");
  const [originUnitId, setOriginUnitId] = React.useState<string>(
    myUnitIds[0] ?? NONE
  );
  const [bindsStudents, setBindsStudents] = React.useState(true);
  const [involvedUnitIds, setInvolvedUnitIds] = React.useState<string[]>(
    myUnitIds
  );
  const [cohortBranchId, setCohortBranchId] = React.useState<string>(NONE);
  const [cohortSemester, setCohortSemester] = React.useState<string>(NONE);
  const [cohortSection, setCohortSection] = React.useState("");

  // Detail & Deliberation Dialog
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<ProposalDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

  // Deliberation inputs
  const [stance, setStance] = React.useState<string>("");
  const [stanceRationale, setStanceRationale] = React.useState("");
  const [commentBody, setCommentBody] = React.useState("");

  // Decision inputs (Adopt / Reject / Withdraw)
  const [decisionRationale, setDecisionRationale] = React.useState("");
  const [sourceRef, setSourceRef] = React.useState("");
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [requiredLeadDays, setRequiredLeadDays] = React.useState("14");

  const branches = React.useMemo(
    () => units.filter((u) => u.type === "ACADEMIC"),
    [units]
  );

  const toggleInvolvedUnit = (id: string) => {
    setInvolvedUnitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openDetail = async (id: string) => {
    setActiveId(id);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/proposals/${id}`);
      if (!res.ok) throw new Error("Could not load proposal");
      const data: ProposalDetail = await res.json();
      setDetail(data);
      setStance(data.mySignal?.stance ?? "");
      setStanceRationale(data.mySignal?.rationale ?? "");
      setCommentBody("");
      setDecisionRationale("");
      setSourceRef("");
      setEffectiveFrom("");
    } catch {
      toast({ title: "Failed to load proposal details", variant: "destructive" });
    } finally {
      setDetailLoading(false);
    }
  };

  const createProposal = async () => {
    if (
      !title.trim() ||
      !summary.trim() ||
      proposedContent.trim().length < 10
    ) {
      toast({
        title: "Title, summary, and rule text (≥10 chars) are required",
        variant: "destructive",
      });
      return;
    }

    setBusy(true);
    try {
      const cohortScope =
        cohortBranchId !== NONE ||
        cohortSemester !== NONE ||
        cohortSection.trim()
          ? [
              {
                branchUnitId: cohortBranchId === NONE ? null : cohortBranchId,
                semester:
                  cohortSemester === NONE ? null : Number(cohortSemester),
                section: cohortSection.trim() || null,
              },
            ]
          : [];

      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          summary: summary.trim(),
          proposedContent: proposedContent.trim(),
          originUnitId: originUnitId === NONE ? null : originUnitId,
          bindsStudents,
          involvedUnitIds,
          cohortScope,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to create proposal");

      toast({ title: "Rule proposal raised for deliberation" });
      setCreateOpen(false);
      setTitle("");
      setSummary("");
      setProposedContent("");
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not raise proposal",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const submitDeliberation = async () => {
    if (!detail) return;
    if (!commentBody.trim() && !stance) {
      toast({
        title: "Add a comment or choose an advisory stance",
        variant: "destructive",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/proposals/${detail.id}/deliberate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          comment: commentBody.trim() || undefined,
          stance: stance || undefined,
          rationale: stanceRationale.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not submit deliberation");

      toast({ title: "Deliberation recorded" });
      await openDetail(detail.id);
      router.refresh();
    } catch (err) {
      toast({
        title: "Failed to submit",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const submitDecision = async (action: "adopt" | "reject" | "withdraw") => {
    if (!detail) return;
    if (action === "reject" && !decisionRationale.trim()) {
      toast({
        title: "A rationale is required when rejecting a proposal",
        variant: "destructive",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/proposals/${detail.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          rationale: decisionRationale.trim() || undefined,
          sourceRef: sourceRef.trim() || undefined,
          effectiveFrom: effectiveFrom || undefined,
          requiredLeadDays: requiredLeadDays ? Number(requiredLeadDays) : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Decision failed");

      toast({
        title:
          action === "adopt"
            ? "Proposal adopted — rule minted in DRAFT (ready for promulgation)"
            : `Proposal ${action}ed`,
      });
      setActiveId(null);
      setDetail(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not record decision",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Scale className="h-5 w-5" />
            Rule Deliberation Board ({proposals.length})
          </CardTitle>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Propose Rule
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {proposals.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No rule proposals yet. Propose a policy or rule change here so
              affected departments can weigh in, the Guardian &amp;
              Representative can assess student impact, and adoption is recorded
              with full provenance.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Proposal</TableHead>
                  <TableHead>Origin Unit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-center">Student-Binding</TableHead>
                  <TableHead className="text-center">Signals / Notes</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proposals.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-[340px]">
                      <div className="font-medium">{p.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {p.summary}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        By {p.proposerName} · {formatDateTime(p.createdAt)}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {p.originUnit ? (
                        <Badge variant="outline">{p.originUnit.code}</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Institution-wide
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-xs font-semibold",
                          p.status === "ADOPTED"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
                            : p.status === "REJECTED" ||
                                p.status === "WITHDRAWN"
                              ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                              : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
                        )}
                      >
                        {p.status.replace("_", " ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-center text-xs">
                      {p.bindsStudents ? "Yes (Promulgated)" : "Internal"}
                    </TableCell>
                    <TableCell className="text-center text-xs text-muted-foreground">
                      {p.signalsCount} stance(s) · {p.commentsCount} comment(s)
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openDetail(p.id)}
                      >
                        Deliberate / View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Propose Rule Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Raise a Rule Proposal</DialogTitle>
            <DialogDescription>
              Proposals go through cross-unit deliberation and a Guardian +
              Representative impact check before accountable adoption.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="p-title">Title</Label>
              <Input
                id="p-title"
                placeholder="e.g. Revised Hostel Late-Return & Gate-Pass Policy"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-summary">Short Summary (1–2 sentences)</Label>
              <Input
                id="p-summary"
                placeholder="Why this rule is needed and what it changes"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-content">Proposed Rule Text</Label>
              <Textarea
                id="p-content"
                placeholder="Full text of the proposed rule (include CHECK: directives if it's a hard rule)…"
                value={proposedContent}
                onChange={(e) => setProposedContent(e.target.value)}
                className="min-h-[120px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Origin Unit</Label>
                <Select value={originUnitId} onValueChange={setOriginUnitId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>
                      Institution-wide (no single unit)
                    </SelectItem>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={bindsStudents}
                    onChange={(e) => setBindsStudents(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Binds students (requires Phase 5 promulgation)
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Units Invited to Deliberate</Label>
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-2">
                {units.map((u) => (
                  <label
                    key={u.id}
                    className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={involvedUnitIds.includes(u.id)}
                      onChange={() => toggleInvolvedUnit(u.id)}
                    />
                    {u.code}
                  </label>
                ))}
              </div>
            </div>

            {bindsStudents && (
              <div className="grid grid-cols-3 gap-3 rounded-md border p-3">
                <div className="space-y-1">
                  <Label className="text-xs">Bound Branch</Label>
                  <Select
                    value={cohortBranchId}
                    onValueChange={setCohortBranchId}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>All branches</SelectItem>
                      {branches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Semester</Label>
                  <Select
                    value={cohortSemester}
                    onValueChange={setCohortSemester}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>All semesters</SelectItem>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => (
                        <SelectItem key={s} value={String(s)}>
                          Sem {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Section (optional)</Label>
                  <Input
                    placeholder="e.g. A"
                    value={cohortSection}
                    onChange={(e) => setCohortSection(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={createProposal} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Proposal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proposal Detail, Deliberation & Adoption Dialog */}
      <Dialog
        open={activeId !== null}
        onOpenChange={(o) => {
          if (!o) {
            setActiveId(null);
            setDetail(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {detailLoading || !detail ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading deliberation record &amp; running impact check…
            </div>
          ) : (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DialogTitle>{detail.title}</DialogTitle>
                  <Badge variant="outline">{detail.status}</Badge>
                </div>
                <DialogDescription>
                  Proposed by {detail.proposer}{" "}
                  {detail.originUnit
                    ? `(${detail.originUnit.name})`
                    : "(Institution-wide)"}{" "}
                  · {detail.summary}
                </DialogDescription>
              </DialogHeader>

              {/* Proposed Rule Text */}
              <div className="rounded-md border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                {detail.proposedContent}
              </div>

              {/* Involved Units & Sense of the Room */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm">
                <div>
                  <span className="font-medium">Involved units: </span>
                  {detail.involvements.map((i) => i.unit.code).join(", ") ||
                    "All"}
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Support: {detail.signalTally.SUPPORT ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Object: {detail.signalTally.OBJECT ?? 0}
                  </span>
                  <span className="text-muted-foreground">
                    Abstain: {detail.signalTally.ABSTAIN ?? 0}
                  </span>
                </div>
              </div>

              {/* Representative Student Brief & Guardian Findings (when AI enabled) */}
              {(detail.brief || detail.impact) && (
                <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900 dark:bg-blue-950/40">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Guardian &amp; Student Representative Brief (Advisory)
                  </div>
                  {detail.brief?.summary && (
                    <p className="text-sm text-blue-950 dark:text-blue-200">
                      {detail.brief.summary}
                    </p>
                  )}
                  {detail.impact && detail.impact.findings.length > 0 && (
                    <ul className="space-y-1 text-xs">
                      {detail.impact.findings.map((f, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>
                            <strong>[{f.severity}]</strong> {f.message}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Named Signal Breakdown (visible only to the decider) */}
              {detail.signals && detail.signals.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Per-Member Advisory Signals (Decider View)
                  </div>
                  <div className="space-y-1">
                    {detail.signals.map((s, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded border px-2.5 py-1.5 text-xs"
                      >
                        <span>
                          <strong>{s.userName}</strong> · {s.stance}
                          {s.rationale ? ` — “${s.rationale}”` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Discussion Thread */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <MessageSquare className="h-4 w-4" />
                  Deliberation Log ({detail.comments.length})
                </div>
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                  {detail.comments.map((c, idx) => (
                    <div key={idx} className="text-xs">
                      <span className="font-semibold">{c.authorName}</span>{" "}
                      <span className="text-muted-foreground">
                        ({formatDateTime(c.createdAt)}):
                      </span>{" "}
                      <span>{c.body}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Deliberate Form (if open and user can deliberate) */}
              {(detail.status === "PROPOSED" ||
                detail.status === "UNDER_DELIBERATION") &&
                detail.permissions.canDeliberate && (
                  <div className="space-y-3 rounded-md border p-3">
                    <div className="text-sm font-semibold">
                      Weigh In (Comment &amp; Advisory Stance)
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Your Advisory Stance</Label>
                        <Select value={stance} onValueChange={setStance}>
                          <SelectTrigger>
                            <SelectValue placeholder="Optional stance…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="SUPPORT">SUPPORT</SelectItem>
                            <SelectItem value="OBJECT">OBJECT</SelectItem>
                            <SelectItem value="ABSTAIN">ABSTAIN</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">
                          Stance Rationale (optional)
                        </Label>
                        <Input
                          value={stanceRationale}
                          onChange={(e) => setStanceRationale(e.target.value)}
                          placeholder="One-line reason for your stance"
                        />
                      </div>
                    </div>
                    <Textarea
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder="Add a deliberation comment or suggest wording adjustments…"
                      className="min-h-[70px] text-sm"
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        onClick={submitDeliberation}
                        disabled={busy}
                      >
                        {busy && (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        )}
                        Post Deliberation
                      </Button>
                    </div>
                  </div>
                )}

              {/* Accountable Decision Box (if open and user canAdopt) */}
              {(detail.status === "PROPOSED" ||
                detail.status === "UNDER_DELIBERATION") &&
                detail.permissions.canAdopt && (
                  <div className="space-y-3 rounded-md border border-primary/30 bg-primary/5 p-4">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <Gavel className="h-4 w-4" />
                      Accountable Decision (Adopt or Reject)
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">
                          Rule Reference (on adopt)
                        </Label>
                        <Input
                          placeholder="e.g. Rule 6.4"
                          value={sourceRef}
                          onChange={(e) => setSourceRef(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">
                          Effective From (optional)
                        </Label>
                        <Input
                          type="date"
                          value={effectiveFrom}
                          onChange={(e) => setEffectiveFrom(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">
                          Required Lead Days (vacatio legis)
                        </Label>
                        <Input
                          type="number"
                          value={requiredLeadDays}
                          onChange={(e) => setRequiredLeadDays(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Decision Rationale (required to reject; recorded on
                        adoption)
                      </Label>
                      <Input
                        placeholder="State why this proposal is being adopted or rejected…"
                        value={decisionRationale}
                        onChange={(e) => setDecisionRationale(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => submitDecision("reject")}
                        disabled={busy}
                      >
                        <XCircle className="mr-1 h-4 w-4" />
                        Reject Proposal
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => submitDecision("adopt")}
                        disabled={busy}
                      >
                        <CheckCircle2 className="mr-1 h-4 w-4" />
                        Adopt &amp; Mint Rule (DRAFT)
                      </Button>
                    </div>
                  </div>
                )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
