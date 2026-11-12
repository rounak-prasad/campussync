"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ReadinessBadge } from "@/components/ReadinessBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { useToast } from "@/components/ui/use-toast";
import { READINESS_OPTIONS } from "@/types";
import type { ReadinessStatus } from "@/types";

const LABELS: Record<ReadinessStatus, string> = {
  NOT_READY: "🔴 Not Ready",
  PREPARING: "🟡 Preparing",
  READY: "🟢 Ready",
};

export function AcknowledgmentPanel({
  noticeId,
  unitId,
  unitName,
  deadline,
  initialAcknowledged,
  initialStatus,
  initialNote,
}: {
  noticeId: string;
  /** The unit the user is acting for (resolved server-side from memberships). */
  unitId: string;
  unitName?: string;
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
  const [saving, setSaving] = React.useState(false);

  const acknowledge = async () => {
    setSaving(true);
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
      toast({
        title: "Notice acknowledged",
        description: "Now set your unit's readiness status.",
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not acknowledge",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    setSaving(true);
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
        throw new Error(err.error || "Failed to update status");
      }
      setAcknowledged(true);
      toast({
        title: "Readiness updated",
        description: `Status set to ${status.replace("_", " ").toLowerCase()}.`,
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not update status",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {unitName && (
        <p className="text-xs text-muted-foreground">
          Acting for <span className="font-medium">{unitName}</span>
        </p>
      )}
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Current readiness</span>
        <ReadinessBadge status={status} />
      </div>

      <div className="rounded-md border p-3">
        <div className="text-xs text-muted-foreground">Deadline</div>
        <DeadlineCountdown deadline={deadline} showIcon className="text-sm" />
      </div>

      {acknowledged ? (
        <p className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Your unit has acknowledged this notice.
        </p>
      ) : (
        <Button onClick={acknowledge} disabled={saving} className="w-full">
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Acknowledge
        </Button>
      )}

      <Separator />

      <div className="space-y-2">
        <Label>Set readiness status</Label>
        <Select
          value={status}
          onValueChange={(v) => setStatus(v as ReadinessStatus)}
        >
          <SelectTrigger>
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
      </div>

      <div className="space-y-2">
        <Label htmlFor="note">Add a readiness note (optional)</Label>
        <Textarea
          id="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Staff on duty from 9 AM on deadline day"
        />
      </div>

      <Button onClick={save} disabled={saving} className="w-full">
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {acknowledged ? "Update Status" : "Acknowledge & Set Status"}
      </Button>
    </div>
  );
}
