"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpenCheck,
  CalendarRange,
  CheckCircle2,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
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
import { cn, formatDate } from "@/lib/utils";

export interface ChunkRow {
  id: string;
  source: string;
  title: string;
  content: string;
  sourceRef: string;
  isActive: boolean;
  isHardRule: boolean;
  hasEmbedding: boolean;
  lifecycle: string;
  bindsStudents: boolean;
  requiredLeadDays: number | null;
  effectiveFrom: string | null;
  announcementNoticeId: string | null;
  cohortBindings: {
    branchUnitId: string | null;
    semester: number | null;
    section: string | null;
  }[];
}

export interface CalendarRow {
  id: string;
  kind: string;
  title: string;
  branchCode: string | null;
  semester: number | null;
  startDate: string;
  endDate: string;
}

export interface PublishedNoticeOpt {
  id: string;
  title: string;
}

interface BranchOpt {
  id: string;
  code: string;
  name: string;
}

const SOURCES = ["RULEBOOK", "STATUTORY", "POLICY", "DECISION"];
const KINDS = ["EXAM", "HOLIDAY", "CLASS", "FEE_WINDOW", "EVENT"];
const NONE = "NONE";

type ChunkForm = {
  id: string;
  source: string;
  title: string;
  sourceRef: string;
  content: string;
  isHardRule: boolean;
  isActive: boolean;
  bulk: boolean;
};

const emptyChunk: ChunkForm = {
  id: "",
  source: "RULEBOOK",
  title: "",
  sourceRef: "",
  content: "",
  isHardRule: false,
  isActive: true,
  bulk: false,
};

/**
 * Phase 4 §7 & Phase 5 §4 — loading the guardian's memory (KnowledgeChunk +
 * AcademicCalendarEntry) AND managing the rule promulgation lifecycle
 * (`bindsStudents`, `requiredLeadDays`, `effectiveFrom`, `announcementNoticeId`,
 * and making rules `EFFECTIVE` with promulgation checks).
 */
