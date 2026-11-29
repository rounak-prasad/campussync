"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ListChecks,
  FileText,
  PlusCircle,
  FileDown,
  Building2,
  Users,
  HeartPulse,
  Files,
  Inbox,
  Ticket,
  BookOpenCheck,
  BookOpen,
  ShieldAlert,
  Scale,
  Handshake,
  ArrowLeftRight,
  CalendarClock,
  Cable,
  ShieldCheck,
  Landmark,
  LayoutGrid,
  Sparkles,
  Award,
  FileSignature,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { GlobalRole } from "@/types";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface SidebarExtras {
  knowledge?: boolean;
  iqac?: boolean;
  integrations?: boolean;
  primaryUnitType?: string | null;
  primaryUnitCode?: string | null;
}

function navGroupsForRole(role: GlobalRole, extras?: SidebarExtras): NavGroup[] {
  if (role === "SUPER_ADMIN") {
    return [
      {
        title: "Daily Command",
        items: [
          { href: "/admin", label: "Overview", icon: LayoutDashboard },
          { href: "/dashboard/my-work", label: "Morning Desk", icon: ListChecks, badge: "1-CLICK" },
          { href: "/dashboard/files", label: "Green-Sheet Files", icon: FileSignature, badge: "E-SIGN" },
          { href: "/dashboard/chat", label: "Workrooms & Queue", icon: MessageSquare, badge: "LIVE" },
          { href: "/dashboard/automation", label: "Daily Autopilot", icon: Sparkles, badge: "AUTO" },
        ],
      },
      {
        title: "Academics & Operations",
        items: [
          { href: "/dashboard/operations", label: "University Operations", icon: ShieldCheck, badge: "OPS" },
          { href: "/dashboard/smartseat", label: "SmartSeat & Timetable", icon: LayoutGrid },
          { href: "/dashboard/results-placement", label: "Results, OBE & T&P", icon: Award },
          { href: "/dashboard/classroom", label: "Classroom & OTP", icon: BookOpen },
          { href: "/admin/notice-pdf", label: "Airtable & Form Studio", icon: FileDown },
        ],
      },
      {
        title: "Inter-Dept Coordination",
        items: [
          { href: "/admin/notices", label: "All Notices", icon: FileText },
          { href: "/dashboard/requests", label: "Student Tickets & SLA", icon: Inbox },
          { href: "/dashboard/unit-requests", label: "Department Requests", icon: ArrowLeftRight },
          { href: "/dashboard/decisions", label: "Joint Decisions", icon: Handshake },
          { href: "/dashboard/resources", label: "Shared Resources", icon: CalendarClock },
          { href: "/dashboard/proposals", label: "Rule Proposals", icon: Scale },
        ],
      },
      {
        title: "Platform & Governance",
        items: [
          { href: "/dashboard/institution", label: "Master Institution DB", icon: Landmark },
          { href: "/admin/units", label: "Units & Graph", icon: Building2 },
          { href: "/admin/users", label: "Users & Roles", icon: Users },
          { href: "/admin/request-types", label: "Ticket Catalog", icon: Ticket },
          { href: "/admin/templates", label: "Notice Templates", icon: Files },
          { href: "/dashboard/knowledge", label: "Knowledge Base", icon: BookOpenCheck },
          { href: "/admin/integrations", label: "ERP Integrations", icon: Cable },
          { href: "/admin/notice-health", label: "Notice Health", icon: HeartPulse },
        ],
      },
    ];
  }

  const isAcademic =
    !extras?.primaryUnitType || extras.primaryUnitType === "ACADEMIC";

  const governanceItems: NavItem[] = [
    { href: "/dashboard/proposals", label: "Rule Proposals", icon: Scale },
  ];
  if (extras?.knowledge) {
    governanceItems.push({
      href: "/dashboard/knowledge",
      label: "Knowledge Base",
      icon: BookOpenCheck,
    });
  }
  if (extras?.iqac) {
    governanceItems.push({
      href: "/dashboard/iqac",
      label: "IQAC / Quality",
      icon: ShieldAlert,
    });
  }
  if (extras?.integrations) {
    governanceItems.push({
      href: "/admin/integrations",
      label: "ERP Integrations",
      icon: Cable,
    });
  }

  return [
    {
      title: "My Daily Workspace",
      items: [
        { href: "/dashboard/my-work", label: "Morning Desk", icon: ListChecks, badge: "1-CLICK" },
        { href: "/dashboard", label: "Unit Overview", icon: LayoutDashboard },
        { href: "/dashboard/chat", label: "Workrooms & Queue", icon: MessageSquare, badge: "LIVE" },
        { href: "/dashboard/automation", label: "Task Autopilot", icon: Sparkles, badge: "AUTO" },
      ],
    },
    {
      title: "Paperless Coordination",
      items: [
        { href: "/dashboard/files", label: "Green-Sheet Files", icon: FileSignature, badge: "E-SIGN" },
        { href: "/dashboard/unit-requests", label: "Department Requests", icon: ArrowLeftRight },
        { href: "/dashboard/decisions", label: "Joint Decisions", icon: Handshake },
        { href: "/dashboard/requests", label: "Student SLA Tickets", icon: Inbox },
        { href: "/notices/new", label: "Create Notice", icon: PlusCircle },
        { href: "/dashboard/resources", label: "Shared Resources", icon: CalendarClock },
      ],
    },
    {
      title: isAcademic ? "Teaching & Exams" : "Campus Operations",
      items: [
        {
          href: "/dashboard/classroom",
          label: "Classroom & OTP Roll-Call",
          icon: BookOpen,
        },
        {
          href: "/dashboard/operations",
          label: isAcademic ? "Proctor & No-Dues Hub" : "Operations & No-Dues",
          icon: ShieldCheck,
          badge: extras?.primaryUnitCode || "OPS",
        },
        { href: "/dashboard/smartseat", label: "SmartSeat & Timetable", icon: LayoutGrid },
        { href: "/dashboard/results-placement", label: "Results, OBE & T&P", icon: Award },
        { href: "/dashboard/forms", label: "Airtable & Form Studio", icon: FileDown },
        { href: "/dashboard/institution", label: "Course & Room Directory", icon: Landmark },
      ],
    },
    {
      title: "Governance & Quality",
      items: governanceItems,
    },
  ];
}

export function Sidebar({
  role,
  extras,
  onNavigate,
  className,
}: {
  role: GlobalRole;
  extras?: SidebarExtras;
  onNavigate?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) {
    return <div suppressHydrationWarning className={cn("flex flex-col gap-3", className)} />;
  }

  const groups = navGroupsForRole(role, extras);
  const allItems = groups.flatMap((g) => g.items);

  const activeHref = allItems
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {extras?.primaryUnitCode && (
        <div className="rounded-xl border bg-muted/40 px-3 py-2.5 text-xs">
          <div className="font-bold text-foreground">
            Active Desk: {extras.primaryUnitCode}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {extras.primaryUnitType === "ACADEMIC"
              ? "Faculty, Proctor & Academic View"
              : extras.primaryUnitType === "ADMIN_OFFICE"
              ? "Administrative Office Authority"
              : extras.primaryUnitType === "SUPPORT_SERVICE"
              ? "Campus Service & Clearance Desk"
              : "Statutory Committee Desk"}
          </div>
        </div>
      )}

      {groups.map((group) => (
        <div key={group.title} className="space-y-1">
          <div className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
            {group.title}
          </div>
          <nav className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.href === activeHref;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center justify-between rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={cn(
                        "ml-1 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold",
                        active
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );
}
