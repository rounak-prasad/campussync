"use client";

import * as React from "react";
import { Loader2, Megaphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MentionTextarea } from "@/components/MentionTextarea";
import { useToast } from "@/components/ui/use-toast";

export function RaiseVoiceButton({
  unitId,
  unitName,
}: {
  unitId: string;
  unitName: string;
}) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [authorName, setAuthorName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    if (message.trim().length < 3) {
      toast({ title: "Please write a bit more.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/voices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId,
          message: message.trim(),
          authorName: authorName.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Could not submit");
      }
      toast({
        title: "Thanks for your feedback",
        description: `Your voice about ${unitName} has been recorded.`,
      });
      setMessage("");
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
        <Button variant="outline" size="sm" className="w-full">
          <Megaphone className="mr-2 h-4 w-4" />
          Raise Voice
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Raise your voice — {unitName}</DialogTitle>
          <DialogDescription>
            Share your experience or a complaint about this unit. Type{" "}
            <span className="font-medium">@</span> to tag a related notice.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="voice-message">Your message</Label>
            <MentionTextarea
              id="voice-message"
              value={message}
              onChange={setMessage}
              placeholder="Describe what happened… e.g. 'I visited about @…'"
              className="min-h-[140px]"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="voice-name">Your name (optional)</Label>
            <Input
              id="voice-name"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Leave blank to stay anonymous"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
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
