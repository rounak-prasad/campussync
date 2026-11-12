"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Trash2 } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PriorityBadge } from "@/components/PriorityBadge";
import { useToast } from "@/components/ui/use-toast";
import type { Priority } from "@/types";

export interface NoticeTemplateItem {
  id: string;
  name: string;
  title: string;
  content: string;
  priority: Priority;
  isPublic: boolean;
  unitIds: string[];
  audienceTags: string[];
}

export function TemplatesManager({ initial }: { initial: NoticeTemplateItem[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = React.useState(initial);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const use = (t: NoticeTemplateItem) => {
    const p = new URLSearchParams();
    if (t.title) p.set("title", t.title);
    if (t.content) p.set("content", t.content);
    if (t.unitIds.length) p.set("units", t.unitIds.join(","));
    p.set("priority", t.priority);
    if (t.isPublic) p.set("public", "1");
    if (t.audienceTags.length) p.set("tags", t.audienceTags.join(","));
    router.push(`/notices/new?${p.toString()}`);
  };

  const del = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/templates/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      setItems((prev) => prev.filter((t) => t.id !== id));
      toast({ title: "Template deleted" });
    } catch {
      toast({ title: "Could not delete template", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No templates yet. Create a notice and click “Save as template” to add one.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((t) => (
        <Card key={t.id}>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold">{t.name}</span>
              <PriorityBadge priority={t.priority} />
            </div>
            <div className="text-sm font-medium">{t.title || "(no title)"}</div>
            <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">
              {t.content}
            </p>
            {t.audienceTags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {t.audienceTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2 pt-1">
              <Button size="sm" onClick={() => use(t)}>
                Use this
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-red-600 hover:text-red-600"
                onClick={() => del(t.id)}
                disabled={busyId === t.id}
                aria-label={`Delete ${t.name}`}
              >
                {busyId === t.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
