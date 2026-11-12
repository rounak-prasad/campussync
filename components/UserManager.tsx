"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, Pencil, Plus, Trash2, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { cn, roleLabel } from "@/lib/utils";
import { GLOBAL_ROLES, UNIT_ROLES, UNIT_ROLE_LABEL } from "@/types";
import type { GlobalRole, UnitRole } from "@/types";

interface MembershipDraft {
  unitId: string;
  role: UnitRole;
  title: string;
}

interface StudentProfileDraft {
  rollNo: string;
  branchUnitId: string;
  batchYear: string;
  currentSemester: string;
  section: string;
  isHosteller: boolean;
  homeState: string;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: GlobalRole;
  memberships: {
    unitId: string;
    unitName: string;
    unitCode: string;
    role: UnitRole;
    title: string | null;
  }[];
  studentProfile: {
    rollNo: string;
    branchUnitId: string;
    branchName: string;
    batchYear: number;
    currentSemester: number;
    section: string | null;
    isHosteller: boolean;
    homeState: string | null;
  } | null;
}

interface UnitOpt {
  id: string;
  name: string;
  code: string;
  type: string;
}

const NONE = "NONE";

const emptyProfile: StudentProfileDraft = {
  rollNo: "",
  branchUnitId: NONE,
  batchYear: "",
  currentSemester: "",
  section: "",
  isHosteller: false,
  homeState: "",
};

