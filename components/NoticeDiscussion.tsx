"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertOctagon, GitBranch, Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { cn, formatDateTime } from "@/lib/utils";

export interface DiscussionComment {
  id: string;
  authorName: string;
  authorRole: string;
  unitName: string | null;
  body: string;
  isBlocker: boolean;
  createdAt: string;
  /** When a blocker references a standing edge from the coordination graph. */
  dependsOn?: { prerequisiteName: string; note: string | null } | null;
}

/** A standing edge the posting unit could pin a blocker to. */
export interface BlockerDependencyOption {
  id: string;
  prerequisiteName: string;
  note: string | null;
}

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Admin",
  LEADERSHIP: "Leadership",
  STAFF: "Staff",
  STUDENT: "Student",
};

const NONE = "NONE";

export function NoticeDiscussion({
  noticeId,
  initial,
  canPost,
  actingUnitId,
  dependencyOptions = [],
}: {
  noticeId: string;
  initial: DiscussionComment[];
  canPost: boolean;
  /** Unit the poster acts for (staff only; admins post unit-less). */
  actingUnitId?: string;
  /** Standing edges where the acting unit is the dependent. */
  dependencyOptions?: BlockerDependencyOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [comments, setComments] = React.useState<DiscussionComment[]>(initial);
  const [body, setBody] = React.useState("");
  const [isBlocker, setIsBlocker] = React.useState(false);
  const [dependencyId, setDependencyId] = React.useState<string>(NONE);
  const [busy, setBusy] = React.useState(false);

  const post = async () => {
    if (body.trim().length < 1) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/notices/${noticeId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: body.trim(),
          isBlocker,
          unitId: actingUnitId,
          dependencyId:
            isBlocker && dependencyId !== NONE ? dependencyId : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to post");
      setComments((prev) => [...prev, data.comment]);
      setBody("");
      setIsBlocker(false);
      setDependencyId(NONE);
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not post",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No messages yet. Use this thread to coordinate across units.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => (
            <li
              key={c.id}
              className={cn(
                "rounded-md border p-3",
                c.isBlocker &&
                  "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950"
              )}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {c.authorName}
                </span>
                <span className="rounded-full border px-1.5 py-0.5">
                  {ROLE_LABEL[c.authorRole] ?? c.authorRole}
                  {c.unitName ? ` · ${c.unitName}` : ""}
                </span>
                {c.isBlocker && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-1.5 py-0.5 font-semibold text-red-700 dark:bg-red-900 dark:text-red-200">
                    <AlertOctagon className="h-3 w-3" />
                    Blocker
                  </span>
                )}
                {c.dependsOn && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                    <GitBranch className="h-3 w-3" />
                    Standing dependency: {c.dependsOn.prerequisiteName}
                  </span>
                )}
                <span className="ml-auto">{formatDateTime(c.createdAt)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{c.body}</p>
            </li>
          ))}
        </ul>
      )}

      {canPost ? (
        <div className="space-y-2 rounded-md border p-3">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a message… e.g. 'We can't allot halls until Admissions sends the enrollment list.'"
            className="min-h-[80px]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-red-600"
                checked={isBlocker}
                onChange={(e) => setIsBlocker(e.target.checked)}
              />
              Mark as a blocker / dependency
            </label>
            <Button
              size="sm"
              onClick={post}
              disabled={busy || body.trim().length === 0}
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Post
            </Button>
          </div>
          {isBlocker && dependencyOptions.length > 0 && (
            <div className="space-y-1">
              <Select value={dependencyId} onValueChange={setDependencyId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Link to a standing dependency (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>
                    No standing dependency — ad-hoc blocker
                  </SelectItem>
                  {dependencyOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      Waiting on {d.prerequisiteName}
                      {d.note ? ` — ${d.note}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Linking a blocker to the coordination graph tells the system
                this was a *known* prerequisite, not a surprise.
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only the admin and targeted units can post here.
        </p>
      )}
    </div>
  );
}
