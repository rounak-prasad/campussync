"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  FileSignature,
  Loader2,
  Printer,
  QrCode,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { computeDofpRoutingPlan } from "@/lib/algorithms/governance-workflow";

interface FileStepView {
  id: string;
  stepOrder: number;
  unitId: string;
  unitCode: string;
  unitName: string;
  deskLabel: string;
  status: string;
  actedByName: string | null;
  remarks: string | null;
  signatureStamp: string | null;
  actedAt: string | null;
}

interface OfficialFileView {
  id: string;
  fileNo: string;
  title: string;
  category: string;
  subject: string;
  noteBody: string;
  amountInr: number | null;
  dofpTier?: string;
  autoRoutedReason?: string | null;
  isDelegatedStep?: boolean;
  originUnit: { id: string; code: string; name: string };
  raisedByName: string;
  priority: string;
  status: string;
  currentStepOrder: number;
  qrVerifyCode: string;
  finalSanctionNo: string | null;
  completedAt: string | null;
  createdAt: string;
  canSignActive: boolean;
  canResubmit: boolean;
  steps: FileStepView[];
}

interface UnitOpt {
  id: string;
  code: string;
  name: string;
  type: string;
}

const FILE_TEMPLATES = [
  {
    id: "tpl-event",
    label: "1. Hackathon / Workshop Budget",
    category: "EVENT_PROPOSAL",
    title: "Department Technical Symposium & Industry Workshop — Budget & Hall Sanction",
    subject: "Administrative & financial approval of ₹35,000 for 2-day Department Workshop",
    amountInr: "35000",
    noteBody:
      "1. Proposal: Organizing a 2-day hands-on workshop for 180 students.\n2. Budget Breakdown: Speaker travel/honorarium (₹15,000), student lab kits & hospitality (₹20,000).\n3. Routing: Submitted for Finance concurrence (ACCT) and Registrar final administrative order (REG).",
    steps: [
      { unitCode: "ACCT", deskLabel: "Finance & Budget Concurrence (ACCT)" },
      { unitCode: "REG", deskLabel: "Registrar Administrative Sanction (REG)" },
    ],
  },
  {
    id: "tpl-lab",
    label: "2. Lab Equipment Purchase",
    category: "LAB_PROCUREMENT",
    title: "Urgent Lab Consumables & IoT Microcontroller Kit Procurement",
    subject: "Purchase sanction for 25 Raspberry Pi / FPGA kits for Odd Semester Practical Labs",
    amountInr: "82000",
    noteBody:
      "1. Requirement: Additional batch enrollment requires 25 embedded kits in Lab 2.\n2. Three vendor quotations verified by Departmental Purchase Committee.\n3. Submitted to Accounts (ACCT) for budget head verification and Registrar (REG) for purchase order release.",
    steps: [
      { unitCode: "ACCT", deskLabel: "Accounts Budget Head Verification (ACCT)" },
      { unitCode: "REG", deskLabel: "Registrar Purchase Order Sign-Off (REG)" },
    ],
  },
  {
    id: "tpl-guest",
    label: "3. Visiting Faculty Honorarium",
    category: "ACADEMIC_MEMO",
    title: "Expert Lecture Series Honorarium & IQAC Quality Record",
    subject: "Release of ₹7,500 honorarium to Industry Expert Speaker & IQAC Criterion-3 indexing",
    amountInr: "7500",
    noteBody:
      "1. Session delivered to 5th Semester cohort (142 students attended; feedback 4.8/5).\n2. Attendance & geotagged photos uploaded to Classroom.\n3. Routed to IQAC for NAAC indexing and Accounts (ACCT) for NEFT release.",
    steps: [
      { unitCode: "IQAC", deskLabel: "IQAC Criterion-3 Verification (IQAC)" },
      { unitCode: "ACCT", deskLabel: "Accounts NEFT Honorarium Release (ACCT)" },
    ],
  },
  {
    id: "tpl-syllabus",
    label: "4. Board of Studies / Academic Memo",
    category: "ACADEMIC_MEMO",
    title: "Addition of GenAI & Cloud Native Elective in 6th Semester Basket",
    subject: "Approval of BoS minutes for new open elective syllabus",
    amountInr: "",
    noteBody:
      "1. Board of Studies (BoS) met and recommended adding 'Applied Generative AI' (3 Credits).\n2. Course outcomes (CO1–CO4) mapped for NBA/OBE compliance.\n3. Routed to IQAC, Examination Cell (EXAM) for subject code allotment, and Registrar (REG).",
    steps: [
      { unitCode: "IQAC", deskLabel: "IQAC OBE Syllabus Audit (IQAC)" },
      { unitCode: "EXAM", deskLabel: "CoE Subject Code Registration (EXAM)" },
      { unitCode: "REG", deskLabel: "Registrar Academic Council Notification (REG)" },
    ],
  },
];

