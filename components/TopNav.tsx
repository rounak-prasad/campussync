"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Menu,
  LogOut,
  KeyRound,
  GraduationCap,
  Settings,
  Search,
  Sparkles,
  UserCheck,
  Building2,
  Award,
  LayoutGrid,
  X,
  Compass,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sidebar, type SidebarExtras } from "@/components/Sidebar";
import { NotificationBell } from "@/components/NotificationBell";
import { NotificationSettingsDialog } from "@/components/NotificationSettingsDialog";
import { ThemeToggle } from "@/components/ThemeToggle";
import { initials, roleLabel, roleHome } from "@/lib/utils";
import type { MembershipInfo, NotificationItem, GlobalRole } from "@/types";

export interface TopNavUser {
  id?: string;
  name: string;
  email: string;
  role: GlobalRole;
  memberships: MembershipInfo[];
}

export function TopNav({
  user,
  initialNotifications,
  sidebarExtras,
}: {
  user: TopNavUser;
  initialNotifications: NotificationItem[];
  sidebarExtras?: SidebarExtras;
}) {
  const router = useRouter();
  const [mounted, setMounted] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [prefsOpen, setPrefsOpen] = React.useState(false);
  const [jumpOpen, setJumpOpen] = React.useState(false);

  // Global Ctrl+K 360° Student & Room Omnisearch State
  const [omniOpen, setOmniOpen] = React.useState(false);
  const [omniQuery, setOmniQuery] = React.useState("");
  const [omniData, setOmniData] = React.useState<{
    students: any[];
    rooms: any[];
  }>({ students: [], rooms: [] });
  const [omniLoading, setOmniLoading] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOmniOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOmniOpen(false);
        setJumpOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  React.useEffect(() => {
    if (!omniOpen || omniData.students.length > 0) return;
    setOmniLoading(true);
    fetch("/api/operations/evaluation-placement")
      .then((r) => r.json())
      .then((d) => {
        if (d.omniDirectory) {
          setOmniData(d.omniDirectory);
        }
      })
      .catch(() => {})
      .finally(() => setOmniLoading(false));
  }, [omniOpen, omniData.students.length]);

  const q = omniQuery.trim().toLowerCase();
  const matchedStudents = omniData.students
    .filter(
      (s) =>
        !q ||
        s.rollNo.toLowerCase().includes(q) ||
        s.studentName.toLowerCase().includes(q) ||
        s.courseCode.toLowerCase().includes(q)
    )
    .slice(0, 5);

  const matchedRooms = omniData.rooms
    .filter(
      (r) =>
        !q ||
        r.roomNo.toLowerCase().includes(q) ||
        r.building.toLowerCase().includes(q)
    )
    .slice(0, 4);

  return (
    <header
      suppressHydrationWarning
      className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60"
    >
      {/* Mobile sidebar trigger */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5" />
              CampusSync
            </SheetTitle>
          </SheetHeader>
          <div className="mt-6">
            <Sidebar
              role={user.role}
              extras={sidebarExtras}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>

      <Link
        href={roleHome(user.role)}
        className="flex items-center gap-2 text-lg font-bold tracking-tight"
      >
        <GraduationCap className="h-6 w-6 text-primary" />
        <span>CampusSync</span>
      </Link>

      {/* Client-mounted 360° Search & Quick Workspace Switcher (prevents SSR Hydration mismatch!) */}
      {mounted && (
        <button
          type="button"
          onClick={() => setOmniOpen(true)}
          className="hidden flex-1 max-w-md items-center justify-between rounded-lg border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted md:flex"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-indigo-500" />
            <span>
              360° Search Roll No (2601020001), Student, or Room (CS-101)...
            </span>
          </span>
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] font-semibold">
            Ctrl+K
          </kbd>
        </button>
      )}

      <div suppressHydrationWarning className="ml-auto flex items-center gap-1.5">
        {mounted && (
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs md:hidden"
              onClick={() => setOmniOpen(true)}
            >
              <Search className="h-3.5 w-3.5" />
              360° Lookup
            </Button>

            <div className="relative hidden sm:block">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setJumpOpen((prev) => !prev)}
                className="h-8 gap-1.5 border-indigo-500/30 bg-indigo-500/5 text-xs font-medium"
              >
                <Compass className="h-3.5 w-3.5 text-indigo-600" />
                <span>Quick Workspace Jump</span>
              </Button>
              {jumpOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-xl z-50">
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                    1-Click University Role Workspaces
                  </div>
                  <div className="my-1 h-px bg-border" />
                  {[
                    {
                      href: "/dashboard/my-work",
                      label: "Morning Desk: My 1-Click Action Queue",
                      icon: Sparkles,
                      color: "text-emerald-600",
                    },
                    {
                      href: "/dashboard/files",
                      label: "Paperless Office: Green-Sheet File E-Sign",
                      icon: Building2,
                      color: "text-indigo-600",
                    },
                    {
                      href: "/dashboard/chat",
                      label: "Department Workrooms & Desk Queue",
                      icon: UserCheck,
                      color: "text-sky-600",
                    },
                    {
                      href: "/dashboard/smartseat",
                      label: "COE & HOD: SmartSeat & ChronoGrid",
                      icon: LayoutGrid,
                      color: "text-amber-600",
                    },
                    {
                      href: "/dashboard/results-placement",
                      label: "COE & T&P: Results, OBE & Placements",
                      icon: Award,
                      color: "text-purple-600",
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() => {
                          setJumpOpen(false);
                          router.push(item.href);
                        }}
                        className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground"
                      >
                        <Icon className={`mr-2 h-4 w-4 ${item.color}`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <NotificationBell
          userId={user.id}
          role={user.role}
          unitIds={user.memberships.map((m) => m.unitId)}
          initialNotifications={initialNotifications}
        />
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-2 px-2">
              <Avatar className="h-8 w-8">
                <AvatarFallback>{initials(user.name)}</AvatarFallback>
              </Avatar>
              <span className="hidden max-w-[8rem] truncate text-sm sm:inline">
                {user.name}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="font-normal">
              <div className="font-medium">{user.name}</div>
              <div className="truncate text-xs text-muted-foreground">
                {user.email}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {roleLabel(user.role)}
                {user.memberships.length > 0
                  ? ` · ${user.memberships
                      .map((m) => m.title || m.unitCode)
                      .join(", ")}`
                  : ""}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={() => setPrefsOpen(true)}
            >
              <Settings className="mr-2 h-4 w-4" />
              Notification &amp; Phone Settings
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="cursor-pointer">
              <Link href="/account/password">
                <KeyRound className="mr-2 h-4 w-4" />
                Change password
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer text-red-600 focus:text-red-600"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <NotificationSettingsDialog
        open={prefsOpen}
        onOpenChange={setPrefsOpen}
      />

      {/* Global Ctrl+K 360° Student & Room Omnisearch Modal */}
      {mounted && omniOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-16 backdrop-blur-sm">
          <div className="w-full max-w-3xl overflow-hidden rounded-xl border bg-background shadow-2xl">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <Search className="h-4 w-4 text-indigo-600" />
              <Input
                autoFocus
                value={omniQuery}
                onChange={(e) => setOmniQuery(e.target.value)}
                placeholder="Type Roll No (2601020001 / 24CSE1001), Student Name, or Room (CS-101 / NB-101)..."
                className="border-0 focus-visible:ring-0"
              />
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setOmniOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="max-h-[70vh] space-y-4 overflow-y-auto p-4">
              {omniLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Loading 360° Student &amp; Room Directory...
                </div>
              ) : (
                <>
                  <div>
                    <div className="mb-2 text-xs font-bold uppercase text-muted-foreground">
                      360° Student Dossiers ({matchedStudents.length})
                    </div>
                    <div className="space-y-2">
                      {matchedStudents.map((stu) => (
                        <div
                          key={stu.rollNo}
                          className="rounded-lg border p-3 hover:bg-muted/30"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold">
                                  {stu.studentName}
                                </span>
                                <Badge variant="outline" className="font-mono">
                                  {stu.rollNo}
                                </Badge>
                                <Badge className="bg-indigo-600 text-white">
                                  {stu.courseCode} · Sem {stu.semester} ({stu.section})
                                </Badge>
                              </div>
                              <div className="mt-1 text-xs text-muted-foreground">
                                {stu.subtitle} · National ABC ID:{" "}
                                <span className="font-mono font-semibold">
                                  {stu.abcAccountId}
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <Badge className="bg-emerald-600 text-white">
                                CGPA: {Number(stu.cgpa).toFixed(2)}
                              </Badge>
                              <Badge variant="outline">
                                Att: {stu.attendancePct}%
                              </Badge>
                              <Badge
                                className={
                                  stu.admitCardStatus === "UNLOCKED"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-red-600 text-white"
                                }
                              >
                                Admit: {stu.admitCardStatus}
                              </Badge>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs">
                            <div className="flex flex-wrap gap-2 text-muted-foreground">
                              <span>
                                Exam Seat:{" "}
                                <strong className="text-foreground">
                                  {stu.examHall} ({stu.examSeat})
                                </strong>
                              </span>
                              <span>·</span>
                              <span>
                                Accounts:{" "}
                                <strong className="text-foreground">
                                  {stu.accountsStatus}
                                </strong>
                              </span>
                              <span>·</span>
                              <span>
                                Library:{" "}
                                <strong className="text-foreground">
                                  {stu.libraryStatus}
                                </strong>
                              </span>
                              <span>·</span>
                              <span>
                                T&amp;P:{" "}
                                <strong className="text-indigo-600">
                                  {stu.placementStatus}
                                </strong>
                              </span>
                            </div>
                            <div className="flex gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setOmniOpen(false);
                                  router.push("/dashboard/automation");
                                }}
                              >
                                Fee / Library Clear
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setOmniOpen(false);
                                  router.push("/dashboard/results-placement");
                                }}
                              >
                                Grade Card &amp; T&amp;P
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-bold uppercase text-muted-foreground">
                      360° Campus Rooms &amp; SmartSeat Status ({matchedRooms.length})
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {matchedRooms.map((rm) => (
                        <div
                          key={rm.roomNo}
                          className="flex items-center justify-between rounded-lg border p-3"
                        >
                          <div>
                            <div className="font-bold">{rm.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {rm.subtitle}
                            </div>
                            <div className="mt-1 text-xs">
                              {rm.activeExamPnr ? (
                                <span className="font-semibold text-amber-600">
                                  Exam Requisition: {rm.activeExamPnr}
                                </span>
                              ) : (
                                <span className="text-emerald-600">
                                  Regular ChronoGrid Classes ({rm.activeClassesCount} slots)
                                </span>
                              )}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setOmniOpen(false);
                              router.push("/dashboard/smartseat");
                            }}
                          >
                            Open Bench Map
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
