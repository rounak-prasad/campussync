"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Clock,
  Loader2,
  Lock,
  Paperclip,
  Plus,
  Send,
  X,
} from "lucide-react";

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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { formatBytes } from "@/lib/utils";

export interface RequestTypeOption {
  id: string;
  code: string;
  name: string;
  category: string;
  ownerUnitName: string;
  slaHours: number;
  description: string | null;
  requiresAttachment: boolean;
  isConfidential: boolean;
}

const MAX_FILE_SIZE = 8 * 1024 * 1024;

function slaLabel(hours: number): string {
  if (hours % 24 === 0) {
    const d = hours / 24;
    return `${d} day${d === 1 ? "" : "s"}`;
  }
  return `${hours} hours`;
}

/**
 * "New Request" (spec §7): pick a type → see the owning unit and the expected
 * SLA *before* submitting; attachments enforced where the catalog requires
 * them; routing is automatic.
 */
export function NewRequestForm({ types }: { types: RequestTypeOption[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [typeId, setTypeId] = React.useState<string>("");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [busy, setBusy] = React.useState(false);

  const selected = types.find((t) => t.id === typeId) ?? null;

  const categories = React.useMemo(() => {
    const map = new Map<string, RequestTypeOption[]>();
    for (const t of types) {
      const list = map.get(t.category) ?? [];
      list.push(t);
      map.set(t.category, list);
    }
    return Array.from(map.entries());
  }, [types]);

  const onSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    const tooBig = picked.find((f) => f.size > MAX_FILE_SIZE);
    if (tooBig) {
      toast({
        title: `"${tooBig.name}" is larger than 8 MB`,
        variant: "destructive",
      });
      e.target.value = "";
      return;
    }
    setFiles((prev) => [...prev, ...picked]);
    e.target.value = "";
  };

  const submit = async () => {
    if (!selected) {
      toast({ title: "Pick a request type", variant: "destructive" });
      return;
    }
    if (!title.trim()) {
      toast({ title: "Give your request a title", variant: "destructive" });
      return;
    }
    if (body.trim().length < 10) {
      toast({
        title: "Describe your request (at least 10 characters)",
        variant: "destructive",
      });
      return;
    }
    if (selected.requiresAttachment && files.length === 0) {
      toast({
        title: `"${selected.name}" needs an attachment`,
        description: "Attach the required document before submitting.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("typeId", selected.id);
      fd.set("title", title.trim());
      fd.set("body", body.trim());
      files.forEach((f) => fd.append("files", f));
      const res = await fetch("/api/requests", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to submit");
      toast({
        title: `Request ${data.ticketNo} submitted`,
        description: `Routed to ${selected.ownerUnitName} · SLA ${slaLabel(selected.slaHours)}. Track it like a shipment.`,
      });
      setOpen(false);
      setTypeId("");
      setTitle("");
      setBody("");
      setFiles([]);
      router.push(`/student/requests/${data.id}`);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not submit request",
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
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          New Request
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Raise a request</DialogTitle>
          <DialogDescription>
            Every request gets a ticket number, an owning unit, and an SLA clock
            you can watch. Pick a type to see who handles it and how fast.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Request type</Label>
            <Select value={typeId} onValueChange={setTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="What do you need?" />
              </SelectTrigger>
              <SelectContent>
                {categories.map(([category, items]) => (
                  <SelectGroup key={category}>
                    <SelectLabel>{category}</SelectLabel>
                    {items.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            {selected && (
              <div className="space-y-1 rounded-md border bg-muted/30 p-3 text-sm">
                <p className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  Handled by{" "}
                  <span className="font-medium">{selected.ownerUnitName}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  Expected resolution:{" "}
                  <span className="font-medium">
                    within {slaLabel(selected.slaHours)}
                  </span>{" "}
                  — escalates to leadership if breached
                </p>
                {selected.isConfidential && (
                  <p className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <Lock className="h-4 w-4" />
                    Confidential — visible only to the {selected.ownerUnitName}{" "}
                    and you
                  </p>
                )}
                {selected.requiresAttachment && (
                  <p className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4 text-muted-foreground" />
                    Requires at least one attachment
                  </p>
                )}
                {selected.description && (
                  <p className="text-muted-foreground">{selected.description}</p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="req-title">Title</Label>
            <Input
              id="req-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Bonafide certificate for passport application"
              maxLength={200}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="req-body">Details</Label>
            <Textarea
              id="req-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Describe what you need, with any relevant dates, receipt numbers, room numbers…"
              className="min-h-[120px]"
            />
          </div>

          <div className="space-y-2">
            <Label>
              Attachments{" "}
              {selected?.requiresAttachment ? (
                <span className="text-red-500">*</span>
              ) : (
                "(optional)"
              )}
            </Label>
            <input
              type="file"
              multiple
              onChange={onSelectFiles}
              className="block w-full cursor-pointer rounded-md border text-sm text-muted-foreground file:mr-3 file:cursor-pointer file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:bg-primary/90"
            />
            {files.length > 0 && (
              <ul className="space-y-1">
                {files.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{f.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        ({formatBytes(f.size)})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((prev) => prev.filter((_, j) => j !== i))
                      }
                      className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                      aria-label={`Remove ${f.name}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Submit request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
