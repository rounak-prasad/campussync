import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { Priority, NoticeStatus, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PriorityBadge } from "@/components/PriorityBadge";
import { NoticeStatusBadge } from "@/components/NoticeStatusBadge";
import { NoticeFilters } from "@/components/NoticeFilters";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";

export const dynamic = "force-dynamic";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];
const STATUSES = ["DRAFT", "SCHEDULED", "ACTIVE", "ARCHIVED", "CANCELLED"];
const PAGE_SIZE = 10;

export default async function AdminNoticesPage({
  searchParams,
}: {
  searchParams: { status?: string; priority?: string; q?: string; page?: string };
}) {
  const status = searchParams.status;
  const priority = searchParams.priority;
  const q = searchParams.q?.trim();
  const page = Math.max(1, Number(searchParams.page || 1));

  const where: Prisma.NoticeWhereInput = {};
  if (status && STATUSES.includes(status)) where.status = status as NoticeStatus;
  if (priority && PRIORITIES.includes(priority))
    where.priority = priority as Priority;
  if (q) where.title = { contains: q, mode: "insensitive" };

  const [total, notices] = await Promise.all([
    prisma.notice.count({ where }),
    prisma.notice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { targets: true, acknowledgments: true },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (q) params.set("q", q);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/admin/notices?${qs}` : "/admin/notices";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">All Notices</h1>
          <p className="text-sm text-muted-foreground">
            {total} notice{total === 1 ? "" : "s"} total.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/notices/new">
            <PlusCircle className="mr-2 h-4 w-4" />
            Create Notice
          </Link>
        </Button>
      </div>

      <NoticeFilters />

      <Card>
        <CardContent className="p-0">
          {notices.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No notices match your filters.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead className="text-center">Depts</TableHead>
                  <TableHead className="text-center">Ready</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {notices.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/admin/notices/${n.id}`}
                        className="hover:underline"
                      >
                        {n.title}
                      </Link>
                      {n.isPublic && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          (public)
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <PriorityBadge priority={n.priority} />
                    </TableCell>
                    <TableCell>
                      <NoticeStatusBadge status={n.status} />
                    </TableCell>
                    <TableCell>
                      <DeadlineCountdown
                        deadline={n.deadline ? n.deadline.toISOString() : null}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      {n.targets.length}
                    </TableCell>
                    <TableCell className="text-center">
                      {
                        n.acknowledgments.filter(
                          (a) => a.readinessStatus === "READY"
                        ).length
                      }{" "}
                      / {n.targets.length}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page <= 1 ? (
              <Button variant="outline" size="sm" disabled>
                Previous
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href={buildHref(page - 1)}>Previous</Link>
              </Button>
            )}
            {page >= totalPages ? (
              <Button variant="outline" size="sm" disabled>
                Next
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href={buildHref(page + 1)}>Next</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
