import { cn } from "@/lib/utils";
import type { ReadinessStatus } from "@/types";

const MAP: Record<
  ReadinessStatus,
  { label: string; dot: string; className: string }
> = {
  NOT_READY: {
    label: "Not Ready",
    dot: "🔴",
    className:
      "bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  },
  PREPARING: {
    label: "Preparing",
    dot: "🟡",
    className:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  },
  READY: {
    label: "Ready",
    dot: "🟢",
    className:
      "bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900",
  },
};

export function ReadinessBadge({
  status,
  className,
  showDot = true,
}: {
  status: ReadinessStatus;
  className?: string;
  showDot?: boolean;
}) {
  const cfg = MAP[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        cfg.className,
        className
      )}
    >
      {showDot && <span aria-hidden>{cfg.dot}</span>}
      {cfg.label}
    </span>
  );
}