export function KnowledgeManager({
  chunks,
  calendar,
  branches,
  notices = [],
  canPromulgate = false,
}: {
  chunks: ChunkRow[];
  calendar: CalendarRow[];
  branches: BranchOpt[];
  notices?: PublishedNoticeOpt[];
  canPromulgate?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [form, setForm] = React.useState<ChunkForm | null>(null);
  const isEdit = Boolean(form?.id);

  // Phase 5 Promulgation dialog state
  const [promChunk, setPromChunk] = React.useState<ChunkRow | null>(null);
  const [pBinds, setPBinds] = React.useState(false);
  const [pLeadDays, setPLeadDays] = React.useState("14");
  const [pEffectiveFrom, setPEffectiveFrom] = React.useState("");
  const [pNoticeId, setPNoticeId] = React.useState(NONE);
  const [pBranchId, setPBranchId] = React.useState(NONE);
  const [pSemester, setPSemester] = React.useState(NONE);
  const [pSection, setPSection] = React.useState("");
  const [pOverrideReason, setPOverrideReason] = React.useState("");
  const [pStatusMsg, setPStatusMsg] = React.useState<string[] | null>(null);

  // Calendar form
  const [calOpen, setCalOpen] = React.useState(false);
  const [cKind, setCKind] = React.useState("EXAM");
  const [cTitle, setCTitle] = React.useState("");
  const [cBranch, setCBranch] = React.useState(NONE);
  const [cSem, setCSem] = React.useState(NONE);
  const [cStart, setCStart] = React.useState("");
  const [cEnd, setCEnd] = React.useState("");

  const openPromulgation = (c: ChunkRow) => {
    setPromChunk(c);
    setPBinds(c.bindsStudents);
    setPLeadDays(String(c.requiredLeadDays ?? 14));
    setPEffectiveFrom(c.effectiveFrom ? c.effectiveFrom.slice(0, 10) : "");
    setPNoticeId(c.announcementNoticeId ?? NONE);
    const firstBinding = c.cohortBindings[0];
    setPBranchId(firstBinding?.branchUnitId ?? NONE);
    setPSemester(
      firstBinding?.semester ? String(firstBinding.semester) : NONE
    );
    setPSection(firstBinding?.section ?? "");
    setPOverrideReason("");
    setPStatusMsg(null);
  };

  const savePromulgation = async () => {
    if (!promChunk) return;
    setBusy(true);
    setPStatusMsg(null);
    try {
      const bindings =
        pBranchId !== NONE || pSemester !== NONE || pSection.trim()
          ? [
              {
                branchUnitId: pBranchId === NONE ? null : pBranchId,
                semester: pSemester === NONE ? null : Number(pSemester),
                section: pSection.trim() || null,
              },
            ]
          : [];

      const res = await fetch("/api/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: promChunk.id,
          bindsStudents: pBinds,
          requiredLeadDays: pLeadDays ? Number(pLeadDays) : null,
          effectiveFrom: pEffectiveFrom || null,
          bindings,
          ...(pNoticeId !== NONE ? { announce: { noticeId: pNoticeId } } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update promulgation");

      const findings: string[] =
        data.promulgation?.findings?.map(
          (f: { message: string }) => f.message
        ) ?? [];
      setPStatusMsg(
        findings.length > 0
          ? findings
          : ["Promulgation requirements satisfied — ready to make EFFECTIVE."]
      );
      toast({ title: "Rule lifecycle & bindings saved" });
      router.refresh();
    } catch (e) {
      toast({
        title: "Failed to save rule lifecycle",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const makeRuleEffective = async () => {
    if (!promChunk) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/rules/${promChunk.id}/make-effective`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          overrideReason: pOverrideReason.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (Array.isArray(data.reasons)) setPStatusMsg(data.reasons);
        throw new Error(data.error || "Cannot make rule effective yet");
      }
      toast({
        title: "Rule is now EFFECTIVE",
        description:
          "Bound student cohorts are notified and see this rule on their portal.",
      });
      setPromChunk(null);
      router.refresh();
    } catch (e) {
      toast({
        title: "Promulgation gate",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const saveChunk = async () => {
    if (!form) return;
    if (
      !form.title.trim() ||
      !form.sourceRef.trim() ||
      form.content.trim().length < 10
    ) {
      toast({
        title: "Title, source ref and content (≥10 chars) are required",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/knowledge", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed");
      toast({
        title: isEdit
          ? "Chunk updated"
          : `Stored ${data.created ?? 1} chunk(s)${
              form.bulk ? " (bulk split)" : ""
            }`,
      });
      setForm(null);
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not save",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const addCalendar = async () => {
    if (!cTitle.trim() || !cStart) {
      toast({
        title: "Title and start date are required",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: cKind,
          title: cTitle.trim(),
          branchUnitId: cBranch === NONE ? null : cBranch,
          semester: cSem === NONE ? null : Number(cSem),
          startDate: cStart,
          endDate: cEnd || cStart,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed");
      toast({ title: "Calendar entry added" });
      setCalOpen(false);
      setCTitle("");
      setCStart("");
      setCEnd("");
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not add entry",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const removeCalendar = async (id: string) => {
    setBusy(true);
    try {
      await fetch(`/api/calendar?id=${id}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Rulebook / precedent index */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <BookOpenCheck className="h-5 w-5" />
            Rulebook &amp; precedent index ({chunks.length})
          </CardTitle>
          <Button size="sm" onClick={() => setForm({ ...emptyChunk })}>
            <Plus className="mr-1 h-4 w-4" />
            Add knowledge
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {chunks.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              Nothing loaded yet — the guardian only knows what&apos;s stored
              here. Paste rulebook sections, statutory constraints and policies.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Title / ref</TableHead>
                  <TableHead>Lifecycle</TableHead>
                  <TableHead className="text-center">Hard rule</TableHead>
                  <TableHead className="text-center">Embedded</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chunks.map((c) => (
                  <TableRow
                    key={c.id}
                    className={cn(!c.isActive && "opacity-50")}
                  >
                    <TableCell>
                      <span className="rounded-full border px-2 py-0.5 text-xs font-semibold">
                        {c.source}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[300px]">
                      <div className="truncate font-medium">{c.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {c.sourceRef}
                        {c.bindsStudents ? " · Binds students" : ""}
                        {!c.isActive && " · retired"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          c.lifecycle === "EFFECTIVE" ? "default" : "outline"
                        }
                      >
                        {c.lifecycle}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      {c.isHardRule ? (
                        <ShieldAlert className="inline h-4 w-4 text-red-600" />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center text-xs text-muted-foreground">
                      {c.hasEmbedding ? "✓" : "filter-only"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canPromulgate && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openPromulgation(c)}
                          >
                            <Megaphone className="mr-1 h-3.5 w-3.5" />
                            Promulgate
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setForm({
                              id: c.id,
                              source: c.source,
                              title: c.title,
                              sourceRef: c.sourceRef,
                              content: c.content,
                              isHardRule: c.isHardRule,
                              isActive: c.isActive,
                              bulk: false,
                            })
                          }
                        >
                          <Pencil className="mr-1 h-4 w-4" />
                          Edit
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Academic calendar */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarRange className="h-5 w-5" />
            Academic calendar ({calendar.length})
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setCalOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Add entry
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {calendar.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No entries — exam windows, fee windows and holidays power the
              guardian&apos;s date checks.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kind</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Window</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {calendar.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <span className="rounded-full border px-2 py-0.5 text-xs font-semibold">
                        {e.kind}
                      </span>
                    </TableCell>
                    <TableCell className="font-medium">{e.title}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {e.branchCode ?? "All"}
                      {e.semester ? ` · Sem ${e.semester}` : ""}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(e.startDate)} → {formatDate(e.endDate)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:text-red-600"
                        onClick={() => removeCalendar(e.id)}
                        disabled={busy}
                        aria-label="Delete entry"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Chunk dialog */}
      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Edit knowledge" : "Add knowledge"}
            </DialogTitle>
            <DialogDescription>
              Chunks are embedded for retrieval. Hard rules additionally get a
              deterministic backstop — add machine checks on their own line,
              e.g.{" "}
              <code className="text-xs">CHECK: min_lead_days=15 match=fee</code>{" "}
              or{" "}
              <code className="text-xs">
                CHECK: no_deadline_in_calendar kind=EXAM
              </code>
              .
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Source</Label>
                  <Select
                    value={form.source}
                    onValueChange={(v) => setForm({ ...form, source: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOURCES.map((sv) => (
                        <SelectItem key={sv} value={sv}>
                          {sv}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="k-ref">Source ref</Label>
                  <Input
                    id="k-ref"
                    value={form.sourceRef}
                    placeholder="Rule 4.2 / Circular 2026-08"
                    onChange={(e) =>
                      setForm({ ...form, sourceRef: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="k-title">Title</Label>
                <Input
                  id="k-title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="k-content">Content</Label>
                <Textarea
                  id="k-content"
                  value={form.content}
                  onChange={(e) =>
                    setForm({ ...form, content: e.target.value })
                  }
                  className="min-h-[140px]"
                />
              </div>
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-red-600"
                    checked={form.isHardRule}
                    onChange={(e) =>
                      setForm({ ...form, isHardRule: e.target.checked })
                    }
                  />
                  Hard rule (must-not-miss — deterministic backstop, never
                  similarity-only)
                </label>
                {!isEdit && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={form.bulk}
                      onChange={(e) =>
                        setForm({ ...form, bulk: e.target.checked })
                      }
                    />
                    Bulk document — split into ~800-token chunks automatically
                  </label>
                )}
                {isEdit && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={form.isActive}
                      onChange={(e) =>
                        setForm({ ...form, isActive: e.target.checked })
                      }
                    />
                    Active (untick to retire from retrieval)
                  </label>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setForm(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={saveChunk} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Save changes" : "Store & embed"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Phase 5 Rule Promulgation & Lifecycle Dialog */}
      <Dialog
        open={promChunk !== null}
        onOpenChange={(o) => !o && setPromChunk(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Rule Promulgation &amp; Student Binding — {promChunk?.sourceRef}
            </DialogTitle>
            <DialogDescription>
              A rule that binds students must be announced via a published
              notice with adequate lead time before taking effect.
            </DialogDescription>
          </DialogHeader>
          {promChunk && (
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={pBinds}
                  onChange={(e) => setPBinds(e.target.checked)}
                  className="h-4 w-4"
                />
                This rule imposes an obligation on students (bindsStudents)
              </label>

              {pBinds && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Required Lead Days (vacatio legis)
                      </Label>
                      <Input
                        type="number"
                        value={pLeadDays}
                        onChange={(e) => setPLeadDays(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Effective Date</Label>
                      <Input
                        type="date"
                        value={pEffectiveFrom}
                        onChange={(e) => setPEffectiveFrom(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">
                      Promulgation Announcement Notice (must be published)
                    </Label>
                    <Select value={pNoticeId} onValueChange={setPNoticeId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>
                          — No announcement notice linked yet —
                        </SelectItem>
                        {notices.map((n) => (
                          <SelectItem key={n.id} value={n.id}>
                            {n.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-md border p-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Bound Branch</Label>
                      <Select value={pBranchId} onValueChange={setPBranchId}>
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
                      <Select value={pSemester} onValueChange={setPSemester}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>All</SelectItem>
                          {Array.from({ length: 10 }, (_, i) => i + 1).map(
                            (sm) => (
                              <SelectItem key={sm} value={String(sm)}>
                                Sem {sm}
                              </SelectItem>
                            )
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Section</Label>
                      <Input
                        placeholder="All"
                        value={pSection}
                        onChange={(e) => setPSection(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              )}

              {pStatusMsg && (
                <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-1">
                  {pStatusMsg.map((m, i) => (
                    <div key={i}>• {m}</div>
                  ))}
                </div>
              )}

              {promChunk.lifecycle !== "EFFECTIVE" && (
                <div className="space-y-2 border-t pt-3">
                  <Label className="text-xs">
                    Override Reason (only if forcing EFFECTIVE before
                    promulgation completes)
                  </Label>
                  <Input
                    placeholder="Optional override justification for audit log…"
                    value={pOverrideReason}
                    onChange={(e) => setPOverrideReason(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}
          <DialogFooter className="flex flex-wrap justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => setPromChunk(null)}
              disabled={busy}
            >
              Close
            </Button>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={savePromulgation}
                disabled={busy}
              >
                {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                Save &amp; Check Promulgation
              </Button>
              {promChunk?.lifecycle !== "EFFECTIVE" && (
                <Button onClick={makeRuleEffective} disabled={busy}>
                  <CheckCircle2 className="mr-1 h-4 w-4" />
                  Make EFFECTIVE
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Calendar dialog */}
      <Dialog open={calOpen} onOpenChange={setCalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add calendar entry</DialogTitle>
            <DialogDescription>
              Exam windows, fee windows and holidays — the structured store
              behind the guardian&apos;s date and load checks.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Kind</Label>
                <Select value={cKind} onValueChange={setCKind}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cal-title">Title</Label>
                <Input
                  id="cal-title"
                  value={cTitle}
                  placeholder="End-semester exams"
                  onChange={(e) => setCTitle(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Branch</Label>
                <Select value={cBranch} onValueChange={setCBranch}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>All branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Semester</Label>
                <Select value={cSem} onValueChange={setCSem}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>All</SelectItem>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((sm) => (
                      <SelectItem key={sm} value={String(sm)}>
                        Sem {sm}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="cal-start">Start</Label>
                <Input
                  id="cal-start"
                  type="date"
                  value={cStart}
                  onChange={(e) => setCStart(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cal-end">End</Label>
                <Input
                  id="cal-end"
                  type="date"
                  value={cEnd}
                  onChange={(e) => setCEnd(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCalOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={addCalendar} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
