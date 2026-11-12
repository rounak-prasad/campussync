"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  GitBranch,
  Loader2,
  Lock,
  Play,
  Route,
  Send,
  UserCheck,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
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
import { useToast } from "@/components/ui/use-toast";
import type { RequestStatus } from "@/types";

export interface UnitMemberOption {
  userId: string;
  name: string;
}

export interface BlockUnitOption {
  unitId: string;
  name: string;
  code: string;
  /** From the standing dependency graph — surfaced first as hints (spec §3). */
  isPrerequisite: boolean;
  note: string | null;
}

const NONE = "NONE";

/** Which actions the viewer may perform (computed server-side via can(), Part 3). */
export interface StaffActionCaps {
  process: boolean;
  assign: boolean;
  resolve: boolean;
  reject: boolean;
  reroute: boolean;
  /** resolve granted but blocked: official record needing record.release. */
  resolveNeedsRelease: boolean;
}

/**
 * The unit queue actions (spec §7): pick up, assign, public/internal note,
 * mark blocked (dependency-graph hints first), resolve, reject (reason
 * required), reroute — each gated by its Part-3 capability.
 */
export function RequestStaffActions({
  requestId,
  status,
  members,
  blockUnits,
  allUnits,
  caps,
}: {
  requestId: string;
  status: RequestStatus;
  members: UnitMemberOption[];
  blockUnits: BlockUnitOption[];
  allUnits: { unitId: string; name: string; code: string }[];
  caps: StaffActionCaps;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);

  // Note composer
  const [note, setNote] = React.useState("");
  const [internal, setInternal] = React.useState(false);

  // Dialogs
  const [holdOpen, setHoldOpen] = React.useState(false);
  const [holdUnit, setHoldUnit] = React.useState<string>(NONE);
  const [holdNote, setHoldNote] = React.useState("");
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");
  const [resolveOpen, setResolveOpen] = React.useState(false);
  const [resolveNote, setResolveNote] = React.useState("");
  const [assignee, setAssignee] = React.useState<string>(NONE);
  const [rerouteOpen, setRerouteOpen] = React.useState(false);
  const [rerouteUnit, setRerouteUnit] = React.useState<string>(NONE);

  const terminal = status === "CLOSED" || status === "REJECTED";

  const patch = async (key: string, body: Record<string, unknown>, okMsg: string) => {
    setBusy(key);
    try {
      const res = await fetch(`/api/requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Action failed");
      toast({ title: okMsg });
      router.refresh();
      return true;
    } catch (e) {
      toast({
        title: "Action failed",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const postNote = async () => {
    if (note.trim().length < 1) return;
    setBusy("note");
    try {
      const res = await fetch(`/api/requests/${requestId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: note.trim(),
          visibility: internal ? "INTERNAL" : "PUBLIC",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to post");
      setNote("");
      setInternal(false);
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not post",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  if (terminal) {
    return (
      <p className="text-sm text-muted-foreground">
        This request is {status === "CLOSED" ? "closed" : "rejected"}.
      </p>
    );
  }

  const prerequisites = blockUnits.filter((b) => b.isPrerequisite);
  const others = blockUnits.filter((b) => !b.isPrerequisite);

  return (
    <div className="space-y-4">
      {/* Primary lifecycle actions */}
      <div className="flex flex-wrap gap-2">
        {caps.process && status === "SUBMITTED" && (
          <Button
            size="sm"
            onClick={() => patch("pickup", { action: "pickup" }, "Picked up — in progress")}
            disabled={busy !== null}
          >
            {busy === "pickup" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="mr-1 h-3.5 w-3.5" />
            )}
            Pick up
          </Button>
        )}
        {caps.process && (status === "IN_PROGRESS" || status === "SUBMITTED") && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setHoldOpen(true)}
            disabled={busy !== null}
          >
            <GitBranch className="mr-1 h-3.5 w-3.5" />
            Mark blocked / on hold
          </Button>
        )}
        {caps.process && status === "ON_HOLD" && (
          <Button
            size="sm"
            onClick={() => patch("unblock", { action: "unblock" }, "Back in progress")}
            disabled={busy !== null}
          >
            {busy === "unblock" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="mr-1 h-3.5 w-3.5" />
            )}
            Resume
          </Button>
        )}
        {caps.resolve && (status === "IN_PROGRESS" || status === "ON_HOLD") && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setResolveOpen(true)}
            disabled={busy !== null}
          >
            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
            Resolve
          </Button>
        )}
        {caps.reject && status !== "RESOLVED" && (
          <Button
            size="sm"
            variant="outline"
            className="text-red-600 hover:text-red-600"
            onClick={() => setRejectOpen(true)}
            disabled={busy !== null}
          >
            <Ban className="mr-1 h-3.5 w-3.5" />
            Reject
          </Button>
        )}
        {caps.reroute && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRerouteOpen(true)}
            disabled={busy !== null}
          >
            <Route className="mr-1 h-3.5 w-3.5" />
            Reroute
          </Button>
        )}
      </div>

      {caps.resolveNeedsRelease &&
        (status === "IN_PROGRESS" || status === "ON_HOLD") && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
            Official record — preparing is yours, but releasing it needs the
            unit Head&apos;s sign-off (record.release).
          </p>
        )}

      {/* Assign */}
      {caps.assign && members.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Label className="text-xs text-muted-foreground">Assign to</Label>
          <Select value={assignee} onValueChange={setAssignee}>
            <SelectTrigger className="h-8 w-[220px] text-sm">
              <SelectValue placeholder="Pick a member" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Pick a member…</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.userId} value={m.userId}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            className="h-8"
            disabled={assignee === NONE || busy !== null}
            onClick={() =>
              patch("assign", { action: "assign", assigneeId: assignee }, "Assigned")
            }
          >
            {busy === "assign" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserCheck className="mr-1 h-3.5 w-3.5" />
            )}
            Assign
          </Button>
        </div>
      )}

      {/* Note composer (public / internal) — request.process */}
      {caps.process && (
      <div className="space-y-2 rounded-md border p-3">
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add an update… public notes appear on the student's tracker."
          className="min-h-[70px]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-amber-600"
              checked={internal}
              onChange={(e) => setInternal(e.target.checked)}
            />
            <Lock className="h-3.5 w-3.5 text-muted-foreground" />
            Internal note (staff only)
          </label>
          <Button
            size="sm"
            onClick={postNote}
            disabled={busy !== null || note.trim().length === 0}
          >
            {busy === "note" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="mr-1 h-3.5 w-3.5" />
            )}
            Post
          </Button>
        </div>
      </div>
      )}

      {/* Hold dialog — dependency-graph prerequisites surfaced as hints */}
      <Dialog open={holdOpen} onOpenChange={setHoldOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GitBranch className="h-5 w-5" />
              Put on hold
            </DialogTitle>
            <DialogDescription>
              Waiting on the student pauses the SLA clock. Waiting on another
              unit does <span className="font-medium">not</span> — that delay is
              the institution&apos;s, and it stays visible.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Blocked on</Label>
              <Select value={holdUnit} onValueChange={setHoldUnit}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>
                    The student (clock pauses)
                  </SelectItem>
                  {prerequisites.map((b) => (
                    <SelectItem key={b.unitId} value={b.unitId}>
                      ⛓ {b.name} — standing prerequisite
                    </SelectItem>
                  ))}
                  {others.map((b) => (
                    <SelectItem key={b.unitId} value={b.unitId}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {holdUnit !== NONE &&
                prerequisites.find((p) => p.unitId === holdUnit)?.note && (
                  <p className="text-xs text-muted-foreground">
                    Graph note: {prerequisites.find((p) => p.unitId === holdUnit)?.note}
                  </p>
                )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="hold-note">Note (shown to the student)</Label>
              <Input
                id="hold-note"
                value={holdNote}
                onChange={(e) => setHoldNote(e.target.value)}
                placeholder='e.g. "Waiting on fee clearance from Accounts"'
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHoldOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                const ok = await patch(
                  "hold",
                  {
                    action: "hold",
                    blockedByUnitId: holdUnit === NONE ? undefined : holdUnit,
                    note: holdNote.trim() || undefined,
                  },
                  "Request put on hold"
                );
                if (ok) {
                  setHoldOpen(false);
                  setHoldUnit(NONE);
                  setHoldNote("");
                }
              }}
              disabled={busy !== null}
            >
              {busy === "hold" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Put on hold
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Resolve dialog */}
      <Dialog open={resolveOpen} onOpenChange={setResolveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark resolved</DialogTitle>
            <DialogDescription>
              The student is asked to confirm; it auto-closes after a few days
              without a response.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="resolve-note">Resolution note (optional)</Label>
            <Textarea
              id="resolve-note"
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              placeholder='e.g. "Certificate ready — collect from Block A, Room 101, 10am–4pm."'
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                const ok = await patch(
                  "resolve",
                  { action: "resolve", note: resolveNote.trim() || undefined },
                  "Marked resolved"
                );
                if (ok) {
                  setResolveOpen(false);
                  setResolveNote("");
                }
              }}
              disabled={busy !== null}
            >
              {busy === "resolve" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Resolve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject dialog — reason required (spec §3) */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject this request?</DialogTitle>
            <DialogDescription>
              Rejection is terminal and the reason is shown on the student&apos;s
              tracker.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">
              Reason <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Why this request can't be fulfilled…"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!rejectReason.trim()) {
                  toast({ title: "A reason is required", variant: "destructive" });
                  return;
                }
                const ok = await patch(
                  "reject",
                  { action: "reject", reason: rejectReason.trim() },
                  "Request rejected"
                );
                if (ok) {
                  setRejectOpen(false);
                  setRejectReason("");
                }
              }}
              disabled={busy !== null}
            >
              {busy === "reject" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Reject request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reroute dialog */}
      <Dialog open={rerouteOpen} onOpenChange={setRerouteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reroute to another unit</DialogTitle>
            <DialogDescription>
              Moves ownership of the ticket. The SLA clock keeps running — a
              misroute is the institution&apos;s delay, not the student&apos;s.
            </DialogDescription>
          </DialogHeader>
          <Select value={rerouteUnit} onValueChange={setRerouteUnit}>
            <SelectTrigger>
              <SelectValue placeholder="Pick the right unit" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Pick the right unit…</SelectItem>
              {allUnits.map((u) => (
                <SelectItem key={u.unitId} value={u.unitId}>
                  {u.code} — {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRerouteOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (rerouteUnit === NONE) return;
                const ok = await patch(
                  "reroute",
                  { action: "reroute", ownerUnitId: rerouteUnit },
                  "Rerouted"
                );
                if (ok) {
                  setRerouteOpen(false);
                  setRerouteUnit(NONE);
                  router.push("/dashboard/requests");
                }
              }}
              disabled={busy !== null || rerouteUnit === NONE}
            >
              {busy === "reroute" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Reroute
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
