"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, RefreshCw, Sparkles } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PriorityBadge } from "@/components/PriorityBadge";
import type { Priority } from "@/types";

interface Reco {
  title: string;
  content: string;
  priority: Priority;
  rationale: string;
  unitIds: string[];
  unitNames: string[];
}

export function RecommendedNotices() {
  const router = useRouter();
  const [loading, setLoading] = React.useState(true);
  const [recos, setRecos] = React.useState<Reco[]>([]);
  const [agentDown, setAgentDown] = React.useState(false);
  const [disabled, setDisabled] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setAgentDown(false);
    setDisabled(false);
    try {
      const res = await fetch("/api/notices/recommend", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (data.disabled === true) {
        setRecos([]);
        setDisabled(true);
        return;
      }
      if (!res.ok) {
        setRecos([]);
        setAgentDown(true);
        return;
      }
      setRecos(Array.isArray(data.recommendations) ? data.recommendations : []);
      setAgentDown(data.agentAvailable === false);
    } catch {
      setRecos([]);
      setAgentDown(true);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const use = (r: Reco) => {
    const params = new URLSearchParams();
    params.set("title", r.title);
    params.set("content", r.content);
    if (r.unitIds.length > 0) {
      params.set("units", r.unitIds.join(","));
    }
    router.push(`/notices/new?${params.toString()}`);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Sparkles className="h-5 w-5 text-violet-600" />
          AI-Recommended Notices
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={load} disabled={loading}>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span className="ml-2 hidden sm:inline">Refresh</span>
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Analysing complaints, hardships and notice readiness…
          </div>
        ) : disabled ? (
          <p className="py-6 text-sm text-muted-foreground">
            AI recommendations are switched off in this foundation phase
            (ENABLE_AI=false). They return with the institutional-memory
            guardian phase.
          </p>
        ) : agentDown ? (
          <p className="py-6 text-sm text-muted-foreground">
            The AI agent is offline, so recommendations can&apos;t be generated
            right now. Start the agent (port 8000) and click Refresh.
          </p>
        ) : recos.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            Nothing pressing to recommend right now — not enough signals yet.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {recos.map((r, i) => (
              <div key={i} className="flex flex-col rounded-lg border p-4">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h3 className="font-semibold leading-tight">{r.title}</h3>
                  <PriorityBadge priority={r.priority} />
                </div>
                {r.rationale && (
                  <p className="mb-2 text-xs text-muted-foreground">
                    <span className="font-medium">Why:</span> {r.rationale}
                  </p>
                )}
                <p className="mb-3 line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">
                  {r.content}
                </p>
                {r.unitNames.length > 0 && (
                  <div className="mb-3 text-xs">
                    <span className="font-medium">Targets:</span>{" "}
                    {r.unitNames.join(", ")}
                  </div>
                )}
                <Button
                  size="sm"
                  className="mt-auto w-fit"
                  onClick={() => use(r)}
                >
                  Use this notice
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
