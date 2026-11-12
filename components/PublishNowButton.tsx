"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";

/** Publish a DRAFT/SCHEDULED notice from the staff notice page (Deputy/Head). */
export function PublishNowButton({ noticeId }: { noticeId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  const publish = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/notices/${noticeId}/publish`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to publish");
      toast({ title: "Notice published" });
      router.refresh();
    } catch (e) {
      toast({
        title: "Could not publish",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="sm" onClick={publish} disabled={busy}>
      {busy ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Send className="mr-2 h-4 w-4" />
      )}
      Publish now
    </Button>
  );
}
