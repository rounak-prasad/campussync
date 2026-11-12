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

export interface SidebarExtras {
  knowledge?: boolean;
  iqac?: boolean;
  integrations?: boolean;
  primaryUnitType?: string | null;
  primaryUnitCode?: string | null;
}

function navForRole(role: GlobalRole, extras?: SidebarExtras): NavItem[] {
  const coreEngineLinks: NavItem[] = [
    {
      href: "/dashboard/institution",
      label: "Institution Master Setup",
      icon: Landmark,
      badge: "DB",
    },
    {
      href: "/dashboard/smartseat",
      label: "Smart Sitting & Timetable",
      icon: LayoutGrid,
      badge: "SEATS",
    },
    {
      href: "/dashboard/automation",
      label: "Employee Task Automation",
      icon: Sparkles,
      badge: "6 AUTO",
    },
    {
      href: "/dashboard/results-placement",
      label: "Results, OBE & Placements",
      icon: Award,
      badge: "T&P",
    },
  ];

  if (role === "SUPER_ADMIN") {
    return [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
      ...coreEngineLinks,
      {
        href: "/dashboard/operations",
        label: "University Operations",
        icon: ShieldCheck,
        badge: "OPS",
      },
      { href: "/dashboard/classroom", label: "Classroom", icon: BookOpen },
      { href: "/admin/notice-pdf", label: "Form & Airtable Studio", icon: FileDown },
      { href: "/admin/notices", label: "All Notices", icon: FileText },
      { href: "/admin/templates", label: "Templates", icon: Files },
      { href: "/admin/units", label: "Units", icon: Building2 },
      { href: "/admin/request-types", label: "Request Types", icon: Ticket },
      { href: "/dashboard/requests", label: "Requests & SLA", icon: Inbox },
      { href: "/dashboard/decisions", label: "Joint Decisions", icon: Handshake },
        { href: "/dashboard/unit-requests", label: "Department Requests", icon: ArrowLeftRight },
        { href: "/dashboard/resources", label: "Shared Resources", icon: CalendarClock },
        { href: "/dashboard/proposals", label: "Rule Proposals", icon: Scale },
      { href: "/dashboard/knowledge", label: "Knowledge Base", icon: BookOpenCheck },
      { href: "/admin/integrations", label: "ERP Integrations", icon: Cable },
      { href: "/admin/users", label: "Users", icon: Users },
      { href: "/admin/notice-health", label: "Notice Health", icon: HeartPulse },
    ];
  }

  const isAcademicFaculty =
    !extras?.primaryUnitType || extras.primaryUnitType === "ACADEMIC";

  const items: NavItem[] = isAcademicFaculty
    ? [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/dashboard/my-work", label: "My Work", icon: ListChecks },
        ...coreEngineLinks,
        {
          href: "/dashboard/classroom",
          label: "Classroom & Attendance",
          icon: BookOpen,
        },
        {
          href: "/dashboard/operations",
          label: "Proctor & No-Dues Hub",
          icon: ShieldCheck,
          badge: "LIVE",
        },
        {
          href: "/dashboard/forms",
          label: "Airtable & Form Studio",
          icon: FileDown,
        },
        { href: "/notices/new", label: "Create Notice", icon: PlusCircle },
        { href: "/dashboard/requests", label: "Requests & SLA", icon: Inbox },
        { href: "/dashboard/decisions", label: "Joint Decisions", icon: Handshake },
        { href: "/dashboard/unit-requests", label: "Department Requests", icon: ArrowLeftRight },
        { href: "/dashboard/resources", label: "Shared Resources", icon: CalendarClock },
        { href: "/dashboard/proposals", label: "Rule Proposals", icon: Scale },
      ]
    : [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/dashboard/my-work", label: "My Work", icon: ListChecks },
        ...coreEngineLinks,
        {
          href: "/dashboard/operations",
          label: "University Operations",
          icon: ShieldCheck,
          badge: extras?.primaryUnitCode || "OPS",
        },
        {
          href: "/dashboard/forms",
          label: "Airtable & Form Studio",
          icon: FileDown,
        },
        { href: "/dashboard/requests", label: "Requests & SLA", icon: Inbox },
        { href: "/notices/new", label: "Create Notice", icon: PlusCircle },
        {
          href: "/dashboard/classroom",
          label: "Course Classrooms",
          icon: BookOpen,
        },
        { href: "/dashboard/decisions", label: "Joint Decisions", icon: Handshake },
        { href: "/dashboard/unit-requests", label: "Department Requests", icon: ArrowLeftRight },
        { href: "/dashboard/resources", label: "Shared Resources", icon: CalendarClock },
        { href: "/dashboard/proposals", label: "Rule Proposals", icon: Scale },
      ];

  if (extras?.knowledge) {
    items.push({
      href: "/dashboard/knowledge",
      label: "Knowledge Base",
      icon: BookOpenCheck,
    });
  }
  if (extras?.iqac) {
    items.push({
      href: "/dashboard/iqac",
      label: "IQAC / Quality",
      icon: ShieldAlert,
    });
  }
  if (extras?.integrations) {
    items.push({
      href: "/admin/integrations",
      label: "ERP Integrations",
      icon: Cable,
    });
  }
  return items;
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
  if (!mounted) return <div suppressHydrationWarning className={cn("flex flex-col gap-3", className)} />;
  const items = navForRole(role, extras);

  const activeHref = items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {extras?.primaryUnitCode && (
        <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs">
          <div className="font-semibold text-foreground">
            Unit: {extras.primaryUnitCode}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {extras.primaryUnitType === "ACADEMIC"
              ? "Teaching Faculty & Proctor View"
              : extras.primaryUnitType === "ADMIN_OFFICE"
              ? "Administrative Authority View"
              : extras.primaryUnitType === "SUPPORT_SERVICE"
              ? "Campus Service & Clearance View"
              : "Statutory Committee View"}
          </div>
        </div>
      )}

      <nav className="flex flex-col gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.href === activeHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span
                  className={cn(
                    "ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold",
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
  );
}
