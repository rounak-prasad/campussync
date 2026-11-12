"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GitBranch, Loader2, Pencil, Plus, Trash2 } from "lucide-react";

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
import { UNIT_TYPES, UNIT_TYPE_LABEL } from "@/types";
import type { UnitType } from "@/types";

export interface UnitDependencyRow {
  id: string;
  prerequisiteId: string;
  prerequisiteName: string;
  prerequisiteCode: string;
  type: string;
  note: string | null;
}

export interface UnitRow {
  id: string;
  name: string;
  code: string;
  type: UnitType;
  parentId: string | null;
  parentName: string | null;
  description: string | null;
  location: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  memberCount: number;
  studentCount: number;
  dependsOn: UnitDependencyRow[];
}

type FormState = {
  id: string;
  name: string;
  code: string;
  type: UnitType;
  parentId: string;
  description: string;
  location: string;
  phone: string;
  email: string;
  isActive: boolean;
};

const NONE = "NONE";

const emptyForm: FormState = {
  id: "",
  name: "",
  code: "",
  type: "ADMIN_OFFICE",
  parentId: NONE,
  description: "",
  location: "",
  phone: "",
  email: "",
  isActive: true,
};

const TYPE_BADGE: Record<UnitType, string> = {
  ACADEMIC:
    "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900",
  ADMIN_OFFICE:
    "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900",
  SUPPORT_SERVICE:
    "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900",
  STATUTORY_COMMITTEE:
    "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
};

