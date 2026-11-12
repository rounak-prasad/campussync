import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";

import { getPermissionUser } from "@/lib/permissions";
import { getMyWork, WORK_KIND_LABEL, type WorkItem, type WorkKind } from "@/lib/my-work";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const KIND_ORDER: WorkKind[] = [
  "STUDENT_REQUEST",
  "UNIT_REQUEST",
  "NOTICE",
  "DECISION",
  "DECISION_ACTION",
  "BOOKING",
  "PROPOSAL",
];

function dueLabel(item: WorkItem): string | null {
  if (!item.due) return null;
  const d = new Date(item.due);
  const days = Math.round((d.getTime() - Date.now()) / 86400000);
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  if (item.overdue) return `Was due ${date}`;
  if (days <= 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${date}`;
}

function Row({ item }: { item: WorkItem }) {
  const due = dueLabel(item);
  return (
    <Link
      href={item.href}
      className="flex items-center gap-3 rounded-md border p-3 transition-colors hover:bg-accent/40"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{item.ask}</span>
          {item.overdue && (
            <Badge variant="destructive">
              <AlertTriangle className="mr-1 h-3 w-3" /> Overdue
            </Badge>
          )}
          {item.urgent && !item.overdue && <Badge variant="destructive">Urgent</Badge>}
          {due && !item.overdue && <Badge variant="outline">{due}</Badge>}
        </div>
        <p className="truncate text-sm">{item.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {item.context}
          {item.overdue && due ? ` · ${due}` : ""}
        </p>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/**
 * My Work — everything waiting on the signed-in person, from every module,
 * most pressing first. Each row links to the place where it is handled.
 */
export default async function MyWorkPage() {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  const items = await getMyWork(user);
  const pressing = items.filter((i) => i.overdue || i.urgent);
  // Pressing items are listed once, at the top; the groups hold the rest.
  const groups = KIND_ORDER.map((kind) => ({
    kind,
    rows: items.filter((i) => i.kind === kind && !i.overdue && !i.urgent),
  })).filter((g) => g.rows.length > 0);
  const overdueCount = items.filter((i) => i.overdue).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Work</h1>
        <p className="text-sm text-muted-foreground">
          {items.length === 0
            ? "Everything that needs you, from every part of CampusSync, appears here."
            : `${items.length} item${items.length === 1 ? "" : "s"} waiting on you` +
              (overdueCount ? `, ${overdueCount} overdue.` : ".")}
        </p>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            Nothing is waiting on you right now.
          </CardContent>
        </Card>
      ) : (
        <>
          {pressing.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Do these first</h2>
              {pressing.map((i) => (
                <Row key={`p-${i.id}`} item={i} />
              ))}
            </section>
          )}
          {groups.map((g) => (
            <section key={g.kind} className="space-y-2">
              <h2 className="text-sm font-semibold">
                {WORK_KIND_LABEL[g.kind]}{" "}
                <span className="font-normal text-muted-foreground">({g.rows.length})</span>
              </h2>
              {g.rows.map((i) => (
                <Row key={i.id} item={i} />
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
