"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Paperclip, RotateCcw, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import type { RequestStatus } from "@/types";

/**
 * The student's side of the tracker: reply (which resumes the clock when the
 * unit was waiting on them), attach files, and confirm / reopen a resolution.
 */
export function RequestStudentActions({
  requestId,
  status,
}: {
  requestId: string;
  status: RequestStatus;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const terminal = status === "CLOSED" || status === "REJECTED";

  const post = async () => {
    if (body.trim().length < 1) return;
    setBusy("comment");
    try {
      const res = await fetch(`/api/requests/${requestId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: body.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to post");
      setBody("");
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not post",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy("upload");
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch(`/api/requests/${requestId}/attachments`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed");
      toast({ title: `${data.uploaded} file(s) attached` });
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not upload",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const act = async (action: "confirm" | "reopen") => {
    setBusy(action);
    try {
      const res = await fetch(`/api/requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: body.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed");
      toast({
        title:
          action === "confirm"
            ? "Thanks — request closed"
            : "Request reopened — back with the unit",
      });
      setBody("");
      router.refresh();
    } catch (e) {
      toast({
        title: "Action failed",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  if (terminal) {
    return (
      <p className="text-sm text-muted-foreground">
        This request is {status === "CLOSED" ? "closed" : "rejected"} — the
        timeline above is the permanent record.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {status === "RESOLVED" && (
        <div className="flex flex-wrap gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950">
          <p className="w-full text-sm text-emerald-900 dark:text-emerald-200">
            The unit marked this resolved. Did it actually get done?
          </p>
          <Button size="sm" onClick={() => act("confirm")} disabled={busy !== null}>
            {busy === "confirm" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
            )}
            Yes, close it
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => act("reopen")}
            disabled={busy !== null}
          >
            {busy === "reopen" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="mr-1 h-3.5 w-3.5" />
            )}
            No, reopen
          </Button>
        </div>
      )}

      <div className="space-y-2 rounded-md border p-3">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            status === "ON_HOLD"
              ? "Reply here — your response resumes the clock and puts it back with the unit."
              : "Add a message for the handling unit…"
          }
          className="min-h-[70px]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => upload(e.target.files)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileRef.current?.click()}
            disabled={busy !== null}
          >
            {busy === "upload" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Paperclip className="mr-1 h-3.5 w-3.5" />
            )}
            Attach files
          </Button>
          <Button
            size="sm"
            onClick={post}
            disabled={busy !== null || body.trim().length === 0}
          >
            {busy === "comment" ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="mr-1 h-3.5 w-3.5" />
            )}
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
