"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getPusherClient } from "@/lib/pusher-client";
import { channels, events } from "@/lib/realtime";
import { cn } from "@/lib/utils";
import type {
  NotificationItem,
  NewNoticePayload,
  ReadinessUpdatedPayload,
  GlobalRole,
} from "@/types";

const LS_KEY = "campussync:notifications:lastReadAt";

function readinessLabel(status: string): string {
  if (status === "NOT_READY") return "Not Ready";
  if (status === "PREPARING") return "Preparing";
  return "Ready";
}

export function NotificationBell({
  role,
  unitIds,
  initialNotifications,
}: {
  role: GlobalRole;
  /** Every unit the user belongs to — one realtime channel each. */
  unitIds: string[];
  initialNotifications: NotificationItem[];
}) {
  const router = useRouter();
  const [items, setItems] = React.useState<NotificationItem[]>(initialNotifications);
  const [lastReadAt, setLastReadAt] = React.useState<number>(0);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const stored = window.localStorage.getItem(LS_KEY);
    if (stored) setLastReadAt(Number(stored));
  }, []);

  React.useEffect(() => {
    const pusher = getPusherClient();
    if (!pusher) return;

    const subscribed: string[] = [];

    if (role === "SUPER_ADMIN" || role === "LEADERSHIP") {
      const name = channels.adminNotices;
      const ch = pusher.subscribe(name);
      subscribed.push(name);
      ch.bind(events.readinessUpdated, (data: ReadinessUpdatedPayload) => {
        setItems((prev) =>
          [
            {
              id: `r-${data.noticeId}-${data.unitId}-${Date.now()}`,
              kind: "readiness-updated" as const,
              title: `${data.unitName} · ${readinessLabel(data.readinessStatus)}`,
              message: `${data.unitName} marked ${readinessLabel(
                data.readinessStatus
              )} for "${data.noticeTitle}"`,
              href:
                role === "SUPER_ADMIN"
                  ? `/admin/notices/${data.noticeId}`
                  : `/dashboard`,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 30)
        );
      });
    } else if (role === "STAFF" && unitIds.length > 0) {
      for (const unitId of unitIds) {
        const name = channels.unit(unitId);
        const ch = pusher.subscribe(name);
        subscribed.push(name);
        ch.bind(events.newNotice, (data: NewNoticePayload) => {
          setItems((prev) =>
            [
              {
                id: `n-${data.noticeId}-${unitId}-${Date.now()}`,
                kind: "new-notice" as const,
                title: `New notice: ${data.title}`,
                message: `New notice "${data.title}" — requires your unit's action`,
                href: `/notices/${data.noticeId}`,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ].slice(0, 30)
          );
        });
      }
    }

    return () => {
      subscribed.forEach((name) => pusher.unsubscribe(name));
    };
  }, [role, unitIds]);

  const unread = items.filter(
    (i) => new Date(i.createdAt).getTime() > lastReadAt
  ).length;

  const markAllRead = () => {
    const now = Date.now();
    setLastReadAt(now);
    window.localStorage.setItem(LS_KEY, String(now));
  };

  const handleOpen = (href: string) => {
    setOpen(false);
    markAllRead();
    router.push(href);
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          {items.length > 0 && (
            <button
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              onClick={markAllRead}
            >
              Mark all as read
            </button>
          )}
        </div>
        <div className="max-h-80 overflow-auto">
          {items.length === 0 ? (
            <div className="px-3 py-10 text-center text-sm text-muted-foreground">
              You&apos;re all caught up — no notifications yet.
            </div>
          ) : (
            items.slice(0, 10).map((item) => {
              const isUnread =
                new Date(item.createdAt).getTime() > lastReadAt;
              return (
                <button
                  key={item.id}
                  onClick={() => handleOpen(item.href)}
                  className={cn(
                    "flex w-full flex-col gap-0.5 border-b px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-accent",
                    isUnread && "bg-accent/40"
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {isUnread && (
                      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                    )}
                    {item.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {item.message}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
