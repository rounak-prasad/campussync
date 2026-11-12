"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Cable,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  History,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  AlertTriangle,
} from "lucide-react";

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
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { cn, formatDateTime } from "@/lib/utils";

export type SourceKind =
  | "CSV"
  | "REST_PULL"
  | "WEBHOOK_PUSH"
  | "GOOGLE_SHEET"
  | "GENERIC_ERP";

export type EntityType =
  | "STUDENT"
  | "FEE"
  | "ATTENDANCE"
  | "CALENDAR"
  | "UNIT"
  | "STAFF";

export const SOURCE_KINDS: SourceKind[] = [
  "CSV",
  "GOOGLE_SHEET",
  "REST_PULL",
  "WEBHOOK_PUSH",
  "GENERIC_ERP",
];

export const ENTITY_TYPES: EntityType[] = [
  "STUDENT",
  "FEE",
  "ATTENDANCE",
  "CALENDAR",
  "UNIT",
  "STAFF",
];

export const CSV_TEMPLATES: Record<EntityType, string> = {
  STUDENT:
    "rollNo,name,email,branchCode,batchYear,currentSemester,section,isHosteller,homeState,phone\nCS23001,Aarav Sharma,aarav@campus.edu,CSE,2023,5,A,true,Odisha,+919876543210",
  FEE: "externalId,rollNo,term,amountDue,amountPaid,dueDate,status\nFEE-2026-01,CS23001,Sem-5,45000,20000,2026-11-15,PARTIAL",
  ATTENDANCE:
    "externalId,rollNo,term,percentage\nATT-2026-01,CS23001,Sem-5,71.5",
  CALENDAR:
    "externalId,kind,title,branchCode,semester,startDate,endDate\nCAL-2026-01,EXAM,Mid-Semester Examinations,CSE,5,2026-11-20,2026-11-28",
  UNIT: "code,name,type,parentCode,email\nAI,Artificial Intelligence,ACADEMIC,SOE,ai.hod@campus.edu",
  STAFF:
    "email,name,unitCode,unitRole,title,phone\nai.hod@campus.edu,Dr. Meera Nair,AI,HEAD,HoD - AI,+919876543211",
};

export interface SyncRunRow {
  id: string;
  entityType: string;
  status: string;
  recordsIngested: number;
  startedAt: string;
  finishedAt: string | null;
  errors: string[] | null;
}

export interface IntegrationSourceRow {
  id: string;
  name: string;
  kind: SourceKind;
  isActive: boolean;
  status: string;
  lastSyncedAt: string | null;
  createdAt: string;
  config: {
    endpoint?: string;
    sinceParam?: string;
    syncEntities?: string[];
    fieldMappings?: Record<string, Record<string, string>>;
  };
  latestRun: {
    status: string;
    entityType: string;
    recordsIngested: number;
    finishedAt: string | null;
  } | null;
  refsCount: number;
  runsCount: number;
}

export interface OperationalStats {
  students: number;
  fees: number;
  attendance: number;
  calendar: number;
}

