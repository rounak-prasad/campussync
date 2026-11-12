"use client";

import * as React from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ReadinessBadge } from "@/components/ReadinessBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { useToast } from "@/components/ui/use-toast";
import { getPusherClient } from "@/lib/pusher-client";
import { channels, events } from "@/lib/realtime";
import { formatDateTime } from "@/lib/utils";
import type { UnitReadiness, ReadinessUpdatedPayload } from "@/types";

export function AcknowledgmentTracker({
  noticeId,
  deadline,
  initial,
  canEscalate = false,
}: {
  noticeId: string;
  deadline: string | null;
  initial: UnitReadiness[];
  /** Admin-only: show a per-unit “Escalate” action on unacknowledged units. */
  canEscalate?: boolean;
}) {
  const { toast } = useToast();
  const [rows, setRows] = React.useState<UnitReadiness[]>(initial);
  const [escalatingId, setEscalatingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const pusher = getPusherClient();
    if (!pusher) return;

    const ch = pusher.subscribe(channels.adminNotices);
    const handler = (data: ReadinessUpdatedPayload) => {
      if (data.noticeId !== noticeId) return;
      setRows((prev) =>
        prev.map((r) =>
          r.unitId === data.unitId
            ? {
                ...r,
                acknowledged: true,
                readinessStatus: data.readinessStatus,
                readinessNote: data.readinessNote,
                acknowledgedAt: r.acknowledgedAt ?? new Date().toISOString(),
              }
            : r
        )
      );
    };

    ch.bind(events.readinessUpdated, handler);
    return () => {
      ch.unbind(events.readinessUpdated, handler);
      pusher.unsubscribe(channels.adminNotices);
    };
  }, [noticeId]);

  const escalate = async (r: UnitReadiness) => {
    setEscalatingId(r.unitId);
    try {
      const res = await fetch(`/api/units/${r.unitId}/escalate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noticeId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to escalate");
      toast({
        title:
          data.escalated > 0
            ? `Escalated to ${data.escalatedTo}`
            : "Nothing to escalate",
        description:
          data.escalated > 0 ? `Path: ${data.via}` : data.message ?? undefined,
      });
    } catch (e) {
      toast({
        title: "Could not escalate",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setEscalatingId(null);
    }
  };

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No units are targeted by this notice.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => (
        <Card key={r.unitId}>
          <CardContent className="space-y-3 p-4">
            <div>
              <div className="font-semibold">{r.unitName}</div>
              {r.location && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  {r.location}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <ReadinessBadge status={r.readinessStatus} />
              <DeadlineCountdown deadline={deadline} className="text-xs" />
            </div>

            <div className="text-xs">
              {r.acknowledged ? (
                <span className="inline-flex items-start gap-1 text-green-600 dark:text-green-400">
                  <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" />
                  <span>
                    Acknowledged
                    {r.acknowledgedByName ? ` by ${r.acknowledgedByName}` : ""}
                    {r.acknowledgedAt
                      ? ` on ${formatDateTime(r.acknowledgedAt)}`
                      : ""}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Circle className="h-3.5 w-3.5" />
                  Not acknowledged
                </span>
              )}
            </div>

            <div className="text-xs">
              {r.seenAt ? (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Eye className="h-3.5 w-3.5" />
                  Seen on {formatDateTime(r.seenAt)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground/70">
                  <EyeOff className="h-3.5 w-3.5" />
                  Not seen yet
                </span>
              )}
            </div>

            {r.readinessNote && (
              <p className="border-l-2 border-muted pl-2 text-sm italic text-muted-foreground">
                {r.readinessNote}
              </p>
            )}

            {canEscalate && !r.acknowledged && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-full text-xs"
                onClick={() => escalate(r)}
                disabled={escalatingId === r.unitId}
              >
                {escalatingId === r.unitId ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
                )}
                Escalate to leadership
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
