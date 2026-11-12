import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNowStrict, differenceInCalendarDays } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  );
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return format(new Date(d), "PPp");
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return format(new Date(d), "PP");
}

export interface DeadlineInfo {
  text: string;
  overdue: boolean;
  urgent: boolean;
  hasDeadline: boolean;
}

/**
 * Returns a human-friendly deadline descriptor.
 * - No deadline  → "No deadline"
 * - Past         → "OVERDUE"
 * - Today        → "5 hours remaining"
 * - Future       → "3 days remaining"
 */
export function getDeadlineInfo(deadline: Date | string | null | undefined): DeadlineInfo {
  if (!deadline) {
    return { text: "No deadline", overdue: false, urgent: false, hasDeadline: false };
  }
  const target = new Date(deadline);
  const now = new Date();

  if (target.getTime() <= now.getTime()) {
    return { text: "OVERDUE", overdue: true, urgent: true, hasDeadline: true };
  }

  const days = differenceInCalendarDays(target, now);
  const text =
    days <= 0
      ? `${formatDistanceToNowStrict(target)} remaining`
      : `${days} day${days === 1 ? "" : "s"} remaining`;

  return { text, overdue: false, urgent: days <= 2, hasDeadline: true };
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function roleLabel(role: string): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "LEADERSHIP":
      return "Leadership";
    case "STAFF":
      return "Staff";
    case "STUDENT":
      return "Student";
    default:
      return role;
  }
}

export function roleHome(role: string | undefined): string {
  if (role === "SUPER_ADMIN") return "/admin";
  if (role === "STUDENT") return "/student";
  if (role === "LEADERSHIP" || role === "STAFF") return "/dashboard";
  return "/login";
}
