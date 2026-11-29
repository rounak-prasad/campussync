"use client";

import * as React from "react";
import Link from "next/link";
import {
  BellRing,
  CheckCircle2,
  Hash,
  Loader2,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Sparkles,
  Ticket,
  Users,
  Zap,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { getPusherClient } from "@/lib/pusher-client";
import { channels as realtimeChannels, events } from "@/lib/realtime";

interface ChannelSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  badge: string;
  messageCount: number;
}

interface ChatMsg {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorRoleTitle: string | null;
  unitCode: string | null;
  body: string;
  mentionedUnitCode: string | null;
  linkedRef: string | null;
  convertedTaskRef: string | null;
  isPinned: boolean;
  createdAt: string;
}

interface QueueTokenItem {
  id: string;
  tokenNo: string;
  unitCode: string;
  unitName: string;
  rollNo: string;
  studentName: string;
  branchCode: string;
  purpose: string;
  slotWindow: string;
  priorityLane?: string;
  serviceCategory?: string;
  queuePosition?: number | null;
  liveEstimatedWaitMins?: number | null;
  status: string;
  deskCounter: string;
  handledByName: string | null;
  createdAt: string;
}

export function DepartmentWorkrooms({
  initialSlug,
  initialTab = "CHAT",
}: {
  initialSlug?: string | null;
  initialTab?: "CHAT" | "QUEUE";
}) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<"CHAT" | "QUEUE">(initialTab);
  const [channels, setChannels] = React.useState<ChannelSummary[]>([]);
  const [activeSlug, setActiveSlug] = React.useState<string>(
    initialSlug || "campus-coord"
  );
  const [activeChannel, setActiveChannel] = React.useState<{
    id: string;
    slug: string;
    name: string;
    description: string;
    badge: string;
  } | null>(null);
  const [messages, setMessages] = React.useState<ChatMsg[]>([]);
  const [units, setUnits] = React.useState<{ id: string; code: string; name: string }[]>([]);
  const [draft, setDraft] = React.useState("");
  const [newChannelName, setNewChannelName] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [convertingId, setConvertingId] = React.useState<string | null>(null);

  // Counter Queue Tokens state
  const [tokens, setTokens] = React.useState<QueueTokenItem[]>([]);
  const [busyTokenId, setBusyTokenId] = React.useState<string | null>(null);

  const loadWorkroom = React.useCallback(async (slug: string) => {
    const res = await fetch(`/api/workrooms?slug=${encodeURIComponent(slug)}`);
    if (!res.ok) return;
    const data = await res.json();
    setChannels(data.channels || []);
    setActiveChannel(data.activeChannel || null);
    setMessages(data.messages || []);
    setUnits(data.units || []);
  }, []);

  const loadTokens = React.useCallback(async () => {
    const res = await fetch("/api/tokens");
    if (!res.ok) return;
    const data = await res.json();
    setTokens(data.tokens || []);
  }, []);

  React.useEffect(() => {
    loadWorkroom(activeSlug);
    loadTokens();
  }, [activeSlug, loadWorkroom, loadTokens]);

  // Live Pusher subscription for instant workroom messages
  React.useEffect(() => {
    const pusher = getPusherClient();
    if (!pusher || !activeChannel?.slug) return;
    const chanName = realtimeChannels.workroom(activeChannel.slug);
    const ch = pusher.subscribe(chanName);
    ch.bind(events.workroomMessage, (incoming: ChatMsg) => {
      setMessages((prev) =>
        prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
      );
    });
    return () => {
      pusher.unsubscribe(chanName);
    };
  }, [activeChannel?.slug]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || !draft.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/workrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sendMessage",
          channelId: activeChannel.id,
          body: draft.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.message) {
        setDraft("");
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id)
            ? prev
            : [...prev, data.message]
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    const res = await fetch("/api/workrooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "createChannel",
        name: newChannelName.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.channel) {
      setNewChannelName("");
      setActiveSlug(data.channel.slug);
      toast({ title: `Created ${data.channel.name}` });
    }
  };

  const handleConvertToTask = async (msg: ChatMsg) => {
    setConvertingId(msg.id);
    try {
      const res = await fetch("/api/workrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "convertToUnitRequest",
          messageId: msg.id,
          toUnitCode: msg.mentionedUnitCode || "REG",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({
          title: `Created Tracked Dept Request ${data.refNo}!`,
          description: `Assigned to ${data.toUnitCode} and synced to their Morning Desk.`,
        });
        await loadWorkroom(activeSlug);
      }
    } finally {
      setConvertingId(null);
    }
  };

  const handleTokenAction = async (
    id: string,
    status: "SERVING" | "COMPLETED" | "SKIPPED"
  ) => {
    setBusyTokenId(id);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "updateTokenStatus", id, status }),
      });
      if (res.ok) {
        toast({
          title:
            status === "SERVING"
              ? "Student Called to Window (Live Alert Sent!)"
              : status === "COMPLETED"
              ? "Counter Visit Completed"
              : "Token Skipped",
        });
        await loadTokens();
      }
    } finally {
      setBusyTokenId(null);
    }
  };

  const waitingCount = tokens.filter((t) => t.status === "WAITING").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-gradient-to-r from-sky-950 via-indigo-950 to-slate-950 p-6 text-white shadow-md">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-3 py-0.5 text-xs font-semibold text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            Zero-WhatsApp Coordination · Live Desk Queue
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Department Workrooms &amp; Office Window Queue
          </h1>
          <p className="max-w-3xl text-xs text-slate-300 sm:text-sm">
            Tag <strong>@EXAM</strong>, <strong>@ACCT</strong>, or <strong>@LIB</strong> to alert an entire department, convert any chat ask into a tracked Department Request in 1 click, and call student window tokens without doorway crowds.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("CHAT")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === "CHAT"
                ? "bg-white text-slate-950"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Workroom Channels
          </button>
          <button
            type="button"
            onClick={() => setTab("QUEUE")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === "QUEUE"
                ? "bg-amber-400 text-slate-950"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <Ticket className="h-4 w-4" />
            Office Counter Queue ({waitingCount})
          </button>
        </div>
      </div>

      {tab === "CHAT" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Channel List */}
          <Card className="lg:col-span-4">
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Users className="h-4 w-4 text-indigo-600" />
                University Channels
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-3">
              <div className="space-y-1">
                {channels.map((ch) => {
                  const active = ch.slug === activeSlug;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setActiveSlug(ch.slug)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? "bg-indigo-600 font-bold text-white"
                          : "hover:bg-accent"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Hash className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        <span className="truncate">
                          {ch.name.replace(/^#/, "")}
                        </span>
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {ch.badge}
                      </span>
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handleCreateChannel}
                className="flex gap-1.5 border-t pt-3"
              >
                <Input
                  placeholder="New #channel..."
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm" variant="outline" className="h-8 px-2.5">
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </form>

              {/* Quick @Unit Tag Chips */}
              <div className="rounded-lg border bg-muted/30 p-2.5 text-[11px]">
                <div className="mb-1.5 font-semibold text-muted-foreground">
                  1-Click Insert @Department Alert:
                </div>
                <div className="flex flex-wrap gap-1">
                  {units.slice(0, 8).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) =>
                          `${prev}${prev && !prev.endsWith(" ") ? " " : ""}@${u.code} `
                        )
                      }
                      className="rounded border bg-background px-2 py-0.5 font-mono text-[10px] font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950"
                    >
                      @{u.code}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Active Channel Stream */}
          <Card className="flex flex-col lg:col-span-8">
            <CardHeader className="border-b py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    {activeChannel?.name || "#campus-coordination"}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {activeChannel?.description}
                  </p>
                </div>
                <Badge variant="outline">{messages.length} messages</Badge>
              </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between p-4 space-y-4">
              <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 text-xs ${
                      m.isPinned
                        ? "border-amber-300 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20"
                        : "bg-card"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-foreground">
                          {m.authorName}
                        </span>
                        {m.unitCode && (
                          <Badge className="h-4 bg-indigo-600 px-1.5 text-[10px] text-white">
                            {m.unitCode}
                          </Badge>
                        )}
                        {m.isPinned && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600">
                            <Pin className="h-3 w-3" /> Pinned
                          </span>
                        )}
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      {m.convertedTaskRef ? (
                        <Link
                          href="/dashboard/unit-requests"
                          className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 hover:underline dark:bg-emerald-950 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Task {m.convertedTaskRef}
                        </Link>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={convertingId === m.id}
                          onClick={() => handleConvertToTask(m)}
                          className="h-6 px-2 text-[11px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                        >
                          {convertingId === m.id ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <Zap className="mr-1 h-3 w-3" />
                          )}
                          Convert to Tracked Request
                        </Button>
                      )}
                    </div>

                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                      {m.body}
                    </p>

                    {(m.mentionedUnitCode || m.linkedRef) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.mentionedUnitCode && (
                          <Badge variant="outline" className="text-[10px]">
                            Alerted @{m.mentionedUnitCode}
                          </Badge>
                        )}
                        {m.linkedRef && (
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            Ref: {m.linkedRef}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Message colleagues... Type @EXAM, @ACCT, @LIB to alert a unit or paste a ticket ref"
                  className="flex-1 text-xs sm:text-sm"
                />
                <Button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="bg-indigo-600 font-semibold text-white hover:bg-indigo-700"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-1.5 h-4 w-4" />
                  )}
                  Send
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Office Window Counter Queue */
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <div>
                <span>M/M/c Priority Window Queue &amp; Live Wait-Time Estimator</span>
                <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                  Auto-prioritizes Exam-Emergency, Medical &amp; Outstation lanes and computes real-time EWMA wait minutes per desk window.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-500 text-slate-950">
                  {waitingCount} Waiting
                </Badge>
                {waitingCount > 0 && (
                  <Button
                    size="sm"
                    disabled={busyTokenId === "__smart__"}
                    onClick={async () => {
                      setBusyTokenId("__smart__");
                      try {
                        const res = await fetch("/api/tokens", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "callNextSmartToken" }),
                        });
                        const d = await res.json().catch(() => ({}));
                        if (res.ok && d.token) {
                          toast({
                            title: `Priority-Called ${d.token.tokenNo} (${d.token.studentName})`,
                            description: `Directed to ${d.token.deskCounter}`,
                          });
                          await loadTokens();
                        }
                      } finally {
                        setBusyTokenId(null);
                      }
                    }}
                    className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
                  >
                    <Zap className="mr-1.5 h-3.5 w-3.5" />
                    Call Highest-Priority Next
                  </Button>
                )}
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            {tokens.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No students waiting in the counter queue right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {tokens.map((tok) => (
                  <div
                    key={tok.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                      tok.status === "SERVING"
                        ? "border-amber-400 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30"
                        : tok.status === "COMPLETED"
                        ? "opacity-60"
                        : ""
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-extrabold text-white dark:bg-slate-100 dark:text-slate-900">
                          {tok.tokenNo}
                        </span>
                        <Badge variant="outline">{tok.unitCode}</Badge>
                        {tok.priorityLane && tok.priorityLane !== "REGULAR" && (
                          <Badge className="bg-rose-600 text-[10px] text-white">
                            ⚡ {tok.priorityLane.replace(/_/g, " ")}
                          </Badge>
                        )}
                        {typeof tok.queuePosition === "number" &&
                          tok.queuePosition > 0 && (
                            <Badge
                              variant="secondary"
                              className="font-mono text-[10px]"
                            >
                              Queue #{tok.queuePosition} · ~
                              {tok.liveEstimatedWaitMins ?? 5}m EWT
                            </Badge>
                          )}
                        <span className="font-bold text-sm">
                          {tok.studentName} ({tok.rollNo})
                        </span>
                        <Badge
                          className={
                            tok.status === "SERVING"
                              ? "bg-amber-500 text-slate-950"
                              : tok.status === "COMPLETED"
                              ? "bg-emerald-600 text-white"
                              : "bg-indigo-600 text-white"
                          }
                        >
                          {tok.status}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground">
                        Purpose: <strong>{tok.purpose}</strong> · Window:{" "}
                        <strong>{tok.deskCounter}</strong> · Preferred Slot:{" "}
                        {tok.slotWindow}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {tok.status === "WAITING" && (
                        <Button
                          size="sm"
                          disabled={busyTokenId === tok.id}
                          onClick={() => handleTokenAction(tok.id, "SERVING")}
                          className="bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
                        >
                          <BellRing className="mr-1.5 h-3.5 w-3.5" />
                          Call Student to Window
                        </Button>
                      )}
                      {tok.status === "SERVING" && (
                        <Button
                          size="sm"
                          disabled={busyTokenId === tok.id}
                          onClick={() => handleTokenAction(tok.id, "COMPLETED")}
                          className="bg-emerald-600 font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          Mark Served &amp; Complete
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