export function OfficialFileHub({ initialOpenId }: { initialOpenId?: string | null }) {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [files, setFiles] = React.useState<OfficialFileView[]>([]);
  const [units, setUnits] = React.useState<UnitOpt[]>([]);
  const [tab, setTab] = React.useState<"MY_DESK" | "ALL" | "NEW">("MY_DESK");
  const [remarksMap, setRemarksMap] = React.useState<Record<string, string>>({});
  const [printFile, setPrintFile] = React.useState<OfficialFileView | null>(null);

  // New Green-Sheet Form State
  const [title, setTitle] = React.useState(FILE_TEMPLATES[0].title);
  const [category, setCategory] = React.useState(FILE_TEMPLATES[0].category);
  const [subject, setSubject] = React.useState(FILE_TEMPLATES[0].subject);
  const [amountInr, setAmountInr] = React.useState(FILE_TEMPLATES[0].amountInr);
  const [priority, setPriority] = React.useState<"NORMAL" | "URGENT">("NORMAL");
  const [noteBody, setNoteBody] = React.useState(FILE_TEMPLATES[0].noteBody);
  const [routeSteps, setRouteSteps] = React.useState<
    { unitCode: string; deskLabel: string }[]
  >(FILE_TEMPLATES[0].steps);

  const loadFiles = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/files");
      if (!res.ok) return;
      const data = await res.json();
      const loaded: OfficialFileView[] = data.files || [];
      setFiles(loaded);
      setUnits(data.units || []);
      if (initialOpenId) {
        const match = loaded.find((f) => f.id === initialOpenId);
        if (match && !match.canSignActive) setTab("ALL");
      } else if (loaded.filter((f) => f.canSignActive || f.canResubmit).length === 0) {
        setTab("ALL");
      }
    } finally {
      setLoading(false);
    }
  }, [initialOpenId]);

  React.useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const applyTemplate = (tpl: (typeof FILE_TEMPLATES)[number]) => {
    setTitle(tpl.title);
    setCategory(tpl.category);
    setSubject(tpl.subject);
    setAmountInr(tpl.amountInr);
    setNoteBody(tpl.noteBody);
    setRouteSteps([...tpl.steps]);
    toast({
      title: "Template Loaded",
      description: `Pre-filled Green-Sheet note and ${tpl.steps.length}-department routing chain.`,
    });
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !noteBody.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createFile",
          title,
          category,
          subject,
          amountInr,
          priority,
          noteBody,
          steps: routeSteps,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          title: "Could not create file",
          description: data.error || "Check form fields.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: `Green-Sheet ${data.fileNo} Dispatched!`,
        description: "Routed to the first department desk with live notification.",
      });
      await loadFiles();
      setTab("ALL");
    } finally {
      setBusy(false);
    }
  };

  const handleDecide = async (
    fileId: string,
    decision: "APPROVED" | "RETURNED" | "REJECTED"
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "decideStep",
          fileId,
          decision,
          remarks: remarksMap[fileId] || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          title: "Action not allowed",
          description: data.error || "Could not record decision.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title:
          data.status === "APPROVED"
            ? `Final Sanction ${data.finalSanctionNo} Issued!`
            : decision === "APPROVED"
            ? `E-Signed & Forwarded to ${data.nextDesk}`
            : `File ${decision.toLowerCase()}`,
        description: "Digital signature stamp permanently recorded on the Green-Sheet.",
      });
      await loadFiles();
    } finally {
      setBusy(false);
    }
  };

  const handleResubmit = async (fileId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resubmitFile",
          fileId,
          addendum: remarksMap[fileId] || "Clarification added; kindly reconsider.",
        }),
      });
      if (res.ok) {
        toast({ title: "File Resubmitted to Desk" });
        await loadFiles();
      }
    } finally {
      setBusy(false);
    }
  };

  const myDeskFiles = files.filter((f) => f.canSignActive || f.canResubmit);
  const displayed = tab === "MY_DESK" ? myDeskFiles : files;

  const liveDofpPlan = React.useMemo(
    () =>
      computeDofpRoutingPlan({
        category,
        amountInr: amountInr ? Number(amountInr) : 0,
        availableUnitCodes:
          units.length > 0
            ? new Set(units.map((u) => u.code.toUpperCase()))
            : undefined,
      }),
    [category, amountInr, units]
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-950 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300">
              <FileSignature className="h-3.5 w-3.5" />
              Paperless University Green-Sheet &amp; E-File Movement
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Multi-Department Note-Sheets, E-Signatures &amp; Instant Sanction Orders
            </h1>
            <p className="max-w-3xl text-xs text-slate-300 sm:text-sm">
              No physical files lost on desks or PDF attachments buried in WhatsApp. Draft with 1-click university templates, route across HoD → IQAC → Accounts → Registrar, e-sign in seconds, and print QR-verified Sanction Orders.
            </p>
          </div>
          <Button
            onClick={() => setTab("NEW")}
            className="bg-emerald-500 font-bold text-slate-950 hover:bg-emerald-400"
          >
            <FilePlus2 className="mr-1.5 h-4 w-4" />
            Initiate New Green-Sheet File
          </Button>
        </div>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Awaiting My Desk E-Sign
            </div>
            <div className="mt-0.5 text-2xl font-bold text-amber-300">
              {myDeskFiles.length}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Files in Transit
            </div>
            <div className="mt-0.5 text-2xl font-bold text-sky-300">
              {files.filter((f) => f.status === "IN_REVIEW").length}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Sanctioned Orders
            </div>
            <div className="mt-0.5 text-2xl font-bold text-emerald-300">
              {files.filter((f) => f.status === "APPROVED").length}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="text-[11px] uppercase text-slate-300">
              Total Sanctioned Value
            </div>
            <div className="mt-0.5 text-2xl font-bold text-white">
              ₹
              {files
                .reduce((acc, f) => acc + (f.amountInr || 0), 0)
                .toLocaleString("en-IN")}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <button
          type="button"
          onClick={() => setTab("MY_DESK")}
          className={`rounded-lg px-4 py-2 text-xs font-semibold sm:text-sm ${
            tab === "MY_DESK"
              ? "bg-emerald-600 text-white"
              : "border bg-background text-muted-foreground hover:bg-accent"
          }`}
        >
          Awaiting My E-Sign ({myDeskFiles.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("ALL")}
          className={`rounded-lg px-4 py-2 text-xs font-semibold sm:text-sm ${
            tab === "ALL"
              ? "bg-emerald-600 text-white"
              : "border bg-background text-muted-foreground hover:bg-accent"
          }`}
        >
          All University Files ({files.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("NEW")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold sm:text-sm ${
            tab === "NEW"
              ? "bg-indigo-600 text-white"
              : "border bg-background text-muted-foreground hover:bg-accent"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          1-Click Template Composer
        </button>
      </div>

      {/* Composer */}
      {tab === "NEW" ? (
        <Card className="border-emerald-200 dark:border-emerald-900">
          <CardHeader className="border-b bg-emerald-50/40 dark:bg-emerald-950/20">
            <CardTitle className="text-base">
              Compose Official Green-Sheet Note &amp; Routing Chain
            </CardTitle>
            <div className="flex flex-wrap gap-2 pt-2">
              {FILE_TEMPLATES.map((tpl) => (
                <Button
                  key={tpl.id}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => applyTemplate(tpl)}
                  className="h-8 text-xs"
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                  {tpl.label}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleCreateFile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Label>File Title *</Label>
                  <Input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Financial Sanction (₹ Optional)</Label>
                  <Input
                    type="number"
                    placeholder="e.g. 45000"
                    value={amountInr}
                    onChange={(e) => setAmountInr(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Label>Official Subject Line</Label>
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Urgency</Label>
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value === "URGENT" ? "URGENT" : "NORMAL")
                    }
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="NORMAL">Routine Movement</option>
                    <option value="URGENT">Urgent / Time-Bound</option>
                  </select>
                </div>
              </div>

              <div>
                <Label>Green-Sheet Note Paragraphs *</Label>
                <Textarea
                  rows={5}
                  required
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>

              <div className="rounded-xl border border-indigo-300/70 bg-indigo-50/50 p-3.5 text-xs dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-indigo-900 dark:text-indigo-200">
                      ⚖️ Statutory DoFP / GFR Auto-Routing Engine:{" "}
                    </span>
                    <Badge className="ml-1 bg-indigo-600 text-[10px] text-white">
                      {liveDofpPlan.tierTitle}
                    </Badge>
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      {liveDofpPlan.gfrRuleCitation} → Recommended Chain:{" "}
                      <strong>
                        {liveDofpPlan.recommendedSteps
                          .map((s) => s.unitCode)
                          .join(" → ")}
                      </strong>{" "}
                      (Mandatory Finance/Registrar desks are enforced automatically).
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setRouteSteps(
                        liveDofpPlan.recommendedSteps.map((s) => ({
                          unitCode: s.unitCode,
                          deskLabel: s.deskLabel,
                        }))
                      )
                    }
                    className="h-8 text-xs font-bold"
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
                    Apply Statutory DoFP Chain
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="font-bold">
                    Sequential Department Sign-Off Chain ({routeSteps.length} Desks)
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setRouteSteps((prev) => [
                        ...prev,
                        { unitCode: "REG", deskLabel: "Additional Sign-Off" },
                      ])
                    }
                  >
                    + Add Approving Desk
                  </Button>
                </div>
                <div className="space-y-2">
                  {routeSteps.map((st, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 sm:grid-cols-12 items-center"
                    >
                      <div className="sm:col-span-1 text-xs font-bold text-muted-foreground">
                        Desk #{idx + 1}
                      </div>
                      <div className="sm:col-span-4">
                        <select
                          value={st.unitCode}
                          onChange={(e) => {
                            const code = e.target.value;
                            const u = units.find((x) => x.code === code);
                            setRouteSteps((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      unitCode: code,
                                      deskLabel: `${u?.name || code} Sign-Off (${code})`,
                                    }
                                  : row
                              )
                            );
                          }}
                          className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                        >
                          {units.map((u) => (
                            <option key={u.id} value={u.code}>
                              {u.code} — {u.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-6">
                        <Input
                          value={st.deskLabel}
                          onChange={(e) =>
                            setRouteSteps((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, deskLabel: e.target.value } : row
                              )
                            )
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        {routeSteps.length > 1 && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() =>
                              setRouteSteps((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                disabled={busy}
                className="bg-emerald-600 font-bold text-white hover:bg-emerald-700"
              >
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Dispatch Official Green-Sheet File →
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : loading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading university files...
        </div>
      ) : displayed.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {tab === "MY_DESK"
              ? "Zero files waiting on your desk! Switch to 'All University Files' to view active movements."
              : "No official files created yet."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {displayed.map((file) => (
            <Card
              key={file.id}
              className="overflow-hidden border-emerald-200/70 dark:border-emerald-900/50"
            >
              <div className="border-b bg-emerald-50/40 p-4 dark:bg-emerald-950/20">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono font-bold">
                        {file.fileNo}
                      </Badge>
                      <Badge className="bg-slate-800 text-white">
                        Origin: {file.originUnit.code}
                      </Badge>
                      {file.amountInr && (
                        <Badge className="bg-emerald-700 text-white">
                          Sanction: ₹{file.amountInr.toLocaleString("en-IN")}
                        </Badge>
                      )}
                      {file.dofpTier && (
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {file.dofpTier.replace(/_/g, " ")}
                        </Badge>
                      )}
                      {file.isDelegatedStep && (
                        <Badge className="bg-purple-600 text-white">
                          Acting Charge Desk
                        </Badge>
                      )}
                      {file.priority === "URGENT" && (
                        <Badge variant="destructive">URGENT</Badge>
                      )}
                      <Badge
                        className={
                          file.status === "APPROVED"
                            ? "bg-emerald-600 text-white"
                            : file.status === "RETURNED"
                            ? "bg-amber-500 text-slate-950"
                            : file.status === "REJECTED"
                            ? "bg-rose-600 text-white"
                            : "bg-indigo-600 text-white"
                        }
                      >
                        {file.status === "APPROVED"
                          ? `SANCTIONED (${file.finalSanctionNo})`
                          : file.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <h3 className="text-base font-bold">{file.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      Subject: {file.subject} · Initiated by{" "}
                      <strong>{file.raisedByName}</strong>
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPrintFile(file)}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Green-Sheet Print / QR Order
                  </Button>
                </div>
              </div>

              <CardContent className="space-y-4 p-4">
                <pre className="whitespace-pre-wrap rounded-lg border border-emerald-200/70 bg-emerald-50/30 p-3 font-sans text-xs leading-relaxed dark:border-emerald-900/40 dark:bg-emerald-950/10">
                  {file.noteBody}
                </pre>

                {/* Multi-Department Stepper */}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {file.steps.map((s) => {
                    const isDone = s.status === "APPROVED";
                    const isPending = s.status === "PENDING";
                    const isReturned =
                      s.status === "RETURNED" || s.status === "REJECTED";
                    return (
                      <div
                        key={s.id}
                        className={`rounded-xl border p-3 text-xs ${
                          isDone
                            ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30"
                            : isPending
                            ? "border-indigo-400 bg-indigo-50/70 ring-1 ring-indigo-400/50 dark:border-indigo-800 dark:bg-indigo-950/40"
                            : isReturned
                            ? "border-amber-300 bg-amber-50/70 dark:bg-amber-950/30"
                            : "bg-muted/20 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span>{s.deskLabel}</span>
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : isPending ? (
                            <Clock className="h-4 w-4 text-indigo-600" />
                          ) : isReturned ? (
                            <XCircle className="h-4 w-4 text-amber-600" />
                          ) : null}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold">
                          Desk: {s.unitCode} · {s.status}
                        </div>
                        {s.remarks && (
                          <div className="mt-1 italic text-muted-foreground">
                            &ldquo;{s.remarks}&rdquo;
                          </div>
                        )}
                        {s.signatureStamp && (
                          <div className="mt-1.5 rounded bg-background/80 px-2 py-1 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {s.signatureStamp}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Inline E-Sign Bar */}
                {file.canSignActive && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-300 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/30">
                    <Input
                      placeholder="Optional concurrence note / budget head remark..."
                      value={remarksMap[file.id] || ""}
                      onChange={(e) =>
                        setRemarksMap((prev) => ({
                          ...prev,
                          [file.id]: e.target.value,
                        }))
                      }
                      className="h-9 flex-1 min-w-[220px] bg-background text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => handleDecide(file.id, "APPROVED")}
                      className="bg-emerald-600 font-bold text-white hover:bg-emerald-700"
                    >
                      <FileCheck2 className="mr-1.5 h-4 w-4" />
                      1-Click E-Sign &amp; Forward
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handleDecide(file.id, "RETURNED")}
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Return for Clarification
                    </Button>
                  </div>
                )}

                {file.canResubmit && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50/50 p-3 dark:bg-amber-950/30">
                    <Input
                      placeholder="Add clarification response to resubmit to desk..."
                      value={remarksMap[file.id] || ""}
                      onChange={(e) =>
                        setRemarksMap((prev) => ({
                          ...prev,
                          [file.id]: e.target.value,
                        }))
                      }
                      className="h-9 flex-1 bg-background text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => handleResubmit(file.id)}
                      className="bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
                    >
                      Resubmit File to Desk →
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Official Printable Green-Sheet Modal */}
      {printFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border-2 border-emerald-700 bg-emerald-50 p-6 text-slate-900 shadow-2xl">
            <div className="flex items-start justify-between border-b-2 border-emerald-800 pb-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-900">
                  Official University Green-Sheet Note &amp; Sanction Record
                </div>
                <h2 className="mt-1 text-lg font-extrabold">
                  {printFile.fileNo}{" "}
                  {printFile.finalSanctionNo
                    ? `· ${printFile.finalSanctionNo}`
                    : ""}
                </h2>
                <div className="text-xs text-slate-700">
                  Originating Unit: {printFile.originUnit.name} (
                  {printFile.originUnit.code})
                </div>
              </div>
              <div className="text-right font-mono text-[10px]">
                <div className="inline-flex items-center gap-1 rounded border border-emerald-800 bg-white px-2 py-1 font-bold">
                  <QrCode className="h-3.5 w-3.5" />
                  {printFile.qrVerifyCode}
                </div>
              </div>
            </div>

            <div className="my-4 space-y-2 text-xs">
              <div>
                <strong>Subject:</strong> {printFile.subject}
              </div>
              {printFile.amountInr && (
                <div>
                  <strong>Financial Sanction:</strong> ₹
                  {printFile.amountInr.toLocaleString("en-IN")}
                </div>
              )}
              <div className="rounded border border-emerald-700/40 bg-white/80 p-3 whitespace-pre-wrap leading-relaxed">
                {printFile.noteBody}
              </div>
            </div>

            <div className="space-y-2 border-t border-emerald-800/40 pt-3">
              <div className="text-xs font-bold uppercase text-emerald-950">
                Chain of Digital Endorsements &amp; Signatures
              </div>
              {printFile.steps.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded border border-emerald-700/30 bg-white/90 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold">{s.deskLabel}</div>
                    <div className="text-[11px] text-slate-600">
                      {s.remarks || "Pending sign-off"}
                    </div>
                  </div>
                  <div className="font-mono text-[10px] font-bold text-emerald-800">
                    {s.signatureStamp || s.status}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2 print:hidden">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPrintFile(null)}
              >
                Close
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <Printer className="mr-1.5 h-4 w-4" />
                Print / Save PDF
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
