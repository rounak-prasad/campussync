"use client";

import * as React from "react";
import { CalendarClock, Loader2, MapPin, Pencil, Plus, Users } from "lucide-react";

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
import type { BookingView, ResourceView } from "@/lib/resources";

export interface ResourceUnitOption {
  id: string;
  code: string;
  name: string;
}

type Tab = "catalogue" | "mine" | "approve";

const KIND_LABEL: Record<string, string> = {
  ROOM: "Room",
  LAB: "Lab",
  HALL: "Hall",
  EQUIPMENT: "Equipment",
  VEHICLE: "Vehicle",
  OTHER: "Other",
};
const STATUS_LABEL: Record<string, string> = {
  PENDING: "Awaiting approval",
  APPROVED: "Approved",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const fmtRange = (a: string, b: string) => `${fmt(a)} → ${fmt(b)}`;

function BookingStatus({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        status === "PENDING" && "border-amber-500 text-amber-700 dark:text-amber-400",
        status === "APPROVED" && "border-emerald-600 text-emerald-700 dark:text-emerald-400",
        (status === "DECLINED" || status === "CANCELLED") && "text-muted-foreground"
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

const emptyResource = {
  id: "",
  name: "",
  kind: "ROOM",
  ownerUnitId: "",
  location: "",
  capacity: "",
  description: "",
  requiresApproval: true,
};

export function ResourceDesk({
  bookUnits,
  manageUnits,
  initialTab,
}: {
  /** Units this user may book on behalf of. */
  bookUnits: ResourceUnitOption[];
  /** Units whose resources this user may list and edit. */
  manageUnits: ResourceUnitOption[];
  initialTab?: string | null;
}) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<Tab>(
    initialTab === "mine" || initialTab === "approve" ? initialTab : "catalogue"
  );
  const [resources, setResources] = React.useState<ResourceView[] | null>(null);
  const [schedule, setSchedule] = React.useState<BookingView[]>([]);
  const [mine, setMine] = React.useState<BookingView[]>([]);
  const [toApprove, setToApprove] = React.useState<BookingView[]>([]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [kindFilter, setKindFilter] = React.useState("ALL");

  // request dialog
  const [target, setTarget] = React.useState<ResourceView | null>(null);
  const [reqUnit, setReqUnit] = React.useState(bookUnits[0]?.id ?? "");
  const [purpose, setPurpose] = React.useState("");
  const [start, setStart] = React.useState("");
  const [end, setEnd] = React.useState("");

  // add / edit resource dialog
  const [form, setForm] = React.useState<typeof emptyResource | null>(null);

  // approve / decline / cancel notes
  const [notes, setNotes] = React.useState<Record<string, string>>({});

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/resources");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResources(data.resources);
      setSchedule(data.schedule);
      setMine(data.myBookings);
      setToApprove(data.toApprove);
    } catch (e) {
      setResources([]);
      toast({
        title: "Could not load resources",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }, [toast]);

  React.useEffect(() => {
    load();
  }, [load]);

  /** Send a request; on success reload everything and show `ok`. */
  const send = async (
    key: string,
    url: string,
    method: "POST" | "PATCH",
    payload: unknown,
    ok: (data: { booking?: BookingView }) => string
  ): Promise<boolean> => {
    setBusy(key);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      await load();
      toast({ title: ok(data) });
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

  const openRequest = (r: ResourceView) => {
    setTarget(r);
    setPurpose("");
    setStart("");
    setEnd("");
  };

  const submitRequest = async () => {
    if (!target) return;
    const ok = await send(
      "request",
      `/api/resources/${target.id}`,
      "POST",
      {
        requestingUnitId: reqUnit,
        purpose,
        // datetime-local has no zone; the browser's local time is what was meant.
        startAt: start ? new Date(start).toISOString() : "",
        endAt: end ? new Date(end).toISOString() : "",
      },
      (d) =>
        d.booking?.status === "APPROVED"
          ? `${d.booking.refNo} confirmed`
          : `${d.booking?.refNo ?? "Request"} sent to ${target.ownerUnit.code} for approval`
    );
    if (ok) {
      setTarget(null);
      setTab("mine");
    }
  };

  const submitResource = async () => {
    if (!form) return;
    const ok = form.id
      ? await send("resource", `/api/resources/${form.id}`, "PATCH", form, () => "Resource updated")
      : await send("resource", "/api/resources", "POST", form, () => "Resource listed");
    if (ok) setForm(null);
  };

  const decide = (b: BookingView, action: "approve" | "decline" | "cancel") =>
    send(
      `${action}-${b.id}`,
      `/api/resource-bookings/${b.id}`,
      "POST",
      { action, note: notes[b.id] ?? "" },
      () =>
        action === "approve"
          ? `${b.refNo} approved`
          : action === "decline"
            ? `${b.refNo} declined`
            : `${b.refNo} cancelled`
    );

  const kinds = Array.from(new Set((resources ?? []).map((r) => r.kind)));
  const shownResources = (resources ?? []).filter((r) => kindFilter === "ALL" || r.kind === kindFilter);

  const tabs: { id: Tab; label: string }[] = [
    { id: "catalogue", label: "Catalogue" },
    { id: "mine", label: "My unit's bookings" },
    { id: "approve", label: `To approve${toApprove.length ? ` (${toApprove.length})` : ""}` },
  ];

  const bookingRow = (b: BookingView, showDecide: boolean) => (
    <Card key={b.id}>
      <CardContent className="space-y-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{b.refNo}</span>
          <BookingStatus status={b.status} />
          <span className="font-medium">{b.resourceName}</span>
          <Badge variant="outline">{b.ownerUnit.code}</Badge>
        </div>
        <p className="text-sm">
          {fmtRange(b.startAt, b.endAt)} · for {b.requestingUnit.code} · {b.requestedBy}
        </p>
        <p className="text-sm text-muted-foreground">{b.purpose}</p>
        {b.decisionNote && (
          <p className="text-sm text-muted-foreground">
            {b.decidedBy}: {b.decisionNote}
          </p>
        )}
        {((showDecide && b.canDecide) || b.canCancel) && (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <Input
              placeholder={showDecide && b.canDecide ? "Note (required to decline)" : "Reason (optional)"}
              value={notes[b.id] ?? ""}
              onChange={(e) => setNotes((p) => ({ ...p, [b.id]: e.target.value }))}
            />
            {showDecide && b.canDecide && (
              <>
                <Button size="sm" disabled={busy !== null} onClick={() => decide(b, "approve")}>
                  Approve
                </Button>
                <Button size="sm" variant="destructive" disabled={busy !== null} onClick={() => decide(b, "decline")}>
                  Decline
                </Button>
              </>
            )}
            {b.canCancel && !(showDecide && b.canDecide) && (
              <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => decide(b, "cancel")}>
                Cancel booking
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Button key={t.id} size="sm" variant={tab === t.id ? "default" : "outline"} onClick={() => setTab(t.id)}>
              {t.label}
            </Button>
          ))}
        </div>
        {manageUnits.length > 0 && (
          <Button onClick={() => setForm({ ...emptyResource, ownerUnitId: manageUnits[0].id })}>
            <Plus className="mr-2 h-4 w-4" />
            List a resource
          </Button>
        )}
      </div>

      {resources === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : tab === "catalogue" ? (
        <>
          {kinds.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {["ALL", ...kinds].map((k) => (
                <Button
                  key={k}
                  size="sm"
                  variant={kindFilter === k ? "secondary" : "ghost"}
                  onClick={() => setKindFilter(k)}
                >
                  {k === "ALL" ? "All kinds" : KIND_LABEL[k] ?? k}
                </Button>
              ))}
            </div>
          )}
          {shownResources.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No resources have been listed yet.
                {manageUnits.length > 0 && " Use “List a resource” to share one of your unit’s."}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {shownResources.map((r) => {
                const upcoming = schedule.filter((b) => b.resourceId === r.id).slice(0, 4);
                return (
                  <Card key={r.id} className={cn(!r.isActive && "opacity-60")}>
                    <CardContent className="space-y-2 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{r.name}</span>
                        <Badge variant="secondary">{KIND_LABEL[r.kind] ?? r.kind}</Badge>
                        <Badge variant="outline">{r.ownerUnit.code}</Badge>
                        {!r.isActive && <Badge variant="outline">Retired</Badge>}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {r.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {r.location}
                          </span>
                        )}
                        {r.capacity != null && (
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" /> {r.capacity}
                          </span>
                        )}
                        <span>{r.requiresApproval ? `Needs ${r.ownerUnit.code} approval` : "Confirmed at once if free"}</span>
                      </div>
                      {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
                      <div className="rounded-md bg-muted/50 p-2 text-xs">
                        {upcoming.length === 0 ? (
                          <span className="text-muted-foreground">No upcoming bookings.</span>
                        ) : (
                          <ul className="space-y-1">
                            {upcoming.map((b) => (
                              <li key={b.id} className="flex flex-wrap items-center gap-x-2">
                                <CalendarClock className="h-3 w-3" />
                                {fmtRange(b.startAt, b.endAt)} · {b.requestingUnit.code}
                                {b.status === "PENDING" && <span className="text-amber-600">(requested)</span>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {r.isActive && bookUnits.length > 0 && (
                          <Button size="sm" onClick={() => openRequest(r)}>
                            Request
                          </Button>
                        )}
                        {r.canManage && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setForm({
                                  id: r.id,
                                  name: r.name,
                                  kind: r.kind,
                                  ownerUnitId: r.ownerUnit.id,
                                  location: r.location ?? "",
                                  capacity: r.capacity == null ? "" : String(r.capacity),
                                  description: r.description ?? "",
                                  requiresApproval: r.requiresApproval,
                                })
                              }
                            >
                              <Pencil className="mr-1 h-3 w-3" /> Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy !== null}
                              onClick={() =>
                                send(
                                  `active-${r.id}`,
                                  `/api/resources/${r.id}`,
                                  "PATCH",
                                  { isActive: !r.isActive },
                                  () => (r.isActive ? "Resource retired" : "Resource restored")
                                )
                              }
                            >
                              {r.isActive ? "Retire" : "Restore"}
                            </Button>
                          </>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : tab === "mine" ? (
        mine.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Your unit has not requested anything yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">{mine.map((b) => bookingRow(b, false))}</div>
        )
      ) : toApprove.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No requests are waiting for your approval.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">{toApprove.map((b) => bookingRow(b, true))}</div>
      )}

      {/* ------------------------------------------------ request a slot */}
      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="max-w-lg">
          {target && (
            <>
              <DialogHeader>
                <DialogTitle>Request {target.name}</DialogTitle>
                <DialogDescription>
                  Owned by {target.ownerUnit.name}.{" "}
                  {target.requiresApproval
                    ? "They approve or decline each request."
                    : "A free slot is confirmed straight away."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="rb-unit">Booking for</Label>
                  <select id="rb-unit" className={selectClass} value={reqUnit} onChange={(e) => setReqUnit(e.target.value)}>
                    {bookUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="rb-start">From</Label>
                    <Input id="rb-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rb-end">Until</Label>
                    <Input id="rb-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rb-purpose">What it is for</Label>
                  <Textarea
                    id="rb-purpose"
                    rows={3}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Mid-term practical exam for ECE semester 3, 60 students"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setTarget(null)}>
                  Cancel
                </Button>
                <Button onClick={submitRequest} disabled={busy === "request"}>
                  {busy === "request" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Send request
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ list / edit a resource */}
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          {form && (
            <>
              <DialogHeader>
                <DialogTitle>{form.id ? "Edit resource" : "List a resource to share"}</DialogTitle>
                <DialogDescription>
                  Other units will see it in the catalogue and can ask to use it.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                {!form.id && (
                  <div className="space-y-2">
                    <Label htmlFor="rs-owner">Owned by</Label>
                    <select
                      id="rs-owner"
                      className={selectClass}
                      value={form.ownerUnitId}
                      onChange={(e) => setForm({ ...form, ownerUnitId: e.target.value })}
                    >
                      {manageUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="rs-name">Name</Label>
                  <Input
                    id="rs-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Computer Lab 2"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="rs-kind">Kind</Label>
                    <select
                      id="rs-kind"
                      className={selectClass}
                      value={form.kind}
                      onChange={(e) => setForm({ ...form, kind: e.target.value })}
                    >
                      {Object.entries(KIND_LABEL).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rs-capacity">Capacity (optional)</Label>
                    <Input
                      id="rs-capacity"
                      type="number"
                      min={1}
                      value={form.capacity}
                      onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rs-location">Location (optional)</Label>
                  <Input
                    id="rs-location"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. New Academic Block, 2nd floor"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rs-description">Notes for borrowers (optional)</Label>
                  <Textarea
                    id="rs-description"
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="What it has, any conditions of use"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.requiresApproval}
                    onChange={(e) => setForm({ ...form, requiresApproval: e.target.checked })}
                  />
                  Each request needs our approval
                </label>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setForm(null)}>
                  Cancel
                </Button>
                <Button onClick={submitResource} disabled={busy === "resource"}>
                  {busy === "resource" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {form.id ? "Save changes" : "List resource"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
