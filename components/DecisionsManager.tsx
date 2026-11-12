"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Gavel,
  Handshake,
  Loader2,
  MessageSquare,
  MinusCircle,
  Plus,
  Trash2,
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
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import type { DecisionView } from "@/lib/decisions";

export interface DecisionUnitOption {
  id: string;
  code: string;
  name: string;
}

type Filter = "MINE" | "OPEN" | "DECIDED" | "ALL";
interface ActionDraft {
  title: string;
  ownerUnitId: string;
  dueDate: string;
}

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "—";

const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  DECIDED: "Decided",
  REJECTED: "Not taken forward",
  WITHDRAWN: "Withdrawn",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        status === "OPEN" && "border-amber-500 text-amber-700 dark:text-amber-400",
        status === "DECIDED" && "border-emerald-600 text-emerald-700 dark:text-emerald-400",
        (status === "REJECTED" || status === "WITHDRAWN") && "text-muted-foreground"
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

function StanceIcon({ stance }: { stance: string }) {
  if (stance === "AGREE") return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  if (stance === "OBJECT") return <XCircle className="h-4 w-4 text-red-600" />;
  if (stance === "ABSTAIN") return <MinusCircle className="h-4 w-4 text-muted-foreground" />;
  return <CircleDashed className="h-4 w-4 text-amber-600" />;
}

const STANCE_LABEL: Record<string, string> = {
  PENDING: "Awaiting position",
  AGREE: "Agrees",
  OBJECT: "Objects",
  ABSTAIN: "Abstains",
};

