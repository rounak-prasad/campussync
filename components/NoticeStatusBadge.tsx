import { cn } from "@/lib/utils";
import type { NoticeStatus } from "@/types";

const MAP: Record<NoticeStatus, { label: string; className: string }> = {
  DRAFT: {
    label: "Draft",
    className:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
  SCHEDULED: {
    label: "Scheduled",
    className:
      "bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:border-violet-900",
  },
  ACTIVE: {
    label: "Active",
    className:
      "bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900",
  },
  ARCHIVED: {
    label: "Archived",
    className:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  CANCELLED: {
    label: "Cancelled",
    className:
      "bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  },
};

export function NoticeStatusBadge({
  status,
  className,
}: {
  status: NoticeStatus;
  className?: string;
}) {
  const cfg = MAP[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        cfg.className,
        className
      )}
    >
      {cfg.label}
    </span>
  );
}
