import {
  AlertTriangle,
  ArrowUpRight,
  CircleDot,
  GitBranch,
  Lock,
  MessageSquare,
  Paperclip,
  Route,
  UserCheck,
} from "lucide-react";

import { cn, formatDateTime } from "@/lib/utils";
import type { EventVisibility, RequestEventType } from "@/types";

export interface TimelineEvent {
  id: string;
  type: RequestEventType;
  message: string;
  actorName: string | null;
  visibility: EventVisibility;
  createdAt: string;
}

const ICONS: Partial<Record<RequestEventType, typeof CircleDot>> = {
  COMMENT: MessageSquare,
  ATTACHMENT: Paperclip,
  ASSIGNED: UserCheck,
  REROUTED: Route,
  BLOCKED: GitBranch,
  UNBLOCKED: GitBranch,
  SLA_BREACH: AlertTriangle,
  ESCALATED: ArrowUpRight,
};

/**
 * The "shipment tracker" (spec §2.4): the append-only PUBLIC timeline a
 * student follows; staff additionally see INTERNAL notes (marked).
 */
export function RequestTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  }
  return (
    <ol className="space-y-0">
      {events.map((e, i) => {
        const Icon = ICONS[e.type] ?? CircleDot;
        const alarming = e.type === "SLA_BREACH" || e.type === "ESCALATED";
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < events.length - 1 && (
              <span className="absolute left-[11px] top-6 h-full w-px bg-border" />
            )}
            <span
              className={cn(
                "relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-background",
                alarming &&
                  "border-red-300 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-400"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p
                className={cn(
                  "whitespace-pre-wrap text-sm",
                  alarming && "font-medium text-red-700 dark:text-red-300"
                )}
              >
                {e.message}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {e.actorName ? `${e.actorName} · ` : ""}
                {formatDateTime(e.createdAt)}
                {e.visibility === "INTERNAL" && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                    <Lock className="h-3 w-3" />
                    Internal
                  </span>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