/** What, if anything, this decision is waiting on the current user for. */
function waitingOnMe(d: DecisionView): string | null {
  if (d.units.some((u) => u.canRespond && u.stance === "PENDING")) return "Your unit's position";
  if (d.actions.some((a) => a.canReport && a.status === "OPEN")) return "An action for your unit";
  if (d.can.conclude) return "Ready for you to conclude";
  return null;
}

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export function DecisionsManager({
  units,
  raiseUnits,
  initialOpenId,
}: {
  /** Every active unit (to involve, or to assign an action to). */
  units: DecisionUnitOption[];
  /** Units this user may raise a matter on behalf of. */
  raiseUnits: DecisionUnitOption[];
  initialOpenId?: string | null;
}) {
  const { toast } = useToast();
  const [decisions, setDecisions] = React.useState<DecisionView[] | null>(null);
  const [filter, setFilter] = React.useState<Filter>("MINE");
  const [openId, setOpenId] = React.useState<string | null>(initialOpenId ?? null);
  const [busy, setBusy] = React.useState<string | null>(null);

  // --- raise dialog ---
  const [raiseOpen, setRaiseOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [originUnitId, setOriginUnitId] = React.useState(raiseUnits[0]?.id ?? "");
  const [involved, setInvolved] = React.useState<string[]>([]);

  // --- detail dialog inputs ---
  const [comment, setComment] = React.useState("");
  const [stanceNotes, setStanceNotes] = React.useState<Record<string, string>>({});
  const [resolution, setResolution] = React.useState("");
  const [drafts, setDrafts] = React.useState<ActionDraft[]>([]);
  const [doneNotes, setDoneNotes] = React.useState<Record<string, string>>({});
  const [newAction, setNewAction] = React.useState<ActionDraft>({ title: "", ownerUnitId: "", dueDate: "" });

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/decisions");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setDecisions(data.decisions);
    } catch (e) {
      setDecisions([]);
      toast({
        title: "Could not load decisions",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }, [toast]);

  React.useEffect(() => {
    load();
  }, [load]);

  const current = decisions?.find((d) => d.id === openId) ?? null;

  // Reset the per-decision inputs whenever a different decision is opened.
  React.useEffect(() => {
    setComment("");
    setStanceNotes({});
    setResolution("");
    setDrafts([]);
    setDoneNotes({});
    setNewAction({ title: "", ownerUnitId: "", dueDate: "" });
  }, [openId]);

  /** POST an action on the open decision and swap in the server's fresh copy. */
  const act = async (key: string, payload: Record<string, unknown>, okTitle: string): Promise<boolean> => {
    if (!current) return false;
    setBusy(key);
    try {
      const res = await fetch(`/api/decisions/${current.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setDecisions((prev) => (prev ?? []).map((d) => (d.id === data.decision.id ? data.decision : d)));
      toast({ title: okTitle });
      return true;
    } catch (e) {
      toast({
        title: "Could not save",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const raise = async () => {
    setBusy("raise");
    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, summary, originUnitId, involvedUnitIds: involved }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setDecisions((prev) => [data.decision, ...(prev ?? [])]);
      setRaiseOpen(false);
      setTitle("");
      setSummary("");
      setInvolved([]);
      setFilter("OPEN");
      toast({ title: `${data.decision.refNo} raised`, description: "The units you chose have been asked for their position." });
    } catch (e) {
      toast({
        title: "Could not raise the matter",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const shown = (decisions ?? []).filter((d) =>
    filter === "ALL"
      ? true
      : filter === "MINE"
        ? waitingOnMe(d) !== null
        : filter === "OPEN"
          ? d.status === "OPEN"
          : d.status === "DECIDED"
  );
  const mineCount = (decisions ?? []).filter((d) => waitingOnMe(d) !== null).length;

  const filters: { id: Filter; label: string }[] = [
    { id: "MINE", label: `Waiting on me${mineCount ? ` (${mineCount})` : ""}` },
    { id: "OPEN", label: "Open" },
    { id: "DECIDED", label: "Decided" },
    { id: "ALL", label: "All" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant={filter === f.id ? "default" : "outline"}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </Button>
          ))}
        </div>
        {raiseUnits.length > 0 && (
          <Button onClick={() => setRaiseOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Raise a matter
          </Button>
        )}
      </div>

      {decisions === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : shown.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {filter === "MINE"
              ? "Nothing is waiting on you."
              : "No decisions here yet."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {shown.map((d) => {
            const waiting = waitingOnMe(d);
            const answered = d.units.filter((u) => u.stance !== "PENDING").length;
            const openActions = d.actions.filter((a) => a.status === "OPEN").length;
            const overdue = d.actions.filter((a) => a.overdue).length;
            return (
              <Card
                key={d.id}
                className="cursor-pointer transition-colors hover:bg-accent/40"
                onClick={() => setOpenId(d.id)}
              >
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{d.refNo}</span>
                    <StatusBadge status={d.status} />
                    {waiting && <Badge>{waiting}</Badge>}
                    {overdue > 0 && (
                      <Badge variant="destructive">
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        {overdue} overdue
                      </Badge>
                    )}
                  </div>
                  <p className="font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Raised by {d.originUnit.code} · {fmtDate(d.createdAt)} ·{" "}
                    {d.status === "OPEN"
                      ? `${answered} of ${d.units.length} unit(s) have answered`
                      : d.status === "DECIDED"
                        ? d.actions.length
                          ? `${d.actions.length - openActions} of ${d.actions.length} action(s) done`
                          : "No action items"
                        : STATUS_LABEL[d.status]}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ------------------------------------------------ raise a matter */}
      <Dialog open={raiseOpen} onOpenChange={setRaiseOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Raise a matter for joint decision</DialogTitle>
            <DialogDescription>
              Each unit you choose records one position. If all answer and none
              objects, the Head of your unit can conclude it; otherwise it goes
              to Leadership.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dec-origin">Raised on behalf of</Label>
              <select
                id="dec-origin"
                className={selectClass}
                value={originUnitId}
                onChange={(e) => {
                  setOriginUnitId(e.target.value);
                  setInvolved((prev) => prev.filter((id) => id !== e.target.value));
                }}
              >
                {raiseUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dec-title">Title</Label>
              <Input
                id="dec-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Share the CSE labs with ECE for the mid-term practicals"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dec-summary">The matter and what you propose</Label>
              <Textarea
                id="dec-summary"
                rows={6}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Background, the options considered, what you propose, and what it needs from the other units."
              />
            </div>
            <div className="space-y-2">
              <Label>Units that must weigh in</Label>
              <div className="grid max-h-52 grid-cols-1 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
                {units
                  .filter((u) => u.id !== originUnitId)
                  .map((u) => (
                    <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-accent">
                      <input
                        type="checkbox"
                        checked={involved.includes(u.id)}
                        onChange={(e) =>
                          setInvolved((prev) =>
                            e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                          )
                        }
                      />
                      <span className="truncate">
                        {u.name} <span className="text-muted-foreground">({u.code})</span>
                      </span>
                    </label>
                  ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRaiseOpen(false)}>
              Cancel
            </Button>
            <Button onClick={raise} disabled={busy === "raise"}>
              {busy === "raise" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Raise matter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ one decision */}
      <Dialog open={!!current} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {current && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{current.refNo}</span>
                  <StatusBadge status={current.status} />
                </div>
                <DialogTitle>{current.title}</DialogTitle>
                <DialogDescription>
                  Raised by {current.raisedBy} for {current.originUnit.name} on {fmtDate(current.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <p className="whitespace-pre-wrap text-sm">{current.summary}</p>

              {/* positions */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Handshake className="h-4 w-4" /> Positions of the units
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {current.units.map((u) => (
                    <div key={u.unitId} className="rounded-md border p-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <StanceIcon stance={u.stance} />
                        <span className="font-medium">{u.name}</span>
                        <span className="text-muted-foreground">· {STANCE_LABEL[u.stance]}</span>
                        {u.respondedBy && (
                          <span className="text-xs text-muted-foreground">
                            ({u.respondedBy}, {fmtDate(u.respondedAt)})
                          </span>
                        )}
                      </div>
                      {u.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{u.note}</p>}
                      {u.canRespond && (
                        <div className="mt-3 space-y-2">
                          <Textarea
                            rows={2}
                            placeholder="Reason or conditions (required when objecting)"
                            value={stanceNotes[u.unitId] ?? ""}
                            onChange={(e) => setStanceNotes((p) => ({ ...p, [u.unitId]: e.target.value }))}
                          />
                          <div className="flex flex-wrap gap-2">
                            {(["AGREE", "OBJECT", "ABSTAIN"] as const).map((s) => (
                              <Button
                                key={s}
                                size="sm"
                                variant={s === "OBJECT" ? "destructive" : s === "AGREE" ? "default" : "outline"}
                                disabled={busy !== null}
                                onClick={() =>
                                  act(
                                    `respond-${u.unitId}`,
                                    { action: "respond", unitId: u.unitId, stance: s, note: stanceNotes[u.unitId] ?? "" },
                                    "Position recorded"
                                  )
                                }
                              >
                                {s === "AGREE" ? "Agree" : s === "OBJECT" ? "Object" : "Abstain"}
                              </Button>
                            ))}
                            {u.stance !== "PENDING" && (
                              <span className="self-center text-xs text-muted-foreground">
                                You can revise this while the matter is open.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* outcome + actions */}
              {current.status !== "OPEN" && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Gavel className="h-4 w-4" />
                      {current.status === "WITHDRAWN" ? "Withdrawn" : "Resolution"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {current.resolution && <p className="whitespace-pre-wrap text-sm">{current.resolution}</p>}
                    <p className="text-xs text-muted-foreground">
                      {current.decidedBy} · {fmtDate(current.decidedAt)}
                    </p>

                    {current.status === "DECIDED" && (
                      <div className="space-y-2 border-t pt-3">
                        <p className="text-sm font-medium">Action taken report</p>
                        {current.actions.length === 0 && (
                          <p className="text-sm text-muted-foreground">No action items were assigned.</p>
                        )}
                        {current.actions.map((a) => (
                          <div key={a.id} className="rounded-md border p-3 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              {a.status === "DONE" ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <CircleDashed className="h-4 w-4 text-amber-600" />
                              )}
                              <span className="font-medium">{a.title}</span>
                              <Badge variant="outline">{a.ownerUnit.code}</Badge>
                              <span className="text-xs text-muted-foreground">Due {fmtDate(a.dueDate)}</span>
                              {a.overdue && <Badge variant="destructive">Overdue</Badge>}
                            </div>
                            {a.status === "DONE" ? (
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <p className="whitespace-pre-wrap text-muted-foreground">
                                  {a.completionNote}{" "}
                                  <span className="text-xs">
                                    ({a.completedBy}, {fmtDate(a.completedAt)})
                                  </span>
                                </p>
                                {a.canReport && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy !== null}
                                    onClick={() => act(`reopen-${a.id}`, { action: "reopenAction", actionId: a.id }, "Action reopened")}
                                  >
                                    Reopen
                                  </Button>
                                )}
                              </div>
                            ) : (
                              a.canReport && (
                                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                                  <Input
                                    placeholder="What was done?"
                                    value={doneNotes[a.id] ?? ""}
                                    onChange={(e) => setDoneNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                                  />
                                  <Button
                                    size="sm"
                                    disabled={busy !== null}
                                    onClick={() =>
                                      act(
                                        `done-${a.id}`,
                                        { action: "completeAction", actionId: a.id, note: doneNotes[a.id] ?? "" },
                                        "Action reported done"
                                      )
                                    }
                                  >
                                    Mark done
                                  </Button>
                                </div>
                              )
                            )}
                          </div>
                        ))}

                        {current.can.addAction && (
                          <div className="grid gap-2 rounded-md border border-dashed p-3 sm:grid-cols-[1fr_180px_150px_auto]">
                            <Input
                              placeholder="Add an action item"
                              value={newAction.title}
                              onChange={(e) => setNewAction((p) => ({ ...p, title: e.target.value }))}
                            />
                            <select
                              className={selectClass}
                              aria-label="Unit responsible"
                              value={newAction.ownerUnitId}
                              onChange={(e) => setNewAction((p) => ({ ...p, ownerUnitId: e.target.value }))}
                            >
                              <option value="">Unit responsible</option>
                              {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.code} — {u.name}
                                </option>
                              ))}
                            </select>
                            <Input
                              type="date"
                              aria-label="Due date"
                              value={newAction.dueDate}
                              onChange={(e) => setNewAction((p) => ({ ...p, dueDate: e.target.value }))}
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy !== null}
                              onClick={async () => {
                                if (await act("add-action", { action: "addAction", ...newAction }, "Action item added")) {
                                  setNewAction({ title: "", ownerUnitId: "", dueDate: "" });
                                }
                              }}
                            >
                              Add
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* discussion */}
              {(current.comments.length > 0 || current.can.comment) && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <MessageSquare className="h-4 w-4" /> Discussion
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {current.comments.map((c) => (
                      <div key={c.id} className="text-sm">
                        <p className="text-xs text-muted-foreground">
                          {c.author} · {fmtDate(c.createdAt)}
                        </p>
                        <p className="whitespace-pre-wrap">{c.body}</p>
                      </div>
                    ))}
                    {current.can.comment && (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Textarea
                          rows={2}
                          placeholder="Add to the discussion"
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                        />
                        <Button
                          variant="outline"
                          disabled={busy !== null || !comment.trim()}
                          onClick={async () => {
                            if (await act("comment", { action: "comment", body: comment }, "Comment added")) setComment("");
                          }}
                        >
                          Post
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* conclude */}
              {current.can.conclude && (
                <Card className="border-primary/40">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Gavel className="h-4 w-4" /> Conclude this matter
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-2">
                      <Label htmlFor="dec-resolution">Resolution: what is decided, and why</Label>
                      <Textarea
                        id="dec-resolution"
                        rows={4}
                        value={resolution}
                        onChange={(e) => setResolution(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Action items (who does what, by when)</Label>
                      {drafts.map((a, i) => (
                        <div key={i} className="grid gap-2 sm:grid-cols-[1fr_180px_150px_auto]">
                          <Input
                            placeholder="Action"
                            value={a.title}
                            onChange={(e) => setDrafts((p) => p.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                          />
                          <select
                            className={selectClass}
                            aria-label="Unit responsible"
                            value={a.ownerUnitId}
                            onChange={(e) => setDrafts((p) => p.map((x, j) => (j === i ? { ...x, ownerUnitId: e.target.value } : x)))}
                          >
                            <option value="">Unit responsible</option>
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.code} — {u.name}
                              </option>
                            ))}
                          </select>
                          <Input
                            type="date"
                            aria-label="Due date"
                            value={a.dueDate}
                            onChange={(e) => setDrafts((p) => p.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)))}
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Remove action"
                            onClick={() => setDrafts((p) => p.filter((_, j) => j !== i))}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDrafts((p) => [...p, { title: "", ownerUnitId: "", dueDate: "" }])}
                      >
                        <Plus className="mr-1 h-4 w-4" /> Add action item
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={busy !== null}
                        onClick={() =>
                          act("conclude", { action: "conclude", outcome: "DECIDED", resolution, actions: drafts }, "Decision recorded")
                        }
                      >
                        {busy === "conclude" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Record decision
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() =>
                          act("reject", { action: "conclude", outcome: "REJECTED", resolution }, "Recorded as not taken forward")
                        }
                      >
                        Do not take forward
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {current.can.withdraw && (
                <div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                    disabled={busy !== null}
                    onClick={() => act("withdraw", { action: "withdraw" }, "Matter withdrawn")}
                  >
                    Withdraw this matter
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
