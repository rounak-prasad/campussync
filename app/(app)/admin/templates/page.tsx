import { prisma } from "@/lib/prisma";
import { TemplatesManager } from "@/components/TemplatesManager";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const templates = await prisma.noticeTemplate.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Notice Templates</h1>
        <p className="text-sm text-muted-foreground">
          Reusable notices — e.g. the semester fee notice. Click “Use this” to
          start a new notice pre-filled, then tweak and publish.
        </p>
      </div>
      <TemplatesManager
        initial={templates.map((t) => ({
          id: t.id,
          name: t.name,
          title: t.title,
          content: t.content,
          priority: t.priority,
          isPublic: t.isPublic,
          unitIds: t.unitIds,
          audienceTags: t.audienceTags,
        }))}
      />
    </div>
  );
}
