"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";

const META: Record<string, { label: string; className: string }> = {
  OPEN: {
    label: "Open",
    className:
      "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
  ACKNOWLEDGED: {
    label: "Acknowledged",
    className:
      "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  },
  RESOLVED: {
    label: "Resolved",
    className:
      "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  },
};

export function ComplianceStatusControl({
  reportId,
  initialStatus,
}: {
  reportId: string;
  initialStatus: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [status, setStatus] = React.useState(initialStatus || "OPEN");
  const [busy, setBusy] = React.useState(false);

  const set = async (next: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/compliance/${reportId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to update");
      }
      setStatus(next);
      toast({ title: `Marked ${META[next]?.label ?? next}` });
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not update",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const meta = META[status] ?? META.OPEN;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-xs font-semibold",
          meta.className
        )}
      >
        {meta.label}
      </span>
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      {status !== "ACKNOWLEDGED" && status !== "RESOLVED" && (
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-2 text-xs"
          onClick={() => set("ACKNOWLEDGED")}
          disabled={busy}
        >
          Acknowledge
        </Button>
      )}
      {status !== "RESOLVED" && (
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-2 text-xs"
          onClick={() => set("RESOLVED")}
          disabled={busy}
        >
          Resolve
        </Button>
      )}
      {status !== "OPEN" && (
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs"
          onClick={() => set("OPEN")}
          disabled={busy}
        >
          Reopen
        </Button>
      )}
    </div>
  );
}
