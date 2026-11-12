"use client";

import * as React from "react";

/**
 * Fire-and-forget read receipt: records that the caller's targeted unit(s)
 * has opened this notice. Renders nothing.
 */
export function MarkSeen({ noticeId }: { noticeId: string }) {
  React.useEffect(() => {
    fetch(`/api/notices/${noticeId}/seen`, { method: "POST" }).catch(() => {});
  }, [noticeId]);
  return null;
}
