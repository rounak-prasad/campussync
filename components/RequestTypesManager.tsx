"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Paperclip, Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";

export interface RequestTypeRow {
  id: string;
  code: string;
  name: string;
  category: string;
  ownerUnitId: string;
  ownerUnitName: string;
  ownerUnitCode: string;
  slaHours: number;
  description: string | null;
  requiresAttachment: boolean;
  isConfidential: boolean;
  isActive: boolean;
  requestCount: number;
}

interface UnitOpt {
  id: string;
  name: string;
  code: string;
}

type FormState = {
  id: string;
  code: string;
  name: string;
  category: string;
  ownerUnitId: string;
  slaHours: string;
  description: string;
  requiresAttachment: boolean;
  isConfidential: boolean;
  isActive: boolean;
};

const NONE = "NONE";
const emptyForm: FormState = {
  id: "",
  code: "",
  name: "",
  category: "",
  ownerUnitId: NONE,
  slaHours: "48",
  description: "",
  requiresAttachment: false,
  isConfidential: false,
  isActive: true,
};

/** The configurable request catalog (spec §1/§2.2): data, not code. */
export function RequestTypesManager({
  initial,
  units,
}: {
  initial: RequestTypeRow[];
  units: UnitOpt[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = React.useState<FormState | null>(null);
  const [busy, setBusy] = React.useState(false);
  const isEdit = Boolean(form?.id);

  const openCreate = () => setForm({ ...emptyForm });
  const openEdit = (t: RequestTypeRow) =>
    setForm({
      id: t.id,
      code: t.code,
      name: t.name,
      category: t.category,
      ownerUnitId: t.ownerUnitId,
      slaHours: String(t.slaHours),
      description: t.description ?? "",
      requiresAttachment: t.requiresAttachment,
      isConfidential: t.isConfidential,
      isActive: t.isActive,
    });

  const save = async () => {
    if (!form) return;
    if (!form.code.trim() || !form.name.trim() || !form.category.trim()) {
      toast({ title: "Code, name and category are required", variant: "destructive" });
      return;
    }
    if (form.ownerUnitId === NONE) {
      toast({ title: "Pick the owning unit", variant: "destructive" });
      return;
    }
    const sla = Number(form.slaHours);
    if (!Number.isInteger(sla) || sla < 1) {
      toast({ title: "SLA must be a whole number of hours", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/request-types", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, slaHours: sla }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Request failed");
      }
      toast({ title: isEdit ? "Request type updated" : "Request type created" });
      setForm(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not save",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const categories = Array.from(new Set(initial.map((t) => t.category)));

  return (
    <>
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add Request Type
        </Button>
      </div>

      {categories.map((cat) => (
        <Card key={cat}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{cat}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>SLA</TableHead>
                  <TableHead className="text-center">Tickets</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {initial
                  .filter((t) => t.category === cat)
                  .map((t) => (
                    <TableRow key={t.id} className={cn(!t.isActive && "opacity-50")}>
                      <TableCell className="font-mono text-xs">{t.code}</TableCell>
                      <TableCell className="font-medium">
                        {t.name}
                        {t.isConfidential && (
                          <Lock className="ml-1.5 inline h-3.5 w-3.5 text-amber-600" />
                        )}
                        {t.requiresAttachment && (
                          <Paperclip className="ml-1.5 inline h-3.5 w-3.5 text-muted-foreground" />
                        )}
                        {!t.isActive && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            (inactive)
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {t.ownerUnitCode}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {t.slaHours % 24 === 0 ? `${t.slaHours / 24}d` : `${t.slaHours}h`}
                      </TableCell>
                      <TableCell className="text-center">{t.requestCount}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(t)}>
                          <Pencil className="mr-1 h-4 w-4" />
                          Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}

      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Edit Request Type" : "Add Request Type"}
            </DialogTitle>
            <DialogDescription>
              The catalog is configuration, not code — e.g. “Migration
              Certificate, owned by Examination, 5-day SLA”.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid grid-cols-[120px_1fr] gap-3">
                <div className="space-y-2">
                  <Label htmlFor="rt-code">Code</Label>
                  <Input
                    id="rt-code"
                    value={form.code}
                    placeholder="BONAFIDE"
                    onChange={(e) =>
                      setForm({ ...form, code: e.target.value.toUpperCase() })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rt-name">Name</Label>
                  <Input
                    id="rt-name"
                    value={form.name}
                    placeholder="Bonafide Certificate"
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="rt-cat">Category</Label>
                  <Input
                    id="rt-cat"
                    value={form.category}
                    placeholder="Documents"
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rt-sla">SLA (hours)</Label>
                  <Input
                    id="rt-sla"
                    value={form.slaHours}
                    placeholder="48"
                    onChange={(e) => setForm({ ...form, slaHours: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Owning unit</Label>
                <Select
                  value={form.ownerUnitId}
                  onValueChange={(v) => setForm({ ...form, ownerUnitId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pick a unit" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Pick a unit…</SelectItem>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="rt-desc">Description (shown to students)</Label>
                <Textarea
                  id="rt-desc"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={form.requiresAttachment}
                    onChange={(e) =>
                      setForm({ ...form, requiresAttachment: e.target.checked })
                    }
                  />
                  Requires at least one attachment
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-amber-600"
                    checked={form.isConfidential}
                    onChange={(e) =>
                      setForm({ ...form, isConfidential: e.target.checked })
                    }
                  />
                  Confidential (ICC / anti-ragging — visible only to the owning
                  committee and the requester)
                </label>
                {isEdit && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    />
                    Active (inactive types are hidden from the student form)
                  </label>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Save changes" : "Create type"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
