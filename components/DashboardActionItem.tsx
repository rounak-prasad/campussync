"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PriorityBadge } from "@/components/PriorityBadge";
import { ReadinessBadge } from "@/components/ReadinessBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { useToast } from "@/components/ui/use-toast";
import { READINESS_OPTIONS } from "@/types";
import type { Priority, ReadinessStatus } from "@/types";

const LABELS: Record<ReadinessStatus, string> = {
  NOT_READY: "🔴 Not Ready",
  PREPARING: "🟡 Preparing",
  READY: "🟢 Ready",
};

export function DashboardActionItem({
  noticeId,
  unitId,
  unitName,
  title,
  priority,
  deadline,
  initialAcknowledged,
  initialStatus,
  initialNote,
}: {
  noticeId: string;
  /** The unit this action row belongs to (a user can sit in several units). */
  unitId: string;
  unitName?: string;
  title: string;
  priority: Priority;
  deadline: string | null;
  initialAcknowledged: boolean;
  initialStatus: ReadinessStatus;
  initialNote: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [acknowledged, setAcknowledged] = React.useState(initialAcknowledged);
  const [status, setStatus] = React.useState<ReadinessStatus>(initialStatus);
  const [note, setNote] = React.useState(initialNote ?? "");
  const [busy, setBusy] = React.useState(false);

  const acknowledge = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/acknowledgments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noticeId, unitId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to acknowledge");
      }
      setAcknowledged(true);
      toast({ title: "Acknowledged", description: "Now set your readiness." });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not acknowledge",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const update = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/acknowledgments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noticeId,
          unitId,
          readinessStatus: status,
          readinessNote: note.trim() || null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update");
      }
      setAcknowledged(true);
      toast({ title: "Readiness updated" });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not update status",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-l-4 border-l-amber-500">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={`/notices/${noticeId}`}
              className="font-semibold hover:underline"
            >
              {title}
            </Link>
            {unitName && (
              <div className="text-xs text-muted-foreground">
                Acting for {unitName}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <PriorityBadge priority={priority} />
            <ReadinessBadge status={status} />
          </div>
        </div>

        <DeadlineCountdown deadline={deadline} showIcon className="text-sm" />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {!acknowledged && (
            <Button size="sm" onClick={acknowledge} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Acknowledge
            </Button>
          )}
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as ReadinessStatus)}
          >
            <SelectTrigger className="sm:w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {READINESS_OPTIONS.map((o) => (
                <SelectItem key={o} value={o}>
                  {LABELS[o]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a readiness note (optional)"
            className="sm:flex-1"
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={update}
            disabled={busy}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Update Status
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