function roleBadgeClass(role: GlobalRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900";
    case "LEADERSHIP":
      return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-900";
    case "STAFF":
      return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

/** STAFF and LEADERSHIP users can hold unit memberships; students get a profile. */
function holdsMemberships(role: GlobalRole) {
  return role === "STAFF" || role === "LEADERSHIP";
}

function MembershipEditor({
  drafts,
  setDrafts,
  units,
}: {
  drafts: MembershipDraft[];
  setDrafts: React.Dispatch<React.SetStateAction<MembershipDraft[]>>;
  units: UnitOpt[];
}) {
  const [unitId, setUnitId] = React.useState<string>(NONE);
  const [role, setRole] = React.useState<UnitRole>("STAFF");
  const [title, setTitle] = React.useState("");

  const available = units.filter((u) => !drafts.some((d) => d.unitId === u.id));

  const add = () => {
    if (unitId === NONE) return;
    setDrafts((prev) => [...prev, { unitId, role, title: title.trim() }]);
    setUnitId(NONE);
    setRole("STAFF");
    setTitle("");
  };

  const nameOf = (id: string) => {
    const u = units.find((x) => x.id === id);
    return u ? `${u.code} — ${u.name}` : id;
  };

  return (
    <div className="space-y-2">
      <Label>Unit memberships</Label>
      <p className="text-xs text-muted-foreground">
        A person can belong to several units — e.g. Staff in their branch and
        Member of the Grievance Cell.
      </p>
      {drafts.length > 0 && (
        <ul className="space-y-1.5">
          {drafts.map((d, i) => (
            <li
              key={d.unitId}
              className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-sm"
            >
              <span className="min-w-0 truncate">
                <span className="font-medium">{nameOf(d.unitId)}</span>{" "}
                <span className="text-muted-foreground">
                  · {UNIT_ROLE_LABEL[d.role]}
                  {d.title ? ` · ${d.title}` : ""}
                </span>
              </span>
              <button
                type="button"
                className="shrink-0 text-muted-foreground transition-colors hover:text-red-600"
                onClick={() => setDrafts((prev) => prev.filter((_, j) => j !== i))}
                aria-label="Remove membership"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
        <Select value={unitId} onValueChange={setUnitId}>
          <SelectTrigger>
            <SelectValue placeholder="Pick a unit" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Pick a unit…</SelectItem>
            {available.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.code} — {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={role} onValueChange={(v) => setRole(v as UnitRole)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UNIT_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {UNIT_ROLE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder='Designation (optional), e.g. "Controller of Examinations"'
        />
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add
        </Button>
      </div>
    </div>
  );
}

function StudentProfileEditor({
  profile,
  setProfile,
  branches,
}: {
  profile: StudentProfileDraft;
  setProfile: React.Dispatch<React.SetStateAction<StudentProfileDraft>>;
  branches: UnitOpt[];
}) {
  return (
    <div className="space-y-3 rounded-md border p-3">
      <Label>Student profile</Label>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="sp-roll" className="text-xs">
            Roll number
          </Label>
          <Input
            id="sp-roll"
            value={profile.rollNo}
            onChange={(e) => setProfile({ ...profile, rollNo: e.target.value })}
            placeholder="CSE2023001"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Branch (academic unit)</Label>
          <Select
            value={profile.branchUnitId}
            onValueChange={(v) => setProfile({ ...profile, branchUnitId: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Branch" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Pick a branch…</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="sp-batch" className="text-xs">
            Batch year
          </Label>
          <Input
            id="sp-batch"
            value={profile.batchYear}
            onChange={(e) => setProfile({ ...profile, batchYear: e.target.value })}
            placeholder="2023"
            maxLength={4}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Semester</Label>
          <Select
            value={profile.currentSemester || NONE}
            onValueChange={(v) =>
              setProfile({ ...profile, currentSemester: v === NONE ? "" : v })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="Sem" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>—</SelectItem>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => (
                <SelectItem key={s} value={String(s)}>
                  Sem {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-section" className="text-xs">
            Section
          </Label>
          <Input
            id="sp-section"
            value={profile.section}
            onChange={(e) =>
              setProfile({ ...profile, section: e.target.value.toUpperCase() })
            }
            placeholder="A"
            maxLength={10}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="sp-state" className="text-xs">
            Home state (optional)
          </Label>
          <Input
            id="sp-state"
            value={profile.homeState}
            onChange={(e) => setProfile({ ...profile, homeState: e.target.value })}
            placeholder="Assam"
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={profile.isHosteller}
            onChange={(e) =>
              setProfile({ ...profile, isHosteller: e.target.checked })
            }
          />
          Hosteller
        </label>
      </div>
    </div>
  );
}

export function UserManager({
  initial,
  units,
}: {
  initial: UserRow[];
  units: UnitOpt[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const branches = units.filter((u) => u.type === "ACADEMIC");

  // ----- Create -----
  const [createOpen, setCreateOpen] = React.useState(false);
  const [cName, setCName] = React.useState("");
  const [cEmail, setCEmail] = React.useState("");
  const [cRole, setCRole] = React.useState<GlobalRole>("STAFF");
  const [cMemberships, setCMemberships] = React.useState<MembershipDraft[]>([]);
  const [cProfile, setCProfile] = React.useState<StudentProfileDraft>(emptyProfile);
  const [tempPassword, setTempPassword] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // ----- Edit -----
  const [editUser, setEditUser] = React.useState<UserRow | null>(null);
  const [eRole, setERole] = React.useState<GlobalRole>("STAFF");
  const [eMemberships, setEMemberships] = React.useState<MembershipDraft[]>([]);
  const [eProfile, setEProfile] = React.useState<StudentProfileDraft>(emptyProfile);

  const resetCreate = () => {
    setCName("");
    setCEmail("");
    setCRole("STAFF");
    setCMemberships([]);
    setCProfile(emptyProfile);
    setTempPassword(null);
    setCopied(false);
  };

  const profilePayload = (p: StudentProfileDraft) =>
    p.rollNo.trim() && p.branchUnitId !== NONE
      ? {
          rollNo: p.rollNo.trim(),
          branchUnitId: p.branchUnitId,
          batchYear: Number(p.batchYear),
          currentSemester: Number(p.currentSemester),
          section: p.section.trim() || null,
          isHosteller: p.isHosteller,
          homeState: p.homeState.trim() || null,
        }
      : undefined;

  const submitCreate = async () => {
    if (!cName.trim() || !cEmail.trim()) {
      toast({ title: "Name and email are required", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cName,
          email: cEmail,
          role: cRole,
          memberships: holdsMemberships(cRole) ? cMemberships : [],
          studentProfile: cRole === "STUDENT" ? profilePayload(cProfile) : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to create user");
      setTempPassword(data.tempPassword as string);
      toast({ title: "User created" });
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not create user",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const copyPassword = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable; user can select manually */
    }
  };

  const openEdit = (u: UserRow) => {
    setEditUser(u);
    setERole(u.role);
    setEMemberships(
      u.memberships.map((m) => ({
        unitId: m.unitId,
        role: m.role,
        title: m.title ?? "",
      }))
    );
    setEProfile(
      u.studentProfile
        ? {
            rollNo: u.studentProfile.rollNo,
            branchUnitId: u.studentProfile.branchUnitId,
            batchYear: String(u.studentProfile.batchYear),
            currentSemester: String(u.studentProfile.currentSemester),
            section: u.studentProfile.section ?? "",
            isHosteller: u.studentProfile.isHosteller,
            homeState: u.studentProfile.homeState ?? "",
          }
        : emptyProfile
    );
  };

  const submitEdit = async () => {
    if (!editUser) return;
    setBusy(true);
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editUser.id,
          role: eRole,
          memberships: holdsMemberships(eRole) ? eMemberships : [],
          studentProfile: eRole === "STUDENT" ? profilePayload(eProfile) : undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update user");
      }
      toast({ title: "User updated" });
      setEditUser(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not update user",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const membershipSummary = (u: UserRow) => {
    if (u.role === "STUDENT") {
      return u.studentProfile
        ? `${u.studentProfile.branchName} · Sem ${u.studentProfile.currentSemester}${
            u.studentProfile.section ? ` · Sec ${u.studentProfile.section}` : ""
          } · ${u.studentProfile.rollNo}`
        : "—";
    }
    if (u.memberships.length === 0) return "—";
    return u.memberships
      .map(
        (m) =>
          `${m.unitCode} (${UNIT_ROLE_LABEL[m.role]}${m.title ? ` · ${m.title}` : ""})`
      )
      .join(", ");
  };

  return (
    <>
      <div className="flex justify-end">
        <Button
          onClick={() => {
            resetCreate();
            setCreateOpen(true);
          }}
        >
          <UserPlus className="mr-2 h-4 w-4" />
          Create User
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Units / Profile</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {initial.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {u.email}
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        roleBadgeClass(u.role)
                      )}
                    >
                      {roleLabel(u.role)}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[320px] truncate text-muted-foreground">
                    {membershipSummary(u)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(u)}>
                      <Pencil className="mr-2 h-4 w-4" />
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o);
          if (!o) resetCreate();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {tempPassword ? (
            <>
              <DialogHeader>
                <DialogTitle>User created</DialogTitle>
                <DialogDescription>
                  Copy this temporary password now — it won&apos;t be shown
                  again. Share it with the user so they can sign in.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label>Temporary password</Label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={tempPassword}
                    className="font-mono"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={copyPassword}
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-green-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => {
                    setCreateOpen(false);
                    resetCreate();
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Create User</DialogTitle>
                <DialogDescription>
                  A temporary password is generated automatically.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="u-name">Name</Label>
                  <Input
                    id="u-name"
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="u-email">Email</Label>
                  <Input
                    id="u-email"
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Global role</Label>
                  <Select
                    value={cRole}
                    onValueChange={(v) => setCRole(v as GlobalRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GLOBAL_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {roleLabel(r)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Fine-grained authority (Head, Deputy, Staff, Member) comes
                    from unit memberships below.
                  </p>
                </div>
                {holdsMemberships(cRole) && (
                  <MembershipEditor
                    drafts={cMemberships}
                    setDrafts={setCMemberships}
                    units={units}
                  />
                )}
                {cRole === "STUDENT" && (
                  <StudentProfileEditor
                    profile={cProfile}
                    setProfile={setCProfile}
                    branches={branches}
                  />
                )}
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                  disabled={busy}
                >
                  Cancel
                </Button>
                <Button onClick={submitCreate} disabled={busy}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create user
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={editUser !== null} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>
              {editUser?.name} · {editUser?.email}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Global role</Label>
              <Select value={eRole} onValueChange={(v) => setERole(v as GlobalRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GLOBAL_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {roleLabel(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {holdsMemberships(eRole) && (
              <MembershipEditor
                drafts={eMemberships}
                setDrafts={setEMemberships}
                units={units}
              />
            )}
            {eRole === "STUDENT" && (
              <StudentProfileEditor
                profile={eProfile}
                setProfile={setEProfile}
                branches={branches}
              />
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditUser(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={submitEdit} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
