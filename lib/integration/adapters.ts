/**
 * Phase 7 §2.2 — the adapter pattern. Three generic adapters ship first (CSV
 * upload, REST pull, inbound webhook) plus a Google-Sheet adapter. A per-source
 * field-mapping config keeps them generic instead of hard-coding each ERP's
 * schema: `normalize` maps an external raw record onto our canonical internal
 * shape using config.fieldMappings[entityType] = { internalKey: "externalKey" }.
 *
 * Pull adapters implement fetch(); push adapters (CSV/webhook) implement only
 * normalize() and receive their records from the caller (the upload / webhook).
 */

export type SourceKind = "CSV" | "REST_PULL" | "WEBHOOK_PUSH" | "GOOGLE_SHEET" | "GENERIC_ERP";
export type EntityType = "STUDENT" | "FEE" | "ATTENDANCE" | "CALENDAR" | "UNIT" | "STAFF";

export const ENTITY_TYPES: EntityType[] = ["STUDENT", "FEE", "ATTENDANCE", "CALENDAR", "UNIT", "STAFF"];
export const SOURCE_KINDS: SourceKind[] = ["CSV", "REST_PULL", "WEBHOOK_PUSH", "GOOGLE_SHEET", "GENERIC_ERP"];

export type RawRecord = Record<string, unknown>;
export type NormalizedEntity = Record<string, unknown> & { externalId: string };

export interface SourceConfig {
  endpoint?: string; // REST_PULL / GOOGLE_SHEET (CSV export URL)
  headers?: Record<string, string>;
  pageParam?: string; // REST pagination cursor param name
  sinceParam?: string; // REST incremental param name
  // fieldMappings[entity] = { internalKey: "externalKey" }; identity if absent.
  fieldMappings?: Partial<Record<EntityType, Record<string, string>>>;
}

export interface SourceAdapter {
  kind: SourceKind;
  fetch?(entity: EntityType, since?: Date): Promise<RawRecord[]>;
  normalize(entity: EntityType, raw: RawRecord): NormalizedEntity;
}

// ---------------------------------------------------------------------------
// A tiny, dependency-free CSV parser (quoted fields, escaped quotes, CRLF).
// ---------------------------------------------------------------------------

export function parseCsv(text: string): RawRecord[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } // escaped quote
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length > 0) { row.push(field); if (row.some((v) => v !== "")) rows.push(row); }
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj: RawRecord = {};
    header.forEach((h, i) => (obj[h] = (r[i] ?? "").trim()));
    return obj;
  });
}

// ---------------------------------------------------------------------------
// Shared field-mapping normalize. Maps raw → canonical internal keys; when no
// mapping is configured for a key it falls through to the raw key of the same
// name, so a source already shaped like ours needs zero config.
// ---------------------------------------------------------------------------

function mapFields(entity: EntityType, raw: RawRecord, config: SourceConfig): NormalizedEntity {
  const mapping = config.fieldMappings?.[entity] ?? {};
  const out: RawRecord = {};
  // Apply explicit mappings first.
  for (const [internalKey, externalKey] of Object.entries(mapping)) {
    if (raw[externalKey] !== undefined) out[internalKey] = raw[externalKey];
  }
  // Identity fall-through for any internal keys not already set.
  for (const [k, v] of Object.entries(raw)) {
    if (out[k] === undefined) out[k] = v;
  }
  // Resolve the external id: explicit mapping → externalId/id → entity-specific.
  const externalId = String(
    out.externalId ?? raw.externalId ?? raw.id ?? out.rollNo ?? out.code ?? out.email ?? ""
  ).trim();
  return { ...out, externalId };
}

// ---------------------------------------------------------------------------
// The adapters.
// ---------------------------------------------------------------------------

class PushAdapter implements SourceAdapter {
  constructor(public kind: SourceKind, private config: SourceConfig) {}
  normalize(entity: EntityType, raw: RawRecord): NormalizedEntity {
    return mapFields(entity, raw, this.config);
  }
}

class RestPullAdapter implements SourceAdapter {
  kind: SourceKind = "REST_PULL";
  constructor(private config: SourceConfig) {}

  async fetch(entity: EntityType, since?: Date): Promise<RawRecord[]> {
    if (!this.config.endpoint) return [];
    const base = this.config.endpoint.replace(/\{entity\}/g, entity.toLowerCase());
    const out: RawRecord[] = [];
    let url: string | null = withParams(base, {
      ...(since && this.config.sinceParam ? { [this.config.sinceParam]: since.toISOString() } : {}),
    });
    // Paginate defensively (cap pages so a misbehaving source can't loop forever).
    for (let page = 0; url && page < 50; page++) {
      const res = await fetch(url, { headers: this.config.headers ?? {}, signal: AbortSignal.timeout(20000) });
      if (!res.ok) break;
      const data: unknown = await res.json();
      const records = Array.isArray(data) ? data : ((data as Record<string, unknown>)?.data as RawRecord[]) ?? [];
      out.push(...(records as RawRecord[]));
      const next = (data as Record<string, unknown>)?.next;
      url = typeof next === "string" && next ? next : null;
    }
    return out;
  }

  normalize(entity: EntityType, raw: RawRecord): NormalizedEntity {
    return mapFields(entity, raw, this.config);
  }
}

class GoogleSheetAdapter implements SourceAdapter {
  kind: SourceKind = "GOOGLE_SHEET";
  constructor(private config: SourceConfig) {}

  // A published Google Sheet exposes a CSV export URL; treat it as a CSV pull.
  async fetch(): Promise<RawRecord[]> {
    if (!this.config.endpoint) return [];
    const res = await fetch(this.config.endpoint, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) return [];
    return parseCsv(await res.text());
  }

  normalize(entity: EntityType, raw: RawRecord): NormalizedEntity {
    return mapFields(entity, raw, this.config);
  }
}

export function getAdapter(kind: SourceKind, config: SourceConfig): SourceAdapter {
  switch (kind) {
    case "REST_PULL":
      return new RestPullAdapter(config);
    case "GOOGLE_SHEET":
      return new GoogleSheetAdapter(config);
    case "CSV":
    case "WEBHOOK_PUSH":
    case "GENERIC_ERP":
    default:
      return new PushAdapter(kind, config);
  }
}

function withParams(url: string, params: Record<string, string>): string {
  const keys = Object.keys(params);
  if (keys.length === 0) return url;
  const u = new URL(url);
  for (const k of keys) u.searchParams.set(k, params[k]);
  return u.toString();
}
