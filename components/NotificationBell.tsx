"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";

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

function kindBadgeColor(kind: string): string {
  const k = kind.toUpperCase();
  if (k.includes("FILE")) return "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200";
  if (k.includes("CHAT") || k.includes("WORKROOM")) return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200";
  if (k.includes("AUTOPILOT")) return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200";
  if (k.includes("NOTICE") || k.includes("READINESS")) return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200";
  return "bg-muted text-muted-foreground";
}

export function NotificationBell({
  userId,
  role,
  unitIds,
  initialNotifications,
}: {
  userId?: string;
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

    // 1. Personal live notification stream (Files, Dept Requests, Workroom @mentions, Clearances, Autopilot)
    if (userId) {
      const userChannelName = channels.user(userId);
      const userCh = pusher.subscribe(userChannelName);
      subscribed.push(userChannelName);
      userCh.bind(events.userNotification, (data: NotificationItem) => {
        setItems((prev) => [data, ...prev.filter((x) => x.id !== data.id)].slice(0, 30));
      });
    }

    // 2. Unit & Admin live notice streams
    if (role === "SUPER_ADMIN" || role === "LEADERSHIP") {
      const name = channels.adminNotices;
      const ch = pusher.subscribe(name);
      subscribed.push(name);
      ch.bind(events.readinessUpdated, (data: ReadinessUpdatedPayload) => {
        setItems((prev) =>
          [
            {
              id: `r-${data.noticeId}-${data.unitId}-${Date.now()}`,
              kind: "readiness-updated",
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
                kind: "new-notice",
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
  }, [userId, role, unitIds]);

  const isItemUnread = (i: NotificationItem) => {
    if (typeof i.isRead === "boolean") {
      return !i.isRead && new Date(i.createdAt).getTime() > lastReadAt;
    }
    return new Date(i.createdAt).getTime() > lastReadAt;
  };

  const unread = items.filter(isItemUnread).length;

  const markAllRead = () => {
    const now = Date.now();
    setLastReadAt(now);
    window.localStorage.setItem(LS_KEY, String(now));
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  const handleOpen = (item: NotificationItem) => {
    setOpen(false);
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, isRead: true } : x))
    );
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    }).catch(() => {});
    router.push(item.href);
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
      <DropdownMenuContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Live Campus Inbox</span>
            {unread > 0 && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                {unread} new
              </span>
            )}
          </div>
          {items.length > 0 && (
            <button
              className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              onClick={markAllRead}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-auto">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              You&apos;re all caught up — no notifications right now.
            </div>
          ) : (
            items.slice(0, 15).map((item) => {
              const unreadRow = isItemUnread(item);
              return (
                <button
                  key={item.id}
                  onClick={() => handleOpen(item)}
                  className={cn(
                    "flex w-full flex-col gap-1 border-b px-3.5 py-2.5 text-left transition-colors last:border-0 hover:bg-accent",
                    unreadRow && "bg-accent/40"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      {unreadRow && (
                        <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                      )}
                      <span className="line-clamp-1">{item.title}</span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase",
                        kindBadgeColor(item.kind)
                      )}
                    >
                      {item.unitCode || item.kind.replace(/-|_/g, " ").slice(0, 10)}
                    </span>
                  </div>
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {item.message}
                  </span>
                </button>
              );
            })
          )}
        </div>
        <div className="border-t bg-muted/30 p-2 text-center">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push("/dashboard/my-work");
            }}
            className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Open Morning Desk (All Action Items) →
          </button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
