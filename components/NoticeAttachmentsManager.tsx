"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { formatBytes } from "@/lib/utils";
import type { AttachmentMeta } from "@/components/AttachmentList";

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB

export function NoticeAttachmentsManager({
  noticeId,
  initial,
}: {
  noticeId: string;
  initial: AttachmentMeta[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = React.useState<AttachmentMeta[]>(initial);
  const [uploading, setUploading] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    const tooBig = files.find((f) => f.size > MAX_FILE_SIZE);
    if (tooBig) {
      toast({
        title: `"${tooBig.name}" is larger than 8 MB`,
        variant: "destructive",
      });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      const res = await fetch(`/api/notices/${noticeId}/attachments`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setItems((prev) => [...prev, ...(data.attachments as AttachmentMeta[])]);
      toast({ title: `Added ${data.uploaded} file(s)` });
      router.refresh();
    } catch (err) {
      toast({
        title: "Upload failed",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const onDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/attachments/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Delete failed");
      }
      setItems((prev) => prev.filter((a) => a.id !== id));
      toast({ title: "Attachment removed" });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not remove attachment",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={onFiles}
      />

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No attachments yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between gap-3 rounded-md border p-2.5 text-sm"
            >
              <a
                href={`/api/attachments/${a.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 items-center gap-2 hover:underline"
              >
                <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{a.filename}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  ({formatBytes(a.size)})
                </span>
              </a>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-red-600 hover:text-red-600"
                onClick={() => onDelete(a.id)}
                disabled={deletingId === a.id}
                aria-label={`Remove ${a.filename}`}
              >
                {deletingId === a.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Plus className="mr-2 h-4 w-4" />
          )}
          Add files
        </Button>
        <span className="text-xs text-muted-foreground">Up to 8 MB per file.</span>
      </div>
    </div>
  );
}
