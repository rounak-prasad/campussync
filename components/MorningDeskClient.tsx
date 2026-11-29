"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileSignature,
  Loader2,
  MessageSquare,
  Sparkles,
  Ticket,
  UserCog,
  Users,
  Zap,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import {
  WORK_KIND_LABEL,
  type EmployeeDailyGlance,
  type WorkItem,
  type WorkKind,
} from "@/lib/my-work-types";

const KIND_ORDER: WorkKind[] = [
  "OFFICIAL_FILE",
  "COUNTER_TOKEN",
  "FEE_UTR",
  "CLEARANCE_REVIEW",
  "GATE_PASS",
  "CERTIFICATE",
  "STUDENT_REQUEST",
  "UNIT_REQUEST",
  "NOTICE",
  "CLASSROOM_SUBMISSION",
  "DECISION",
  "DECISION_ACTION",
  "BOOKING",
  "PROPOSAL",
];

function dueLabel(item: WorkItem): string | null {
  if (!item.due) return null;
  const d = new Date(item.due);
  const days = Math.round((d.getTime() - Date.now()) / 86400000);
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  if (item.overdue) return `Was due ${date}`;
  if (days <= 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${date}`;
}

export function MorningDeskClient({
  employeeName,
  unitSummary,
  initialItems,
  glance,
}: {
  employeeName: string;
  unitSummary: string;
  initialItems: WorkItem[];
  glance: EmployeeDailyGlance;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = React.useState<WorkItem[]>(initialItems);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [filterKind, setFilterKind] = React.useState<string>("ALL");
  const [showDelegationPanel, setShowDelegationPanel] = React.useState(false);
  const [peers, setPeers] = React.useState<
    { id: string; name: string; unitCodes: string[] }[]
  >([]);
  const [delPeerId, setDelPeerId] = React.useState("");
  const [delFrom, setDelFrom] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [delTo, setDelTo] = React.useState(() =>
    new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
  );
  const [delReason, setDelReason] = React.useState(
    "AICTE / Academic Conference Duty Leave"
  );
  const [delBusy, setDelBusy] = React.useState(false);

  React.useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  React.useEffect(() => {
    if (!showDelegationPanel || peers.length > 0) return;
    fetch("/api/my-work/quick-action")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.peers?.length) {
          setPeers(d.peers);
          setDelPeerId(d.peers[0].id);
        }
      })
      .catch(() => {});
  }, [showDelegationPanel, peers.length]);

  const handleSetDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelBusy(true);
    try {
      const res = await fetch("/api/my-work/quick-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setOutOfOfficeDelegation",
          delegateUserId: delPeerId,
          fromDate: delFrom,
          toDate: delTo,
          reason: delReason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({
          title: "Out-of-Office Acting Charge Activated",
          description: data.message,
        });
        setShowDelegationPanel(false);
        router.refresh();
      }
    } finally {
      setDelBusy(false);
    }
  };

  const handleCancelDelegation = async (id: string) => {
    setDelBusy(true);
    try {
      const res = await fetch("/api/my-work/quick-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancelOutOfOfficeDelegation", id }),
      });
      if (res.ok) {
        toast({ title: "Resumed Normal Desk Charge" });
        router.refresh();
      }
    } finally {
      setDelBusy(false);
    }
  };

  const handleQuickAction = async (item: WorkItem) => {
    if (!item.quickAction) return;
    setBusyId(item.id);
    try {
      const res = await fetch("/api/my-work/quick-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: item.quickAction.action,
          ...item.quickAction.payload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          title: "Action blocked",
          description: data.error || "Could not complete quick action.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Done in 1 click!",
        description: data.message || "Completed successfully.",
      });
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const visibleItems =
    filterKind === "ALL"
      ? items
      : items.filter((i) => i.kind === filterKind);

  const pressing = visibleItems.filter((i) => i.overdue || i.urgent);
  const groups = KIND_ORDER.map((kind) => ({
    kind,
    rows: visibleItems.filter((i) => i.kind === kind && !i.overdue && !i.urgent),
  })).filter((g) => g.rows.length > 0);

  const overdueCount = items.filter((i) => i.overdue).length;
  const quickActionableCount = items.filter((i) => !!i.quickAction).length;

  const presentKinds = Array.from(new Set(items.map((i) => i.kind)));

  const renderRow = (item: WorkItem) => {
    const due = dueLabel(item);
    const isBusy = busyId === item.id;
    const toneClass =
      item.quickAction?.tone === "indigo"
        ? "bg-indigo-600 text-white hover:bg-indigo-700"
        : item.quickAction?.tone === "amber"
        ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
        : "bg-emerald-600 text-white hover:bg-emerald-700";

    return (
      <div
        key={item.id}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3.5 shadow-sm transition-colors hover:bg-accent/30"
      >
        <Link href={item.href} className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
              {item.ask}
            </span>
            {typeof item.priorityScore === "number" && (
              <Badge
                variant="outline"
                className={`h-5 font-mono text-[10px] ${
                  item.priorityScore >= 80
                    ? "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : item.priorityScore >= 62
                    ? "border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                WSJF {item.priorityScore}
              </Badge>
            )}
            {item.delegatedFor && (
              <Badge className="h-5 bg-purple-600 text-[10px] text-white">
                Acting Charge for {item.delegatedFor}
              </Badge>
            )}
            {item.overdue && (
              <Badge variant="destructive" className="h-5 text-[10px]">
                <AlertTriangle className="mr-1 h-3 w-3" /> Overdue
              </Badge>
            )}
            {item.urgent && !item.overdue && (
              <Badge className="h-5 bg-amber-500 text-[10px] text-slate-950 hover:bg-amber-500">
                High Priority
              </Badge>
            )}
            {due && !item.overdue && (
              <Badge variant="outline" className="h-5 text-[10px]">
                {due}
              </Badge>
            )}
          </div>
          <p className="truncate text-sm font-semibold text-foreground">
            {item.title}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.context}
            {item.priorityReason ? ` · ⚡ ${item.priorityReason}` : ""}
            {item.overdue && due ? ` · ${due}` : ""}
          </p>
        </Link>

        <div className="flex items-center gap-2">
          {item.quickAction && (
            <Button
              size="sm"
              disabled={isBusy}
              onClick={() => handleQuickAction(item)}
              className={`h-8 gap-1.5 text-xs font-semibold ${toneClass}`}
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5" />
              )}
              {item.quickAction.label}
            </Button>
          )}
          <Button asChild size="sm" variant="ghost" className="h-8 px-2.5 text-xs">
            <Link href={item.href}>
              Open <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Personalized Employee Morning Briefing Hero */}
      <div className="rounded-2xl border bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Employee Daily Morning Desk · Zero App-Juggling
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {employeeName}
            </h1>
            <p className="text-xs text-slate-300 sm:text-sm">
              {unitSummary} —{" "}
              {items.length === 0
                ? "Your desk is 100% clear right now!"
                : `${items.length} item${items.length === 1 ? "" : "s"} waiting (${quickActionableCount} solvable in 1 click right here${
                    overdueCount > 0 ? `, ${overdueCount} overdue` : ""
                  }).`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setShowDelegationPanel((v) => !v)}
              className="bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400"
            >
              <UserCog className="mr-1.5 h-4 w-4" />
              Out-of-Office / Acting Charge
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-indigo-500 font-semibold text-white hover:bg-indigo-400"
            >
              <Link href="/dashboard/files">
                <FileSignature className="mr-1.5 h-4 w-4" />
                Move Green-Sheet File
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              variant="secondary"
              className="font-semibold"
            >
              <Link href="/dashboard/chat">
                <MessageSquare className="mr-1.5 h-4 w-4" />
                Dept Workrooms &amp; Queue
              </Link>
            </Button>
          </div>
        </div>

        {/* Today's Personal Schedule & Desk Snapshot */}
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Pending on My Desk
            </div>
            <div className="mt-0.5 text-2xl font-bold text-white">
              {items.length}
            </div>
            <div className="text-[11px] text-emerald-300">
              {quickActionableCount} ready for 1-click sign-off
            </div>
          </div>

          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Green-Sheet Files
            </div>
            <div className="mt-0.5 text-2xl font-bold text-indigo-300">
              {glance.activeFilesInMyUnits}
            </div>
            <div className="text-[11px] text-slate-300">
              Awaiting e-signature at your unit
            </div>
          </div>

          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Counter Queue Tokens
            </div>
            <div className="mt-0.5 text-2xl font-bold text-amber-300">
              {glance.waitingTokensCount}
            </div>
            <div className="text-[11px] text-slate-300">
              Students booked for window visit
            </div>
          </div>

          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Today&apos;s Classes / Duties
            </div>
            <div className="mt-0.5 text-2xl font-bold text-sky-300">
              {glance.classesToday.length + glance.invigilations.length}
            </div>
            <div className="truncate text-[11px] text-slate-300">
              {glance.classesToday[0]
                ? `Next: ${glance.classesToday[0].subjectCode} (${glance.classesToday[0].roomNo})`
                : glance.invigilations[0]
                ? `Exam Duty: ${glance.invigilations[0].roomNo}`
                : "No scheduled lecture clashes"}
            </div>
          </div>
        </div>

        {(glance.classesToday.length > 0 || glance.invigilations.length > 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
              <CalendarClock className="h-3.5 w-3.5 text-amber-300" />
              Today&apos;s Schedule:
            </span>
            {glance.classesToday.map((c, idx) => (
              <span
                key={idx}
                className="rounded-md bg-white/10 px-2.5 py-1 text-[11px]"
              >
                <strong>{c.timeSlot}</strong> · {c.subjectCode} ({c.roomNo}) ·{" "}
                {c.cohort}
              </span>
            ))}
            {glance.invigilations.map((inv, idx) => (
              <span
                key={`inv-${idx}`}
                className="rounded-md bg-amber-500/20 px-2.5 py-1 text-[11px] text-amber-200"
              >
                <strong>Exam Duty ({inv.examDate})</strong> · Room {inv.roomNo} (
                {inv.role})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Active Out-of-Office / Acting-Charge Banner & Delegation Composer */}
      {glance.delegations && glance.delegations.length > 0 && (
        <div className="space-y-2">
          {glance.delegations.map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-300 bg-purple-50/70 px-4 py-2.5 text-xs dark:border-purple-900 dark:bg-purple-950/30"
            >
              <div>
                <Badge className="mr-2 bg-purple-600 text-white">
                  {d.direction === "OUTGOING"
                    ? "OUT-OF-OFFICE DELEGATED"
                    : "ACTING CHARGE ACTIVE"}
                </Badge>
                {d.direction === "OUTGOING" ? (
                  <span>
                    Your <strong>{d.unitCode}</strong> Green-Sheet &amp; approval desk is delegated to{" "}
                    <strong>{d.delegateName}</strong> ({d.fromDate} → {d.toDate} · {d.reason}).
                  </span>
                ) : (
                  <span>
                    You are holding <strong>Acting Charge</strong> for{" "}
                    <strong>{d.staffName}</strong> ({d.unitCode} · {d.fromDate} → {d.toDate}). Files signed carry official{" "}
                    <code>[PP / Acting Charge]</code> stamp.
                  </span>
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={delBusy}
                onClick={() => handleCancelDelegation(d.id)}
                className="h-7 text-xs"
              >
                End Delegation
              </Button>
            </div>
          ))}
        </div>
      )}

      {showDelegationPanel && (
        <Card className="border-amber-300 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20">
          <CardContent className="pt-4">
            <form
              onSubmit={handleSetDelegation}
              className="grid gap-3 sm:grid-cols-5 items-end text-xs"
            >
              <div className="sm:col-span-2">
                <Label className="text-xs font-bold">
                  Designate Acting-Charge Officer (Covers Files &amp; Leave)
                </Label>
                <select
                  value={delPeerId}
                  onChange={(e) => setDelPeerId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-xs font-semibold"
                >
                  {peers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unitCodes.join(", ") || "Staff"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs">From Date</Label>
                <Input
                  type="date"
                  value={delFrom}
                  onChange={(e) => setDelFrom(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">To Date</Label>
                <Input
                  type="date"
                  value={delTo}
                  onChange={(e) => setDelTo(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Button
                  type="submit"
                  disabled={delBusy}
                  className="h-9 w-full bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                >
                  Activate Acting Charge
                </Button>
              </div>
              <div className="sm:col-span-5">
                <Input
                  value={delReason}
                  onChange={(e) => setDelReason(e.target.value)}
                  placeholder="Leave / Official Duty Reason (also excludes you from Exam Invigilation & Class Rosters during these dates)"
                  className="h-8 text-xs"
                />
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Category Filter Pills */}
      {presentKinds.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterKind("ALL")}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              filterKind === "ALL"
                ? "bg-primary text-primary-foreground"
                : "border bg-background text-muted-foreground hover:bg-accent"
            }`}
          >
            All Tasks ({items.length})
          </button>
          {presentKinds.map((k) => {
            const count = items.filter((i) => i.kind === k).length;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKind(k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  filterKind === k
                    ? "bg-indigo-600 text-white"
                    : "border bg-background text-muted-foreground hover:bg-accent"
                }`}
              >
                {WORK_KIND_LABEL[k]} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Action Queue */}
      {visibleItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            <div>
              <div className="text-base font-bold">
                Inbox Zero — You&apos;re All Caught Up!
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Every file, notice, clearance review, ticket, and counter token
                assigned to your desk has been handled.
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/chat">
                  <Users className="mr-1.5 h-4 w-4" />
                  Open Department Workrooms
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/automation">
                  <Ticket className="mr-1.5 h-4 w-4" />
                  Check Daily Autopilot Logs
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {pressing.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                Priority &amp; Time-Sensitive ({pressing.length})
              </h2>
              <div className="space-y-2">{pressing.map(renderRow)}</div>
            </section>
          )}

          {groups.map((g) => (
            <section key={g.kind} className="space-y-2.5">
              <h2 className="text-sm font-bold text-foreground">
                {WORK_KIND_LABEL[g.kind]}{" "}
                <span className="font-normal text-muted-foreground">
                  ({g.rows.length})
                </span>
              </h2>
              <div className="space-y-2">{g.rows.map(renderRow)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
