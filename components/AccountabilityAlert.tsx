"use client";

import * as React from "react";
import { AlertTriangle, ArrowUpRight, Loader2, Send } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";

interface UnresponsiveUnitItem {
  unitId: string;
  name: string;
  unacknowledgedCount: number;
}

export function AccountabilityAlert({
  unresponsive,
  threshold,
  showRemind = true,
  showEscalate = true,
}: {
  unresponsive: UnresponsiveUnitItem[];
  threshold: number;
  /** Part 3: reminders are an admin courtesy; escalation is escalation.handle (Leadership). */
  showRemind?: boolean;
  showEscalate?: boolean;
}) {
  const { toast } = useToast();
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  if (unresponsive.length === 0) return null;

  const remind = async (u: UnresponsiveUnitItem) => {
    setBusyKey(`remind-${u.unitId}`);
    try {
      const res = await fetch(`/api/units/${u.unitId}/remind`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send reminder");
      toast({
        title:
          data.reminded > 0
            ? `Reminder sent to ${u.name}`
            : `Nothing pending for ${u.name}`,
        description:
          data.reminded > 0
            ? `${data.reminded} unacknowledged notice(s) flagged.`
            : undefined,
      });
    } catch (e) {
      toast({
        title: "Could not send reminder",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusyKey(null);
    }
  };

  // Deterministic escalation: walks the unit's parent chain to LEADERSHIP.
  const escalate = async (u: UnresponsiveUnitItem) => {
    setBusyKey(`escalate-${u.unitId}`);
    try {
      const res = await fetch(`/api/units/${u.unitId}/escalate`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to escalate");
      toast({
        title:
          data.escalated > 0
            ? `Escalated to ${data.escalatedTo}`
            : `Nothing to escalate for ${u.name}`,
        description:
          data.escalated > 0
            ? `${data.escalated} notice(s) · path: ${data.via}`
            : data.message ?? undefined,
      });
    } catch (e) {
      toast({
        title: "Could not escalate",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Alert variant="destructive">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Unresponsive units</AlertTitle>
      <AlertDescription>
        {unresponsive.length} unit
        {unresponsive.length === 1 ? " has" : "s have"} ignored more than{" "}
        {threshold} active notices:
        <ul className="mt-2 space-y-1.5">
          {unresponsive.map((u) => (
            <li
              key={u.unitId}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                <span className="font-medium">{u.name}</span> —{" "}
                {u.unacknowledgedCount} unacknowledged
              </span>
              <span className="flex gap-2">
                {showRemind && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7"
                    onClick={() => remind(u)}
                    disabled={busyKey !== null}
                  >
                    {busyKey === `remind-${u.unitId}` ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1 h-3.5 w-3.5" />
                    )}
                    Send reminder
                  </Button>
                )}
                {showEscalate && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7"
                    onClick={() => escalate(u)}
                    disabled={busyKey !== null}
                  >
                    {busyKey === `escalate-${u.unitId}` ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
                    )}
                    Escalate
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
