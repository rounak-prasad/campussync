"use client";

import * as React from "react";
import { MapPin, Phone } from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ReadinessBadge } from "@/components/ReadinessBadge";
import { RaiseVoiceButton } from "@/components/RaiseVoiceButton";
import { getPusherClient } from "@/lib/pusher-client";
import { channels, events } from "@/lib/realtime";
import { UNIT_TYPES, UNIT_TYPE_LABEL } from "@/types";
import type { ReadinessStatus, ReadinessUpdatedPayload, UnitType } from "@/types";

export interface StudentUnitNotice {
  noticeId: string;
  noticeTitle: string;
  readinessStatus: ReadinessStatus;
  readinessNote: string | null;
}

export interface StudentUnitCard {
  unitId: string;
  name: string;
  code: string;
  type: UnitType;
  location: string | null;
  phone: string | null;
  notices: StudentUnitNotice[];
}

export function UnitReadinessBoard({
  initial,
  filterUnitId,
}: {
  initial: StudentUnitCard[];
  filterUnitId?: string;
}) {
  const [cards, setCards] = React.useState<StudentUnitCard[]>(initial);

  React.useEffect(() => {
    const pusher = getPusherClient();
    if (!pusher) return;

    const ch = pusher.subscribe(channels.publicReadiness);
    const handler = (data: ReadinessUpdatedPayload) => {
      setCards((prev) =>
        prev.map((c) => {
          if (c.unitId !== data.unitId) return c;
          const exists = c.notices.some((n) => n.noticeId === data.noticeId);
          const notices = exists
            ? c.notices.map((n) =>
                n.noticeId === data.noticeId
                  ? {
                      ...n,
                      readinessStatus: data.readinessStatus,
                      readinessNote: data.readinessNote,
                    }
                  : n
              )
            : [
                ...c.notices,
                {
                  noticeId: data.noticeId,
                  noticeTitle: data.noticeTitle,
                  readinessStatus: data.readinessStatus,
                  readinessNote: data.readinessNote,
                },
              ];
          return { ...c, notices };
        })
      );
    };

    ch.bind(events.readinessUpdated, handler);
    return () => {
      ch.unbind(events.readinessUpdated, handler);
      pusher.unsubscribe(channels.publicReadiness);
    };
  }, []);

  const visible = filterUnitId
    ? cards.filter((c) => c.unitId === filterUnitId)
    : cards;

  const groups = UNIT_TYPES.map((t) => ({
    type: t,
    items: visible.filter((c) => c.type === t),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.type}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {UNIT_TYPE_LABEL[g.type]}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((c) => (
              <Card key={c.unitId} className="flex flex-col">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">{c.name}</CardTitle>
                  <div className="space-y-0.5 text-xs text-muted-foreground">
                    {c.location && (
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {c.location}
                      </div>
                    )}
                    {c.phone && (
                      <div className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {c.phone}
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-3">
                  {c.notices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No active public notices for this unit.
                    </p>
                  ) : (
                    c.notices.map((n) => (
                      <div
                        key={n.noticeId}
                        className="space-y-1 border-t pt-3 first:border-0 first:pt-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium">
                            {n.noticeTitle}
                          </span>
                          <ReadinessBadge status={n.readinessStatus} />
                        </div>
                        {n.readinessNote && (
                          <p className="text-xs italic text-muted-foreground">
                            “{n.readinessNote}”
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
                <div className="border-t p-4">
                  <RaiseVoiceButton unitId={c.unitId} unitName={c.name} />
                </div>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
