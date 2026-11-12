"use client";

import * as React from "react";
import { CalendarX, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { COMPLIANCE_REASONS } from "@/lib/compliance";

export function ComplianceReportButton({
  noticeId,
  noticeTitle,
}: {
  noticeId: string;
  noticeTitle: string;
}) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [canComplyBy, setCanComplyBy] = React.useState("");
  const [note, setNote] = React.useState("");
  const [authorName, setAuthorName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    if (!reason) {
      toast({ title: "Please choose a reason.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/notices/${noticeId}/compliance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason,
          canComplyBy: canComplyBy
            ? new Date(canComplyBy).toISOString()
            : undefined,
          note: note.trim() || undefined,
          authorName: authorName.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Could not submit");
      }
      toast({
        title: "Thanks — management has been informed",
        description: "Your difficulty has been recorded for this notice.",
      });
      setReason("");
      setCanComplyBy("");
      setNote("");
      setAuthorName("");
      setOpen(false);
    } catch (err) {
      toast({
        title: "Could not submit",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-amber-700 hover:text-amber-800 dark:text-amber-400">
          <CalendarX className="mr-2 h-4 w-4" />
          I can&apos;t comply in time
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Report a difficulty</DialogTitle>
          <DialogDescription>
            Let management know if you can&apos;t meet this notice in time:{" "}
            <span className="font-medium">{noticeTitle}</span>. Your report helps
            them decide whether to extend the date.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Reason</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a reason…" />
              </SelectTrigger>
              <SelectContent>
                {COMPLIANCE_REASONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="comply-by">
              Earliest you can make it (optional)
            </Label>
            <Input
              id="comply-by"
              type="date"
              value={canComplyBy}
              onChange={(e) => setCanComplyBy(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="comply-note">Details (optional)</Label>
            <Textarea
              id="comply-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. No confirmed train tickets available until then."
              className="min-h-[90px]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="comply-name">Your name (optional)</Label>
            <Input
              id="comply-name"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Leave blank to stay anonymous"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
