"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Ban, Loader2, Pencil, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { PRIORITIES } from "@/types";
import type { Priority } from "@/types";

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export function NoticeAdminActions({
  notice,
}: {
  notice: {
    id: string;
    title: string;
    content: string;
    priority: Priority;
    deadline: string | null;
    isPublic: boolean;
    status: string;
  };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [publishing, setPublishing] = React.useState(false);

  const isUnpublished =
    notice.status === "DRAFT" || notice.status === "SCHEDULED";

  const publishNow = async () => {
    setPublishing(true);
    try {
      const res = await fetch(`/api/notices/${notice.id}/publish`, {
        method: "POST",
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to publish");
      }
      toast({ title: "Notice published" });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not publish",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setPublishing(false);
    }
  };

  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const [title, setTitle] = React.useState(notice.title);
  const [content, setContent] = React.useState(notice.content);
  const [priority, setPriority] = React.useState<Priority>(notice.priority);
  const [deadline, setDeadline] = React.useState(toLocalInput(notice.deadline));
  const [isPublic, setIsPublic] = React.useState(notice.isPublic);
  const [corrigendumNote, setCorrigendumNote] = React.useState("");

  const patch = async (body: Record<string, unknown>) => {
    const res = await fetch(`/api/notices/${notice.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Request failed");
    }
  };

  const saveEdit = async () => {
    setBusy(true);
    try {
      await patch({
        title,
        content,
        priority,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        isPublic,
        corrigendumNote,
      });
      toast({ title: "Notice updated" });
      setCorrigendumNote("");
      setEditOpen(false);
      router.refresh();
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (
    action: "archive" | "cancel",
    close: () => void
  ) => {
    setBusy(true);
    try {
      await patch({ action });
      toast({
        title: action === "archive" ? "Notice archived" : "Notice cancelled",
      });
      close();
      router.refresh();
    } catch (err) {
      toast({
        title: "Action failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {isUnpublished && (
        <Button size="sm" onClick={publishNow} disabled={publishing}>
          {publishing ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Send className="mr-2 h-4 w-4" />
          )}
          Publish now
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
        <Pencil className="mr-2 h-4 w-4" />
        Edit
      </Button>
      <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)}>
        <Archive className="mr-2 h-4 w-4" />
        Archive
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="text-red-600 hover:text-red-600"
        onClick={() => setCancelOpen(true)}
      >
        <Ban className="mr-2 h-4 w-4" />
        Cancel
      </Button>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Notice</DialogTitle>
            <DialogDescription>
              Update notice details. Targeted units stay the same.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-title">Title</Label>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-content">Content</Label>
              <Textarea
                id="edit-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="min-h-[140px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as Priority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {PRIORITY_LABEL[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-deadline">Deadline</Label>
                <Input
                  id="edit-deadline"
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />
              Visible to students on the public board
            </label>
            <div className="space-y-2">
              <Label htmlFor="corrigendum">Corrigendum note (optional)</Label>
              <Input
                id="corrigendum"
                value={corrigendumNote}
                onChange={(e) => setCorrigendumNote(e.target.value)}
                placeholder="e.g. Deadline extended to 10 July 2026 based on student reports"
              />
              <p className="text-xs text-muted-foreground">
                Saved as a corrigendum and shown to students &amp; units.
                Acknowledgements are preserved.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Archive confirm */}
      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive this notice?</DialogTitle>
            <DialogDescription>
              Archived notices are hidden from active views but kept for
              records. Units will be notified it&apos;s no longer active.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setArchiveOpen(false)}
              disabled={busy}
            >
              Keep active
            </Button>
            <Button
              onClick={() => runAction("archive", () => setArchiveOpen(false))}
              disabled={busy}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Archive notice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel confirm */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this notice?</DialogTitle>
            <DialogDescription>
              Cancelling marks the notice void. It will show as cancelled to
              units and on the public board.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCancelOpen(false)}
              disabled={busy}
            >
              Keep notice
            </Button>
            <Button
              variant="destructive"
              onClick={() => runAction("cancel", () => setCancelOpen(false))}
              disabled={busy}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cancel notice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