export function UnitManager({ initial }: { initial: UnitRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = React.useState<FormState | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Dependency editor state
  const [depUnit, setDepUnit] = React.useState<UnitRow | null>(null);
  const [depPrereq, setDepPrereq] = React.useState<string>(NONE);
  const [depNote, setDepNote] = React.useState("");
  const [depBusy, setDepBusy] = React.useState(false);

  const isEdit = Boolean(form?.id);

  const openCreate = () => setForm({ ...emptyForm });
  const openEdit = (u: UnitRow) =>
    setForm({
      id: u.id,
      name: u.name,
      code: u.code,
      type: u.type,
      parentId: u.parentId ?? NONE,
      description: u.description ?? "",
      location: u.location ?? "",
      phone: u.phone ?? "",
      email: u.email ?? "",
      isActive: u.isActive,
    });

  const save = async () => {
    if (!form) return;
    if (!form.name.trim() || !form.code.trim()) {
      toast({ title: "Name and code are required", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/units", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          parentId: form.parentId === NONE ? null : form.parentId,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Request failed");
      }
      toast({ title: isEdit ? "Unit updated" : "Unit created" });
      setForm(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not save unit",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const addDependency = async () => {
    if (!depUnit || depPrereq === NONE) {
      toast({ title: "Pick a prerequisite unit", variant: "destructive" });
      return;
    }
    setDepBusy(true);
    try {
      const res = await fetch("/api/units/dependencies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dependentId: depUnit.id,
          prerequisiteId: depPrereq,
          note: depNote.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Request failed");
      }
      toast({ title: "Dependency added" });
      setDepPrereq(NONE);
      setDepNote("");
      setDepUnit(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not add dependency",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setDepBusy(false);
    }
  };

  const removeDependency = async (edgeId: string) => {
    setDepBusy(true);
    try {
      const res = await fetch(`/api/units/dependencies?id=${edgeId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Request failed");
      toast({ title: "Dependency removed" });
      router.refresh();
    } catch {
      toast({ title: "Could not remove dependency", variant: "destructive" });
    } finally {
      setDepBusy(false);
    }
  };

  const groups = UNIT_TYPES.map((t) => ({
    type: t,
    items: initial.filter((u) => u.type === t),
  })).filter((g) => g.items.length > 0);

  const edgeCount = initial.reduce((n, u) => n + u.dependsOn.length, 0);

  return (
    <>
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add Unit
        </Button>
      </div>

      {groups.map((g) => (
        <Card key={g.type}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{UNIT_TYPE_LABEL[g.type]}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Depends on</TableHead>
                  <TableHead className="text-center">Members</TableHead>
                  {g.type === "ACADEMIC" && (
                    <TableHead className="text-center">Students</TableHead>
                  )}
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {g.items.map((u) => (
                  <TableRow key={u.id} className={cn(!u.isActive && "opacity-50")}>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold",
                          TYPE_BADGE[u.type]
                        )}
                      >
                        {u.code}
                      </span>
                    </TableCell>
                    <TableCell className="font-medium">
                      {u.name}
                      {!u.isActive && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          (inactive)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {u.parentName || "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {u.dependsOn.length === 0
                        ? "—"
                        : u.dependsOn.map((d) => d.prerequisiteCode).join(", ")}
                    </TableCell>
                    <TableCell className="text-center">{u.memberCount}</TableCell>
                    {g.type === "ACADEMIC" && (
                      <TableCell className="text-center">
                        {u.studentCount}
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDepUnit(u);
                          setDepPrereq(NONE);
                          setDepNote("");
                        }}
                      >
                        <GitBranch className="mr-1 h-4 w-4" />
                        Deps
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(u)}>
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

      <p className="text-xs text-muted-foreground">
        {initial.length} units · {edgeCount} coordination edge
        {edgeCount === 1 ? "" : "s"} in the dependency graph. Units, memberships
        and edges are configuration — swap them to fit any institution.
      </p>

      {/* Create / edit unit */}
      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit Unit" : "Add Unit"}</DialogTitle>
            <DialogDescription>
              Every coordinating entity — academic branch, office, support
              service or committee — is a unit. Keep contact details current so
              notice alerts reach the right inbox.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <div className="space-y-2">
                  <Label htmlFor="u-name">Name</Label>
                  <Input
                    id="u-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="u-code">Code</Label>
                  <Input
                    id="u-code"
                    value={form.code}
                    placeholder="EXAM"
                    onChange={(e) =>
                      setForm({ ...form, code: e.target.value.toUpperCase() })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Type</Label>
                  <Select
                    value={form.type}
                    onValueChange={(v) => setForm({ ...form, type: v as UnitType })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIT_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {UNIT_TYPE_LABEL[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Parent unit</Label>
                  <Select
                    value={form.parentId}
                    onValueChange={(v) => setForm({ ...form, parentId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="None" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>None (top level)</SelectItem>
                      {initial
                        .filter((u) => u.id !== form.id)
                        .map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.code} — {u.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Escalation walks this chain up to Leadership.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="u-desc">Description</Label>
                <Textarea
                  id="u-desc"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="u-loc">Location</Label>
                  <Input
                    id="u-loc"
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="u-phone">Phone</Label>
                  <Input
                    id="u-phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="u-email">Email</Label>
                <Input
                  id="u-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              {isEdit && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                  />
                  Active (inactive units are hidden from new-notice targeting)
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Save changes" : "Create unit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dependency editor */}
      <Dialog open={depUnit !== null} onOpenChange={(o) => !o && setDepUnit(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GitBranch className="h-5 w-5" />
              Coordination dependencies — {depUnit?.name}
            </DialogTitle>
            <DialogDescription>
              Standing edges: <span className="font-medium">{depUnit?.code}</span>{" "}
              needs these units to act first. The create-notice screen warns when
              a prerequisite isn&apos;t targeted.
            </DialogDescription>
          </DialogHeader>
          {depUnit && (
            <div className="space-y-4">
              {depUnit.dependsOn.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No standing dependencies yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {depUnit.dependsOn.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-start justify-between gap-2 rounded-md border p-2.5 text-sm"
                    >
                      <div>
                        <span className="font-medium">
                          {d.prerequisiteName} ({d.prerequisiteCode})
                        </span>
                        {d.note && (
                          <div className="text-xs text-muted-foreground">
                            {d.note}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:text-red-600"
                        onClick={() => removeDependency(d.id)}
                        disabled={depBusy}
                        aria-label="Remove dependency"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="space-y-2 rounded-md border p-3">
                <Label>Add prerequisite</Label>
                <Select value={depPrereq} onValueChange={setDepPrereq}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pick a unit" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Pick a unit…</SelectItem>
                    {initial
                      .filter(
                        (u) =>
                          u.id !== depUnit.id &&
                          !depUnit.dependsOn.some((d) => d.prerequisiteId === u.id)
                      )
                      .map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.code} — {u.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Input
                  value={depNote}
                  onChange={(e) => setDepNote(e.target.value)}
                  placeholder='Why? e.g. "Hall allocation needs the enrollment list."'
                />
                <Button size="sm" onClick={addDependency} disabled={depBusy}>
                  {depBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Add dependency
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
