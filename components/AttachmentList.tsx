import { Download, Paperclip } from "lucide-react";

import { cn, formatBytes } from "@/lib/utils";

export interface AttachmentMeta {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
}

/**
 * Read-only list of downloadable attachments. Safe to render on the server
 * and inside client components (no client-only APIs).
 */
export function AttachmentList({
  attachments,
  className,
  showHeading = true,
}: {
  attachments: AttachmentMeta[];
  className?: string;
  showHeading?: boolean;
}) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div className={cn("space-y-2", className)}>
      {showHeading && (
        <div className="flex items-center gap-2 text-sm font-medium">
          <Paperclip className="h-4 w-4" />
          Attachments ({attachments.length})
        </div>
      )}
      <ul className="space-y-2">
        {attachments.map((a) => (
          <li key={a.id}>
            <a
              href={`/api/attachments/${a.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-md border p-2.5 text-sm transition-colors hover:bg-accent"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{a.filename}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatBytes(a.size)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
