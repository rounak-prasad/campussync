"use client";

import * as React from "react";
import { AlertTriangle, ArrowRight, Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import type { UnitRequestView } from "@/lib/unit-requests";

export interface UnitRequestUnitOption {
  id: string;
  code: string;
  name: string;
}

type Tab = "inbox" | "sent" | "all";

const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  DONE: "Done — awaiting confirmation",
  CLOSED: "Closed",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};
const ACTIVE = ["OPEN", "IN_PROGRESS", "DONE"];

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        (status === "OPEN" || status === "IN_PROGRESS") && "border-amber-500 text-amber-700 dark:text-amber-400",
        status === "DONE" && "border-sky-600 text-sky-700 dark:text-sky-400",
        status === "CLOSED" && "border-emerald-600 text-emerald-700 dark:text-emerald-400",
        (status === "DECLINED" || status === "CANCELLED") && "text-muted-foreground"
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

/** What this request is waiting on the current user for, if anything. */
function waitingOnMe(r: UnitRequestView): string | null {
  if (r.can.start) return "Pick up";
  if (r.status === "IN_PROGRESS" && r.can.complete) return "Complete";
  if (r.can.confirm) return "Confirm";
  return null;
}

export function UnitRequestsManager({
  units,
  raiseUnits,
  seesAll,
  initialOpenId,
}: {
  units: UnitRequestUnitOption[];
  /** Units this user may ask on behalf of. */
  raiseUnits: UnitRequestUnitOption[];
  /** Leadership / admin: also show requests between other units. */
  seesAll: boolean;
  initialOpenId?: string | null;
}) {
  const { toast } = useToast();
  const [requests, setRequests] = React.useState<UnitRequestView[] | null>(null);
  const [tab, setTab] = React.useState<Tab>("inbox");
  const [showFinished, setShowFinished] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(initialOpenId ?? null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");

  // raise dialog
  const [raiseOpen, setRaiseOpen] = React.useState(false);
  const [fromUnitId, setFromUnitId] = React.useState(raiseUnits[0]?.id ?? "");
  const [toUnitId, setToUnitId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [details, setDetails] = React.useState("");
  const [neededBy, setNeededBy] = React.useState("");
  const [urgent, setUrgent] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/unit-requests");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRequests(data.requests);
    } catch (e) {
      setRequests([]);
      toast({
        title: "Could not load requests",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }, [toast]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    setNote("");
  }, [openId]);

  const current = requests?.find((r) => r.id === openId) ?? null;

  const act = async (action: string, okTitle: string, needsNote = false) => {
    if (!current) return;
    if (needsNote && note.trim().length < 5) {
      toast({ title: "Add a short note first", description: "Write it in the box above the buttons.", variant: "destructive" });
      return;
    }
    setBusy(action);
    try {
      const res = await fetch(`/api/unit-requests/${current.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setRequests((prev) => (prev ?? []).map((r) => (r.id === data.request.id ? data.request : r)));
      setNote("");
      toast({ title: okTitle });
    } catch (e) {
      toast({
        title: "Could not save",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const raise = async () => {
    setBusy("raise");
    try {
      const res = await fetch("/api/unit-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromUnitId,
          toUnitId,
          title,
          details,
          priority: urgent ? "URGENT" : "NORMAL",
          // End of the chosen day, in the user's own time zone.
          neededBy: neededBy ? new Date(`${neededBy}T23:59:59`).toISOString() : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setRequests((prev) => [data.request, ...(prev ?? [])]);
      setRaiseOpen(false);
      setTitle("");
      setDetails("");
      setNeededBy("");
      setUrgent(false);
      setToUnitId("");
      setTab("sent");
      toast({ title: `${data.request.refNo} sent to ${data.request.toUnit.code}` });
    } catch (e) {
      toast({
        title: "Could not send the request",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const inTab = (r: UnitRequestView) =>
    tab === "all" ? true : tab === "inbox" ? r.side.to : r.side.from;
  const shown = (requests ?? []).filter((r) => inTab(r) && (showFinished || ACTIVE.includes(r.status)));
  const inboxWaiting = (requests ?? []).filter((r) => r.side.to && (r.can.start || (r.status === "IN_PROGRESS" && r.can.complete))).length;
  const sentWaiting = (requests ?? []).filter((r) => r.side.from && r.can.confirm).length;

  const tabs: { id: Tab; label: string }[] = [
    { id: "inbox", label: `Asked of my unit${inboxWaiting ? ` (${inboxWaiting})` : ""}` },
    { id: "sent", label: `Asked by my unit${sentWaiting ? ` (${sentWaiting})` : ""}` },
    ...(seesAll ? [{ id: "all" as Tab, label: "All units" }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <Button key={t.id} size="sm" variant={tab === t.id ? "default" : "outline"} onClick={() => setTab(t.id)}>
              {t.label}
            </Button>
          ))}
          <label className="ml-2 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={showFinished} onChange={(e) => setShowFinished(e.target.checked)} />
            Show finished
          </label>
        </div>
        {raiseUnits.length > 0 && (
          <Button onClick={() => setRaiseOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Ask another unit
          </Button>
        )}
      </div>

      {requests === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : shown.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {tab === "inbox"
              ? "No other unit is waiting on yours."
              : tab === "sent"
                ? "Your unit is not waiting on anyone."
                : "No requests between units yet."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {shown.map((r) => {
            const waiting = waitingOnMe(r);
            return (
              <Card key={r.id} className="cursor-pointer transition-colors hover:bg-accent/40" onClick={() => setOpenId(r.id)}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{r.refNo}</span>
                    <StatusBadge status={r.status} />
                    {r.priority === "URGENT" && <Badge variant="destructive">Urgent</Badge>}
                    {r.overdue && (
                      <Badge variant="destructive">
                        <AlertTriangle className="mr-1 h-3 w-3" /> Overdue
                      </Badge>
                    )}
                    {waiting && <Badge>{waiting}</Badge>}
                  </div>
                  <p className="font-medium">{r.title}</p>
                  <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    {r.fromUnit.code} <ArrowRight className="h-3 w-3" /> {r.toUnit.code} · raised {fmtDate(r.createdAt)}
                    {r.neededBy && ` · needed by ${fmtDate(r.neededBy)}`}
                    {r.handledBy && ` · with ${r.handledBy}`}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ------------------------------------------------ ask another unit */}
      <Dialog open={raiseOpen} onOpenChange={setRaiseOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ask another unit</DialogTitle>
            <DialogDescription>
              The request is tracked until your unit confirms it is done, so nothing depends on a phone call being remembered.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ur-from">From</Label>
                <select
                  id="ur-from"
                  className={selectClass}
                  value={fromUnitId}
                  onChange={(e) => {
                    setFromUnitId(e.target.value);
                    if (e.target.value === toUnitId) setToUnitId("");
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
                <Label htmlFor="ur-to">To</Label>
                <select id="ur-to" className={selectClass} value={toUnitId} onChange={(e) => setToUnitId(e.target.value)}>
                  <option value="">Choose a unit</option>
                  {units
                    .filter((u) => u.id !== fromUnitId)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ur-title">What you need</Label>
              <Input
                id="ur-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Final enrolment list for semester 3"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ur-details">Details</Label>
              <Textarea
                id="ur-details"
                rows={5}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="What exactly is needed, in what form, and why."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ur-needed">Needed by (optional)</Label>
                <Input id="ur-needed" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
              </div>
              <label className="flex cursor-pointer items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
                Urgent
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRaiseOpen(false)}>
              Cancel
            </Button>
            <Button onClick={raise} disabled={busy === "raise"}>
              {busy === "raise" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ one request */}
      <Dialog open={!!current} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {current && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{current.refNo}</span>
                  <StatusBadge status={current.status} />
                  {current.priority === "URGENT" && <Badge variant="destructive">Urgent</Badge>}
                  {current.overdue && <Badge variant="destructive">Overdue</Badge>}
                </div>
                <DialogTitle>{current.title}</DialogTitle>
                <DialogDescription>
                  {current.fromUnit.name} asked {current.toUnit.name} · raised by {current.raisedBy} on{" "}
                  {fmtDate(current.createdAt)}
                  {current.neededBy && ` · needed by ${fmtDate(current.neededBy)}`}
                </DialogDescription>
              </DialogHeader>

              <p className="whitespace-pre-wrap text-sm">{current.details}</p>

              {current.outcomeNote && (
                <div className="rounded-md border bg-muted/40 p-3 text-sm">
                  <p className="text-xs font-medium text-muted-foreground">
                    {current.status === "DECLINED" ? "Reason for declining" : "What was done"}
                  </p>
                  <p className="whitespace-pre-wrap">{current.outcomeNote}</p>
                </div>
              )}

              {current.messages.length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  {current.messages.map((m) => (
                    <div key={m.id} className={cn("text-sm", m.kind === "STATUS" && "text-muted-foreground")}>
                      <p className="text-xs text-muted-foreground">
                        {m.author}
                        {m.unitCode && ` (${m.unitCode})`} · {fmtDateTime(m.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                  ))}
                </div>
              )}

              {Object.values(current.can).some(Boolean) && (
                <div className="space-y-2 border-t pt-3">
                  <Textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Write a reply, what was done, or a reason"
                  />
                  <div className="flex flex-wrap gap-2">
                    {current.can.start && (
                      <Button size="sm" disabled={busy !== null} onClick={() => act("start", "Picked up")}>
                        Pick up
                      </Button>
                    )}
                    {current.can.complete && (
                      <Button size="sm" disabled={busy !== null} onClick={() => act("complete", "Marked done", true)}>
                        Mark done
                      </Button>
                    )}
                    {current.can.confirm && (
                      <Button size="sm" disabled={busy !== null} onClick={() => act("confirm", "Confirmed and closed")}>
                        Confirm and close
                      </Button>
                    )}
                    {current.can.reopen && (
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => act("reopen", "Reopened", true)}>
                        Not done — reopen
                      </Button>
                    )}
                    {current.can.message && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy !== null || !note.trim()}
                        onClick={() => act("message", "Reply sent")}
                      >
                        Send reply
                      </Button>
                    )}
                    {current.can.decline && (
                      <Button size="sm" variant="destructive" disabled={busy !== null} onClick={() => act("decline", "Declined", true)}>
                        Decline
                      </Button>
                    )}
                    {current.can.cancel && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        disabled={busy !== null}
                        onClick={() => act("cancel", "Request cancelled")}
                      >
                        Cancel request
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
