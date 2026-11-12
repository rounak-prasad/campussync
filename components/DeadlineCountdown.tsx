"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * Live deadline countdown.
 * - No deadline → "No deadline"
 * - Past        → "OVERDUE" (red)
 * - >= 1 day    → "3 days remaining" (ticks every minute)
 * - Same day    → "HH:MM:SS remaining" (ticks every second)
 */
export function DeadlineCountdown({
  deadline,
  className,
  showIcon = false,
}: {
  deadline: string | Date | null | undefined;
  className?: string;
  showIcon?: boolean;
}) {
  const target = deadline ? new Date(deadline).getTime() : null;
  const [now, setNow] = React.useState<number>(() => Date.now());

  React.useEffect(() => {
    if (target === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const sameDay = target - Date.now() < DAY_MS;
    const id = setInterval(tick, sameDay ? 1000 : 60_000);
    return () => clearInterval(id);
  }, [target]);

  if (target === null) {
    return (
      <span className={cn("text-muted-foreground", className)}>No deadline</span>
    );
  }

  const diff = target - now;

  if (diff <= 0) {
    return (
      <span
        suppressHydrationWarning
        className={cn(
          "inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400",
          className
        )}
      >
        {showIcon && <Clock className="h-3.5 w-3.5" />}
        OVERDUE
      </span>
    );
  }

  let text: string;
  if (diff >= DAY_MS) {
    const days = Math.floor(diff / DAY_MS);
    text = `${days} day${days === 1 ? "" : "s"} remaining`;
  } else {
    const h = Math.floor(diff / 3_600_000);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    const s = Math.floor((diff % 60_000) / 1000);
    text = `${pad(h)}:${pad(m)}:${pad(s)} remaining`;
  }

  const urgent = diff < 2 * DAY_MS;

  return (
    <span
      suppressHydrationWarning
      className={cn(
        "inline-flex items-center gap-1",
        urgent
          ? "font-medium text-amber-600 dark:text-amber-400"
          : "text-muted-foreground",
        className
      )}
    >
      {showIcon && <Clock className="h-3.5 w-3.5" />}
      {text}
    </span>
  );
}
