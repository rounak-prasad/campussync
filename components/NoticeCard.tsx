import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { PriorityBadge } from "@/components/PriorityBadge";
import { ReadinessBadge } from "@/components/ReadinessBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { cn } from "@/lib/utils";
import type { Priority, ReadinessStatus } from "@/types";

export interface NoticeCardProps {
  id: string;
  title: string;
  priority: Priority;
  deadline: string | null;
  snippet?: string;
  href: string;
  myReadiness?: ReadinessStatus | null;
  accent?: boolean;
  children?: React.ReactNode;
}

export function NoticeCard({
  title,
  priority,
  deadline,
  snippet,
  href,
  myReadiness,
  accent = false,
  children,
}: NoticeCardProps) {
  return (
    <Card
      className={cn(
        "transition-colors",
        accent && "border-l-4 border-l-amber-500"
      )}
    >
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Link href={href} className="font-semibold hover:underline">
            {title}
          </Link>
          <div className="flex items-center gap-2">
            <PriorityBadge priority={priority} />
            {myReadiness && <ReadinessBadge status={myReadiness} />}
          </div>
        </div>

        {snippet && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{snippet}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <DeadlineCountdown deadline={deadline} showIcon />
          {children}
        </div>
      </CardContent>
    </Card>
  );
}