export function IntegrationsManager({
  sources,
  stats,
  canManage,
}: {
  sources: IntegrationSourceRow[];
  stats: OperationalStats;
  canManage: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  // Add source dialog state
  const [addOpen, setAddOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<SourceKind>("CSV");
  const [endpoint, setEndpoint] = React.useState("");
  const [sinceParam, setSinceParam] = React.useState("");
  const [syncEntities, setSyncEntities] = React.useState<EntityType[]>([
    "STUDENT",
    "FEE",
    "ATTENDANCE",
  ]);
  const [fieldMappingsJson, setFieldMappingsJson] = React.useState("");
  const [createdSecret, setCreatedSecret] = React.useState<{
    sourceId: string;
    secret: string;
  } | null>(null);

  // Trigger sync / CSV upload dialog state
  const [syncTarget, setSyncTarget] = React.useState<IntegrationSourceRow | null>(
    null
  );
  const [syncEntity, setSyncEntity] = React.useState<EntityType>("STUDENT");
  const [csvText, setCsvText] = React.useState("");

  // Observability / run history dialog state
  const [historySource, setHistorySource] =
    React.useState<IntegrationSourceRow | null>(null);
  const [runs, setRuns] = React.useState<SyncRunRow[]>([]);
  const [runsLoading, setRunsLoading] = React.useState(false);

  const toggleSyncEntity = (e: EntityType) => {
    setSyncEntities((prev) =>
      prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e]
    );
  };

  const createSource = async () => {
    if (!name.trim()) {
      toast({ title: "Source name is required", variant: "destructive" });
      return;
    }
    let parsedMappings: Record<string, unknown> | undefined;
    if (fieldMappingsJson.trim()) {
      try {
        parsedMappings = JSON.parse(fieldMappingsJson);
      } catch {
        toast({
          title: "Invalid JSON in field mappings",
          variant: "destructive",
        });
        return;
      }
    }

    setBusy(true);
    try {
      const config: Record<string, unknown> = {};
      if (endpoint.trim()) config.endpoint = endpoint.trim();
      if (sinceParam.trim()) config.sinceParam = sinceParam.trim();
      if (kind === "REST_PULL" || kind === "GOOGLE_SHEET") {
        config.syncEntities = syncEntities;
      }
      if (parsedMappings) config.fieldMappings = parsedMappings;

      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          kind,
          config,
          generateWebhookSecret: kind === "WEBHOOK_PUSH" || kind === "GENERIC_ERP",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create source");

      toast({ title: "Integration source created" });
      setAddOpen(false);
      setName("");
      setEndpoint("");
      setSinceParam("");
      setFieldMappingsJson("");
      if (data.webhookSecret) {
        setCreatedSecret({ sourceId: data.id, secret: data.webhookSecret });
      }
      router.refresh();
    } catch (err) {
      toast({
        title: "Failed to create source",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const triggerSync = async () => {
    if (!syncTarget) return;
    const isPush =
      syncTarget.kind === "CSV" ||
      syncTarget.kind === "WEBHOOK_PUSH" ||
      syncTarget.kind === "GENERIC_ERP";

    if (isPush && !csvText.trim()) {
      toast({
        title: "Paste CSV rows or load a template first",
        variant: "destructive",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/integrations/${syncTarget.id}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: syncEntity,
          ...(isPush ? { csv: csvText.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Sync failed");

      toast({
        title: `Sync ${data.status}: ${data.recordsIngested ?? 0} record(s) ingested`,
        description:
          Array.isArray(data.errors) && data.errors.length > 0
            ? `${data.errors.length} row warning(s): ${data.errors[0]}`
            : undefined,
      });
      setSyncTarget(null);
      setCsvText("");
      router.refresh();
    } catch (err) {
      toast({
        title: "Sync error",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async (source: IntegrationSourceRow) => {
    setHistorySource(source);
    setRunsLoading(true);
    setRuns([]);
    try {
      const res = await fetch(`/api/integrations/${source.id}`);
      if (!res.ok) throw new Error("Failed to load sync history");
      const data = await res.json();
      setRuns(Array.isArray(data.syncRuns) ? data.syncRuns : []);
    } catch {
      toast({ title: "Could not load sync history", variant: "destructive" });
    } finally {
      setRunsLoading(false);
    }
  };

  const toggleActive = async (source: IntegrationSourceRow) => {
    setBusy(true);
    try {
      await fetch(`/api/integrations/${source.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !source.isActive }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const deleteSource = async (source: IntegrationSourceRow) => {
    if (!window.confirm(`Remove integration source "${source.name}"?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/integrations/${source.id}`, { method: "DELETE" });
      toast({ title: "Source removed" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* One-time webhook secret banner */}
      {createdSecret && (
        <Card className="border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-900 dark:text-amber-200">
                Save your Webhook Secret now (shown only once)
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCreatedSecret(null)}
              >
                Dismiss
              </Button>
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Configure your ERP to POST JSON payloads to{" "}
              <code>{`/api/integrations/${createdSecret.sourceId}/webhook`}</code>{" "}
              with header{" "}
              <code>{`X-Webhook-Secret: ${createdSecret.secret}`}</code>.
            </p>
            <div className="flex items-center gap-2">
              <code className="rounded border bg-background px-2 py-1 text-xs">
                {createdSecret.secret}
              </code>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(createdSecret.secret);
                  toast({ title: "Copied secret to clipboard" });
                }}
              >
                <Copy className="mr-1 h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Operational data freshness summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Student Roster Profiles
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.students}</div>
            <p className="text-xs text-muted-foreground">
              Cohort targeting &amp; Representative state
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Ingested Fee Records
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.fees}</div>
            <p className="text-xs text-muted-foreground">
              Feeds cohort fee-pressure index
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Attendance Summaries
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.attendance}</div>
            <p className="text-xs text-muted-foreground">
              Term-level cohort attendance signal
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Academic Calendar Windows
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.calendar}</div>
            <p className="text-xs text-muted-foreground">
              Powers Guardian date-conflict checks
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Configured Integration Sources */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Cable className="h-5 w-5" />
            ERP / SIS Data Sources ({sources.length})
          </CardTitle>
          {canManage && (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="mr-1 h-4 w-4" />
              Add Source
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {sources.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No integration sources configured yet. Add a CSV, Google Sheet,
              REST pull, or Webhook source to ingest student rosters, fee
              statuses, attendance summaries, and calendar windows.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Adapter</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Sync</TableHead>
                  <TableHead className="text-center">Tracked Refs</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sources.map((s) => (
                  <TableRow
                    key={s.id}
                    className={cn(!s.isActive && "opacity-50")}
                  >
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      {s.config.endpoint && (
                        <div className="max-w-[240px] truncate text-xs text-muted-foreground">
                          {s.config.endpoint}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{s.kind}</Badge>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold",
                          s.status === "ERROR"
                            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                            : s.status === "SYNCING"
                              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
                        )}
                      >
                        {s.status === "ERROR" ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : s.status === "SYNCING" ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {s.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.lastSyncedAt ? formatDateTime(s.lastSyncedAt) : "Never"}
                      {s.latestRun && (
                        <div className="text-xs">
                          {s.latestRun.entityType}: {s.latestRun.recordsIngested}{" "}
                          rows ({s.latestRun.status})
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center text-sm">
                      {s.refsCount}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canManage && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSyncTarget(s);
                              setSyncEntity("STUDENT");
                              setCsvText("");
                            }}
                          >
                            {s.kind === "CSV" ||
                            s.kind === "WEBHOOK_PUSH" ||
                            s.kind === "GENERIC_ERP" ? (
                              <>
                                <Upload className="mr-1 h-3.5 w-3.5" />
                                Ingest CSV
                              </>
                            ) : (
                              <>
                                <Play className="mr-1 h-3.5 w-3.5" />
                                Pull Now
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openHistory(s)}
                        >
                          <History className="mr-1 h-3.5 w-3.5" />
                          Runs ({s.runsCount})
                        </Button>
                        {canManage && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => toggleActive(s)}
                              disabled={busy}
                            >
                              {s.isActive ? "Pause" : "Resume"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:text-red-600"
                              onClick={() => deleteSource(s)}
                              disabled={busy}
                              aria-label="Delete source"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add Source Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add ERP / SIS Integration Source</DialogTitle>
            <DialogDescription>
              Ingested operational records are provenance-tagged and read-only
              inside CampusSync. Governance data is never overwritten.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="src-name">Source Name</Label>
                <Input
                  id="src-name"
                  placeholder="CampX ERP / Registrar Sheet"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Adapter Kind</Label>
                <Select
                  value={kind}
                  onValueChange={(v) => setKind(v as SourceKind)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SOURCE_KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {(kind === "REST_PULL" || kind === "GOOGLE_SHEET") && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="src-endpoint">
                    {kind === "GOOGLE_SHEET"
                      ? "Published Google Sheet CSV URL"
                      : "REST Endpoint URL (use {entity} placeholder if needed)"}
                  </Label>
                  <Input
                    id="src-endpoint"
                    placeholder={
                      kind === "GOOGLE_SHEET"
                        ? "https://docs.google.com/spreadsheets/d/.../export?format=csv"
                        : "https://erp.college.edu/api/v1/{entity}"
                    }
                    value={endpoint}
                    onChange={(e) => setEndpoint(e.target.value)}
                  />
                </div>
                {kind === "REST_PULL" && (
                  <div className="space-y-2">
                    <Label htmlFor="src-since">
                      Incremental Sync Query Param (optional)
                    </Label>
                    <Input
                      id="src-since"
                      placeholder="updated_since"
                      value={sinceParam}
                      onChange={(e) => setSinceParam(e.target.value)}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Entities to Pull on Scheduled Cron Sync</Label>
                  <div className="flex flex-wrap gap-2">
                    {ENTITY_TYPES.map((e) => (
                      <label
                        key={e}
                        className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={syncEntities.includes(e)}
                          onChange={() => toggleSyncEntity(e)}
                        />
                        {e}
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="src-mappings">
                Custom Field Mappings JSON (optional — leave blank if column
                names match)
              </Label>
              <Textarea
                id="src-mappings"
                placeholder={`{\n  "STUDENT": { "rollNo": "reg_no", "branchCode": "dept_code" }\n}`}
                value={fieldMappingsJson}
                onChange={(e) => setFieldMappingsJson(e.target.value)}
                className="min-h-[90px] font-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={createSource} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Source
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sync / CSV Upload Dialog */}
      <Dialog
        open={syncTarget !== null}
        onOpenChange={(o) => !o && setSyncTarget(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Sync {syncTarget?.name} ({syncTarget?.kind})
            </DialogTitle>
            <DialogDescription>
              Upserts records idempotently via ExternalRef and records a
              SyncRun audit entry.
            </DialogDescription>
          </DialogHeader>
          {syncTarget && (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Entity Type</Label>
                <Select
                  value={syncEntity}
                  onValueChange={(v) => setSyncEntity(v as EntityType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ENTITY_TYPES.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(syncTarget.kind === "CSV" ||
                syncTarget.kind === "WEBHOOK_PUSH" ||
                syncTarget.kind === "GENERIC_ERP") && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sync-csv">CSV Payload</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCsvText(CSV_TEMPLATES[syncEntity])}
                    >
                      <FileSpreadsheet className="mr-1 h-3.5 w-3.5" />
                      Load {syncEntity} sample template
                    </Button>
                  </div>
                  <Textarea
                    id="sync-csv"
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder={CSV_TEMPLATES[syncEntity]}
                    className="min-h-[160px] font-mono text-xs"
                  />
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSyncTarget(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={triggerSync} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Run Sync
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sync Run History Dialog */}
      <Dialog
        open={historySource !== null}
        onOpenChange={(o) => !o && setHistorySource(null)}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Sync Observability — {historySource?.name}
            </DialogTitle>
            <DialogDescription>
              Recent 20 ingestion runs and row-level diagnostic errors.
            </DialogDescription>
          </DialogHeader>
          {runsLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading sync runs…
            </div>
          ) : runs.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No sync runs recorded for this source yet.
            </p>
          ) : (
            <div className="space-y-2">
              {runs.map((r) => (
                <div key={r.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{r.entityType}</Badge>
                      <span className="font-semibold">{r.status}</span>
                      <span className="text-muted-foreground">
                        · {r.recordsIngested} ingested
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(r.startedAt)}
                    </span>
                  </div>
                  {Array.isArray(r.errors) && r.errors.length > 0 && (
                    <div className="mt-2 rounded bg-red-50 p-2 text-xs text-red-800 dark:bg-red-950 dark:text-red-300">
                      {r.errors.slice(0, 5).map((e, i) => (
                        <div key={i}>• {e}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
